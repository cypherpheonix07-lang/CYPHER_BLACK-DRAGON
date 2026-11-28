"""Authenticated API router for OpenAI/Gemini validation, model discovery, testing lab, GitHub explorer, health, and projects."""

from __future__ import annotations

import asyncio
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.aether.integrations.ai_providers.api_key_validator import sanitize_error_message
from backend.aether.integrations.ai_providers.base import ErrorCategory, ProviderState
from backend.aether.integrations.ai_providers.gemini_provider import validate_gemini_key
from backend.aether.integrations.ai_providers.github_provider import (
    inspect_github_repository,
    probe_github_connectivity,
    search_github_repositories,
)
from backend.aether.integrations.ai_providers.health_monitor import health_monitor
from backend.aether.integrations.ai_providers.model_discovery import discover_models_for_provider
from backend.aether.integrations.ai_providers.openai_provider import validate_openai_key
from backend.aether.integrations.ai_providers.provider_registry import resolve_provider_credential
from backend.aether.integrations.ai_providers.test_executor import (
    cancel_running_task,
    execute_comparison_suite,
    execute_provider_test,
    persist_test_run,
    register_running_task,
    unregister_running_task,
)
from services.aether_core.api.ws import ws_hub
from services.aether_core.config import Settings, get_settings
from services.aether_core.crypto import FieldCipher
from services.aether_core.db.base import get_db_session
from services.aether_core.db.models import (
    AIProvider,
    GitHubRepoBookmark,
    ProjectWorkspaceItem,
    ProviderTestRun,
)
from services.aether_core.security.audit import record_audit_log
from services.aether_core.security.dependencies import AuthContext, require_unlocked_session
from services.aether_core.security.rate_limit import rate_limiter

router = APIRouter(prefix="/api/v1", tags=["providers-testing"])


class ProviderValidateRequest(BaseModel):
    api_key: Optional[str] = None
    model_identifier: Optional[str] = None
    persist: bool = False


class ProviderTestRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=6000)
    model_identifier: str = Field(min_length=1, max_length=120)
    api_key: Optional[str] = None
    run_id: Optional[str] = None


class ProviderDiscoverRequest(BaseModel):
    api_key: Optional[str] = None


class TestSuiteTarget(BaseModel):
    provider_slug: str
    model_identifier: str
    api_key: Optional[str] = None


class TestSuiteRunRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=6000)
    targets: List[TestSuiteTarget] = Field(min_length=1, max_length=4)


class BookmarkCreateRequest(BaseModel):
    full_name: str = Field(min_length=3, max_length=180)
    html_url: str
    description: str = ""
    language: str = "Unknown"
    stars: int = 0
    forks: int = 0
    license_spdx: str = "Unknown"
    topics: List[str] = []
    notes: str = ""
    assessment: Dict[str, Any] = {}


class ProjectCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=140)
    description: str = ""
    status: str = "active"
    progress_pct: int = Field(default=0, ge=0, le=100)
    build_status: str = "unknown"
    repo_full_name: Optional[str] = None
    notes: str = ""


class ProjectUpdateRequest(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    progress_pct: Optional[int] = Field(default=None, ge=0, le=100)
    build_status: Optional[str] = None
    repo_full_name: Optional[str] = None
    notes: Optional[str] = None


async def _validate_and_record(
    *,
    slug: str,
    body: ProviderValidateRequest,
    ctx: AuthContext,
    db: AsyncSession,
    settings: Settings,
) -> Dict[str, Any]:
    allowed, retry = rate_limiter.check(f"prov_val:{ctx.user.id}", limit=20, window_seconds=60)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Provider validation rate limit reached.",
            headers={"Retry-After": str(retry)},
        )

    raw_key, key_source, masked = await resolve_provider_credential(
        db, slug=slug, settings=settings, explicit_key=body.api_key, user_id=ctx.user.id
    )
    val_fn = validate_openai_key if slug == "openai" else validate_gemini_key
    result = await val_fn(raw_key, preferred_model=body.model_identifier)

    # Optionally save encrypted credential if explicitly requested and validated (or explicit save intent)
    prov = (await db.execute(select(AIProvider).where(AIProvider.slug == slug))).scalar_one_or_none()
    effective_source = key_source
    if body.persist and body.api_key and body.api_key.strip() and prov is not None:
        cipher = FieldCipher(settings.master_key_b64)
        prov.encrypted_api_key = cipher.encrypt_str(body.api_key.strip(), aad=f"provider:{slug}")
        effective_source = "encrypted_db"

    if prov is not None:
        prov.health_status = result.provider_state.value
        prov.last_latency_ms = result.latency_ms

    display_name = "OpenAI" if slug == "openai" else "Google Gemini"
    health_monitor.record(
        slug=slug,
        display_name=display_name,
        state=result.provider_state,
        configured=bool(raw_key),
        key_source=effective_source,
        masked_key=masked if raw_key else None,
        latency_ms=result.latency_ms,
        http_status=result.http_status,
        error_category=result.error_category,
        message=result.message,
        discovered_models_count=result.discovered_models_count,
    )

    await persist_test_run(
        db,
        user_id=ctx.user.id,
        provider_slug=slug,
        model_identifier=result.tested_model,
        test_kind="validate",
        prompt_preview="Authenticated key + model discovery validation probe",
        status="passed" if result.valid else "failed",
        provider_state=result.provider_state.value,
        error_category=result.error_category.value,
        http_status=result.http_status,
        latency_ms=result.latency_ms,
        tokens_in=result.tokens_in,
        tokens_out=result.tokens_out,
        response_preview=result.response_preview,
        error_message=None if result.valid else result.message,
    )
    await record_audit_log(
        db,
        actor=ctx.user.email,
        action="provider_credential_validated",
        resource=slug,
        outcome="success" if result.valid else "failed",
        user_id=ctx.user.id,
        details={"state": result.provider_state.value, "http_status": result.http_status},
    )
    await db.commit()

    await ws_hub.broadcast_user(
        ctx.user.id,
        "provider.health.updated",
        {"slug": slug, "state": result.provider_state.value, "valid": result.valid, "latency_ms": result.latency_ms},
    )
    return result.model_dump(mode="json")


@router.post("/providers/openai/validate")
async def validate_openai(
    body: ProviderValidateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return await _validate_and_record(slug="openai", body=body, ctx=ctx, db=db, settings=settings)


@router.post("/providers/gemini/validate")
async def validate_gemini(
    body: ProviderValidateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return await _validate_and_record(slug="gemini", body=body, ctx=ctx, db=db, settings=settings)


async def _run_single_provider_test(
    *,
    slug: str,
    body: ProviderTestRequest,
    ctx: AuthContext,
    db: AsyncSession,
    settings: Settings,
) -> Dict[str, Any]:
    allowed, retry = rate_limiter.check(f"prov_test:{ctx.user.id}", limit=30, window_seconds=60)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="API test execution quota reached.",
            headers={"Retry-After": str(retry)},
        )

    raw_key, key_source, masked = await resolve_provider_credential(
        db, slug=slug, settings=settings, explicit_key=body.api_key, user_id=ctx.user.id
    )
    run_id = body.run_id or str(uuid.uuid4())
    await ws_hub.broadcast_user(
        ctx.user.id,
        "provider.test.started",
        {"run_id": run_id, "provider_slug": slug, "model": body.model_identifier},
    )

    task = asyncio.create_task(
        execute_provider_test(provider_slug=slug, api_key=raw_key, model=body.model_identifier, prompt=body.prompt)
    )
    register_running_task(run_id, task)
    try:
        res = await task
    except asyncio.CancelledError:
        await persist_test_run(
            db,
            run_id=run_id,
            user_id=ctx.user.id,
            provider_slug=slug,
            model_identifier=body.model_identifier,
            test_kind="generate",
            prompt_preview=body.prompt,
            status="cancelled",
            provider_state=ProviderState.UNKNOWN.value,
            error_category=ErrorCategory.CANCELLED.value,
            http_status=None,
            latency_ms=0.0,
            error_message="Cancelled by operator.",
        )
        return {
            "test_id": run_id,
            "provider_slug": slug,
            "model_identifier": body.model_identifier,
            "success": False,
            "provider_state": ProviderState.UNKNOWN.value,
            "error_category": ErrorCategory.CANCELLED.value,
            "error_message": "Test execution cancelled.",
        }
    finally:
        unregister_running_task(run_id)

    display_name = "OpenAI" if slug == "openai" else "Google Gemini"
    health_monitor.record(
        slug=slug,
        display_name=display_name,
        state=res.provider_state,
        configured=bool(raw_key),
        key_source=key_source,
        masked_key=masked if raw_key else None,
        latency_ms=res.latency_ms,
        http_status=res.http_status,
        error_category=res.error_category,
        message="Generation test passed" if res.success else (res.error_message or "Test failed"),
    )
    await persist_test_run(
        db,
        run_id=res.test_id,
        user_id=ctx.user.id,
        provider_slug=slug,
        model_identifier=res.model_identifier,
        test_kind="generate",
        prompt_preview=body.prompt,
        status="passed" if res.success else "failed",
        provider_state=res.provider_state.value,
        error_category=res.error_category.value,
        http_status=res.http_status,
        latency_ms=res.latency_ms,
        tokens_in=res.tokens_in,
        tokens_out=res.tokens_out,
        response_preview=res.response_text,
        error_message=res.error_message,
    )
    await ws_hub.broadcast_user(
        ctx.user.id,
        "provider.test.completed",
        {"run_id": res.test_id, "provider_slug": slug, "success": res.success, "latency_ms": res.latency_ms},
    )
    return res.model_dump(mode="json")


@router.post("/providers/openai/test")
async def run_openai_test(
    body: ProviderTestRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return await _run_single_provider_test(slug="openai", body=body, ctx=ctx, db=db, settings=settings)


@router.post("/providers/gemini/test")
async def run_gemini_test(
    body: ProviderTestRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return await _run_single_provider_test(slug="gemini", body=body, ctx=ctx, db=db, settings=settings)


@router.get("/providers/openai/models")
async def get_openai_models(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    raw_key, _, _ = await resolve_provider_credential(db, slug="openai", settings=settings, user_id=ctx.user.id)
    return await discover_models_for_provider(provider_slug="openai", api_key=raw_key)


@router.get("/providers/gemini/models")
async def get_gemini_models(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    raw_key, _, _ = await resolve_provider_credential(db, slug="gemini", settings=settings, user_id=ctx.user.id)
    return await discover_models_for_provider(provider_slug="gemini", api_key=raw_key)


@router.post("/providers/{slug}/models/discover")
async def discover_models_post(
    slug: str,
    body: ProviderDiscoverRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    raw_key, _, _ = await resolve_provider_credential(
        db, slug=slug, settings=settings, explicit_key=body.api_key, user_id=ctx.user.id
    )
    return await discover_models_for_provider(
        provider_slug=slug, api_key=raw_key, ollama_base_url=settings.ollama_base_url
    )


@router.delete("/providers/{slug}/credential")
async def delete_provider_credential(
    slug: str,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    prov = (await db.execute(select(AIProvider).where(AIProvider.slug == slug))).scalar_one_or_none()
    if prov is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provider not found")
    prov.encrypted_api_key = None
    prov.health_status = "unconfigured"
    prov.last_latency_ms = None
    health_monitor.clear(slug)
    await record_audit_log(
        db, actor=ctx.user.email, action="provider_credential_removed", resource=slug, user_id=ctx.user.id
    )
    await db.commit()
    return {"removed": True, "slug": slug}


@router.post("/providers/tests/{run_id}/cancel")
async def cancel_provider_test(
    run_id: str,
    ctx: AuthContext = Depends(require_unlocked_session),
) -> Dict[str, Any]:
    cancelled = cancel_running_task(run_id)
    return {"run_id": run_id, "cancelled": cancelled}


@router.post("/providers/test-suite/run")
async def run_test_suite(
    body: TestSuiteRunRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    resolved_targets: List[Dict[str, str]] = []
    for t in body.targets:
        raw_key, _, _ = await resolve_provider_credential(
            db, slug=t.provider_slug, settings=settings, explicit_key=t.api_key, user_id=ctx.user.id
        )
        resolved_targets.append({"provider_slug": t.provider_slug, "model": t.model_identifier, "api_key": raw_key})

    results = await execute_comparison_suite(resolved_targets, body.prompt)
    for res in results:
        await persist_test_run(
            db,
            run_id=res.test_id,
            user_id=ctx.user.id,
            provider_slug=res.provider_slug,
            model_identifier=res.model_identifier,
            test_kind="suite",
            prompt_preview=body.prompt,
            status="passed" if res.success else "failed",
            provider_state=res.provider_state.value,
            error_category=res.error_category.value,
            http_status=res.http_status,
            latency_ms=res.latency_ms,
            tokens_in=res.tokens_in,
            tokens_out=res.tokens_out,
            response_preview=res.response_text,
            error_message=res.error_message,
        )
    return {"results": [r.model_dump(mode="json") for r in results]}


@router.get("/providers/test-history")
async def get_provider_test_history(
    provider_slug: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    stmt = select(ProviderTestRun).order_by(desc(ProviderTestRun.created_at)).limit(limit)
    if provider_slug:
        stmt = stmt.where(ProviderTestRun.provider_slug == provider_slug)
    if status_filter:
        stmt = stmt.where(ProviderTestRun.status == status_filter)
    rows = (await db.execute(stmt)).scalars().all()
    passed = sum(1 for r in rows if r.status == "passed")
    failed = sum(1 for r in rows if r.status == "failed")
    avg_lat = round(sum(r.latency_ms for r in rows) / max(1, len(rows)), 1) if rows else 0.0
    return {
        "summary": {
            "total": len(rows),
            "passed": passed,
            "failed": failed,
            "average_latency_ms": avg_lat,
        },
        "runs": [
            {
                "id": r.id,
                "provider_slug": r.provider_slug,
                "model_identifier": r.model_identifier,
                "test_kind": r.test_kind,
                "prompt_preview": r.prompt_preview,
                "status": r.status,
                "provider_state": r.provider_state,
                "error_category": r.error_category,
                "http_status": r.http_status,
                "latency_ms": r.latency_ms,
                "tokens_in": r.tokens_in,
                "tokens_out": r.tokens_out,
                "response_preview": r.response_preview,
                "error_message": r.error_message,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
    }


@router.get("/providers/health")
async def get_providers_health(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    items = []
    for slug, label in (("openai", "OpenAI"), ("gemini", "Google Gemini"), ("github", "GitHub API")):
        raw_key, source, masked = await resolve_provider_credential(
            db, slug=slug, settings=settings, user_id=ctx.user.id
        )
        snap = health_monitor.get(
            slug=slug,
            display_name=label,
            configured=bool(raw_key),
            key_source=source,
            masked_key=masked if raw_key else None,
        )
        items.append(snap.model_dump(mode="json"))

    return {"providers": items, "note": "Statuses reflect verified test outcomes — never auto-probed by paid polling."}


@router.post("/providers/health/refresh")
async def refresh_non_paid_health(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Refresh safe non-paid connectivity (GitHub /rate_limit) without spending AI tokens."""
    gh_key, gh_src, gh_mask = await resolve_provider_credential(
        db, slug="github", settings=settings, user_id=ctx.user.id
    )
    gh_probe = await probe_github_connectivity(gh_key or None)
    state = ProviderState(gh_probe.get("state", "unknown"))
    health_monitor.record(
        slug="github",
        display_name="GitHub API",
        state=state,
        configured=bool(gh_key),
        key_source=gh_src,
        masked_key=gh_mask if gh_key else None,
        latency_ms=gh_probe.get("latency_ms"),
        http_status=gh_probe.get("http_status"),
        message=str(gh_probe.get("message") or ""),
        extra={"rate_limit_remaining": gh_probe.get("rate_limit_remaining"), "account": gh_probe.get("account")},
    )
    return await get_providers_health(ctx=ctx, db=db, settings=settings)


# --- GitHub Repository Explorer & Bookmarks ---


@router.get("/github/repositories/search")
async def github_search(
    q: str = Query(default="fastapi openai gemini", max_length=200),
    language: Optional[str] = Query(default=None, max_length=64),
    topic: Optional[str] = Query(default=None, max_length=64),
    min_stars: int = Query(default=0, ge=0),
    sort: str = Query(default="stars"),
    per_page: int = Query(default=12, ge=1, le=30),
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    token, src, masked = await resolve_provider_credential(
        db, slug="github", settings=settings, user_id=ctx.user.id
    )
    try:
        res = await search_github_repositories(
            query=q, language=language, topic=topic, min_stars=min_stars, sort=sort, per_page=per_page, token=token or None
        )
        health_monitor.record(
            slug="github",
            display_name="GitHub API",
            state=ProviderState.CONNECTED,
            configured=bool(token),
            key_source=src,
            masked_key=masked if token else None,
            latency_ms=res.get("latency_ms"),
            http_status=200,
            message=f"Search succeeded ({len(res['items'])} repos)",
            extra={"rate_limit_remaining": res.get("rate_limit_remaining")},
        )
        await ws_hub.broadcast_user(ctx.user.id, "github.search.completed", {"query": res["query"], "count": len(res["items"])})
        return res
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=sanitize_error_message(str(exc), token),
        ) from exc


@router.get("/github/repositories/{owner}/{repo}")
async def github_repo_inspect(
    owner: str,
    repo: str,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    token, _, _ = await resolve_provider_credential(db, slug="github", settings=settings, user_id=ctx.user.id)
    try:
        return await inspect_github_repository(owner=owner, repo=repo, token=token or None)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=sanitize_error_message(str(exc), token),
        ) from exc


@router.get("/github/bookmarks")
async def list_github_bookmarks(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (
        await db.execute(
            select(GitHubRepoBookmark)
            .where(GitHubRepoBookmark.user_id == ctx.user.id)
            .order_by(desc(GitHubRepoBookmark.created_at))
        )
    ).scalars().all()
    return {
        "bookmarks": [
            {
                "id": b.id,
                "full_name": b.full_name,
                "html_url": b.html_url,
                "description": b.description,
                "language": b.language,
                "stars": b.stars,
                "forks": b.forks,
                "license_spdx": b.license_spdx,
                "topics": b.topics_json,
                "notes": b.notes,
                "assessment": b.assessment_json,
                "created_at": b.created_at.isoformat(),
            }
            for b in rows
        ]
    }


@router.post("/github/bookmarks")
async def create_github_bookmark(
    body: BookmarkCreateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    row = GitHubRepoBookmark(
        user_id=ctx.user.id,
        full_name=body.full_name,
        html_url=body.html_url,
        description=body.description,
        language=body.language,
        stars=body.stars,
        forks=body.forks,
        license_spdx=body.license_spdx,
        topics_json=body.topics,
        notes=body.notes,
        assessment_json=body.assessment,
    )
    db.add(row)
    await db.commit()
    return {"id": row.id, "full_name": row.full_name}


@router.delete("/github/bookmarks/{bookmark_id}")
async def delete_github_bookmark(
    bookmark_id: str,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    row = await db.get(GitHubRepoBookmark, bookmark_id)
    if row is None or row.user_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bookmark not found")
    await db.delete(row)
    await db.commit()
    return {"deleted": True}


# --- Project Workspace CRUD ---


@router.get("/projects")
async def list_projects(
    q: Optional[str] = Query(default=None),
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (
        await db.execute(
            select(ProjectWorkspaceItem)
            .where(ProjectWorkspaceItem.user_id == ctx.user.id)
            .order_by(desc(ProjectWorkspaceItem.updated_at))
        )
    ).scalars().all()
    items = []
    for p in rows:
        if q and q.strip() and q.strip().lower() not in f"{p.name} {p.description} {p.repo_full_name or ''}".lower():
            continue
        items.append(
            {
                "id": p.id,
                "name": p.name,
                "description": p.description,
                "status": p.status,
                "progress_pct": p.progress_pct,
                "build_status": p.build_status,
                "repo_full_name": p.repo_full_name,
                "notes": p.notes,
                "updated_at": p.updated_at.isoformat(),
                "created_at": p.created_at.isoformat(),
            }
        )
    return {"projects": items}


@router.post("/projects")
async def create_project(
    body: ProjectCreateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    item = ProjectWorkspaceItem(
        user_id=ctx.user.id,
        name=body.name,
        description=body.description,
        status=body.status,
        progress_pct=body.progress_pct,
        build_status=body.build_status,
        repo_full_name=body.repo_full_name,
        notes=body.notes,
    )
    db.add(item)
    await db.commit()
    return {"id": item.id, "name": item.name}


@router.patch("/projects/{project_id}")
async def update_project(
    project_id: str,
    body: ProjectUpdateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    item = await db.get(ProjectWorkspaceItem, project_id)
    if item is None or item.user_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    for k in ("name", "description", "status", "progress_pct", "build_status", "repo_full_name", "notes"):
        val = getattr(body, k)
        if val is not None:
            setattr(item, k, val)
    await db.commit()
    return {"updated": True, "id": item.id}


@router.delete("/projects/{project_id}")
async def delete_project(
    project_id: str,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    item = await db.get(ProjectWorkspaceItem, project_id)
    if item is None or item.user_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    await db.delete(item)
    await db.commit()
    return {"deleted": True}
