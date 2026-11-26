"""AETHER Intelligence router: AI chat, multi-model providers, 10 agents, approvals, and vector memory."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.ai.memory import compute_local_embedding, search_memories
from services.aether_core.ai.orchestrator import run_orchestrated_chat
from services.aether_core.ai.providers import probe_ollama
from services.aether_core.config import Settings, get_settings
from services.aether_core.crypto import FieldCipher
from services.aether_core.db.base import get_db_session
from services.aether_core.db.models import (
    AIAgent,
    AIModel,
    AIProvider,
    AgentTask,
    ApplicationSetting,
    Conversation,
    MemoryEntry,
    Message,
)
from services.aether_core.security.audit import record_audit_log
from services.aether_core.security.dependencies import AuthContext, require_unlocked_session
from services.aether_core.security.rate_limit import rate_limiter

router = APIRouter(prefix="/api/v1", tags=["intelligence"])


class ChatRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=12000)
    conversation_id: Optional[str] = None
    agent_slug: Optional[str] = None
    model_identifier: Optional[str] = None


class ProviderUpdateRequest(BaseModel):
    api_key: Optional[str] = None
    base_url: Optional[str] = None
    is_enabled: Optional[bool] = None
    priority: Optional[int] = None


class RoutingUpdateRequest(BaseModel):
    mode: str = "auto"
    preferred_model: str = "aether-offline-v1"
    fallback_enabled: bool = True


class MemoryCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=180)
    content: str = Field(min_length=1, max_length=4000)
    category: str = "preference"
    memory_type: str = "long_term"
    tags: List[str] = []
    user_approved: bool = True
    retention_days: int = Field(default=365, ge=1, le=3650)


class MemorySearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    top_k: int = Field(default=5, ge=1, le=20)


class ApprovalDecisionRequest(BaseModel):
    approved: bool


@router.get("/ai/conversations")
async def list_conversations(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (
        await db.execute(
            select(Conversation).where(Conversation.user_id == ctx.user.id).order_by(Conversation.updated_at.desc()).limit(30)
        )
    ).scalars().all()
    return {
        "conversations": [
            {
                "id": c.id,
                "title": c.title,
                "agent_slug": c.agent_slug,
                "model_id": c.model_id,
                "updated_at": c.updated_at.isoformat(),
            }
            for c in rows
        ]
    }


@router.get("/ai/conversations/{conversation_id}/messages")
async def get_conversation_messages(
    conversation_id: str,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    conv = await db.get(Conversation, conversation_id)
    if conv is None or conv.user_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    msgs = (
        await db.execute(select(Message).where(Message.conversation_id == conv.id).order_by(Message.created_at.asc()))
    ).scalars().all()
    return {
        "conversation": {"id": conv.id, "title": conv.title, "agent_slug": conv.agent_slug},
        "messages": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "provider": m.provider,
                "model_name": m.model_name,
                "agent_slug": m.agent_slug,
                "tokens_in": m.tokens_in,
                "tokens_out": m.tokens_out,
                "estimated_cost_usd": m.estimated_cost_usd,
                "latency_ms": m.latency_ms,
                "meta": m.meta,
                "created_at": m.created_at.isoformat(),
            }
            for m in msgs
        ],
    }


@router.post("/ai/chat")
async def ai_chat(
    body: ChatRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    allowed, retry_after = rate_limiter.check(f"ai_chat:{ctx.user.id}", limit=30, window_seconds=60)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Assistant rate limit exceeded. Please retry briefly.",
            headers={"Retry-After": str(retry_after)},
        )
    cipher = FieldCipher(settings.master_key_b64)
    return await run_orchestrated_chat(
        db,
        user_id=ctx.user.id,
        prompt=body.prompt,
        conversation_id=body.conversation_id,
        agent_slug=body.agent_slug,
        model_identifier=body.model_identifier,
        settings=settings,
        cipher=cipher,
        sentinel_state=ctx.session.sentinel_state,
    )


@router.get("/ai/providers")
async def list_providers(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    provs = (await db.execute(select(AIProvider).order_by(AIProvider.priority))).scalars().all()
    models = (await db.execute(select(AIModel))).scalars().all()
    routing = await db.get(ApplicationSetting, "ai_routing")

    ollama_probe = await probe_ollama(settings.ollama_base_url)
    out_provs = []
    for p in provs:
        has_env = (
            (p.slug == "openai" and bool(settings.openai_api_key))
            or (p.slug == "gemini" and bool(settings.gemini_api_key))
            or (p.slug == "anthropic" and bool(settings.anthropic_api_key))
        )
        has_db_key = bool(p.encrypted_api_key)
        status_label = p.health_status
        if p.slug == "local_offline":
            status_label = "ready"
        elif p.slug == "ollama":
            status_label = "ready" if ollama_probe.get("available") else "offline"
        elif has_env or has_db_key:
            status_label = "configured"
        else:
            status_label = "requires_api_key"
        out_provs.append(
            {
                "slug": p.slug,
                "display_name": p.display_name,
                "is_enabled": p.is_enabled,
                "is_local": p.is_local,
                "priority": p.priority,
                "has_key_configured": has_env or has_db_key,
                "base_url": p.base_url,
                "health_status": status_label,
                "last_latency_ms": ollama_probe.get("latency_ms") if p.slug == "ollama" else p.last_latency_ms,
                "local_models": ollama_probe.get("models", []) if p.slug == "ollama" else [],
            }
        )

    return {
        "providers": out_provs,
        "models": [
            {
                "id": m.id,
                "provider_slug": m.provider_slug,
                "model_identifier": m.model_identifier,
                "display_name": m.display_name,
                "task_specialty": m.task_specialty,
                "context_window": m.context_window,
                "input_cost_per_1m": m.input_cost_per_1m,
                "output_cost_per_1m": m.output_cost_per_1m,
                "is_default": m.is_default,
                "is_enabled": m.is_enabled,
            }
            for m in models
        ],
        "routing": routing.value_json if routing else {"mode": "auto", "preferred_model": "aether-offline-v1", "fallback_enabled": True},
    }


@router.put("/ai/providers/{slug}")
async def update_provider(
    slug: str,
    body: ProviderUpdateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    prov = (await db.execute(select(AIProvider).where(AIProvider.slug == slug))).scalar_one_or_none()
    if prov is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provider not found")
    cipher = FieldCipher(settings.master_key_b64)
    if body.api_key is not None:
        prov.encrypted_api_key = cipher.encrypt_str(body.api_key.strip(), aad=f"provider:{slug}") if body.api_key.strip() else None
        prov.health_status = "configured" if body.api_key.strip() else "requires_api_key"
    if body.base_url is not None:
        prov.base_url = body.base_url.strip()
    if body.is_enabled is not None:
        prov.is_enabled = body.is_enabled
    if body.priority is not None:
        prov.priority = body.priority
    await record_audit_log(db, actor=ctx.user.email, action="ai_provider_updated", resource=slug, user_id=ctx.user.id)
    await db.commit()
    return {"updated": True, "slug": slug, "health_status": prov.health_status}


@router.put("/ai/routing")
async def update_routing(
    body: RoutingUpdateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    row = await db.get(ApplicationSetting, "ai_routing")
    val = body.model_dump()
    if row is None:
        db.add(ApplicationSetting(key="ai_routing", value_json=val))
    else:
        row.value_json = val
    await db.commit()
    return {"routing": val}


@router.get("/ai/agents")
async def list_agents_and_tasks(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    agents = (await db.execute(select(AIAgent).order_by(AIAgent.name))).scalars().all()
    tasks = (
        await db.execute(
            select(AgentTask).where(AgentTask.user_id == ctx.user.id).order_by(AgentTask.created_at.desc()).limit(25)
        )
    ).scalars().all()
    return {
        "agents": [
            {
                "id": a.id,
                "slug": a.slug,
                "name": a.name,
                "description": a.description,
                "allowed_tools": a.allowed_tools,
                "preferred_model": a.preferred_model,
                "requires_approval_for_mutations": a.requires_approval_for_mutations,
                "is_enabled": a.is_enabled,
                "status": a.status,
            }
            for a in agents
        ],
        "tasks": [
            {
                "id": t.id,
                "agent_slug": t.agent_slug,
                "title": t.title,
                "status": t.status,
                "requires_approval": t.requires_approval,
                "approved_by_user": t.approved_by_user,
                "plan_steps": t.plan_steps,
                "result_summary": t.result_summary,
                "created_at": t.created_at.isoformat(),
            }
            for t in tasks
        ],
    }


@router.post("/ai/approvals/{task_id}")
async def decide_task_approval(
    task_id: str,
    body: ApprovalDecisionRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    task = await db.get(AgentTask, task_id)
    if task is None or task.user_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    task.approved_by_user = body.approved
    task.status = "completed" if body.approved else "rejected"
    task.completed_at = datetime.now(timezone.utc)
    task.result_summary = "Approved and logged by operator." if body.approved else "Rejected by operator policy."
    await record_audit_log(
        db,
        actor=ctx.user.email,
        action="agent_task_decision",
        resource=f"task:{task.id}",
        user_id=ctx.user.id,
        details={"approved": body.approved},
    )
    await db.commit()
    return {"task_id": task.id, "status": task.status, "approved": body.approved}


# --- Personal Memory & Vector RAG ---

@router.get("/memory")
async def list_memories(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (
        await db.execute(
            select(MemoryEntry).where(MemoryEntry.user_id == ctx.user.id).order_by(MemoryEntry.updated_at.desc())
        )
    ).scalars().all()
    return {
        "memories": [
            {
                "id": m.id,
                "memory_type": m.memory_type,
                "category": m.category,
                "title": m.title,
                "content": m.content,
                "tags": m.tags,
                "user_approved": m.user_approved,
                "retention_days": m.retention_days,
                "created_at": m.created_at.isoformat(),
            }
            for m in rows
        ]
    }


@router.post("/memory")
async def create_memory(
    body: MemoryCreateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    emb = compute_local_embedding(f"{body.title} {body.content} {' '.join(body.tags)}")
    entry = MemoryEntry(
        user_id=ctx.user.id,
        memory_type=body.memory_type,
        category=body.category,
        title=body.title,
        content=body.content,
        tags=body.tags,
        embedding=emb,
        user_approved=body.user_approved,
        retention_days=body.retention_days,
    )
    db.add(entry)
    await db.commit()
    return {"id": entry.id, "title": entry.title, "embedding_dim": len(emb)}


@router.post("/memory/search")
async def semantic_memory_search(
    body: MemorySearchRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    matches = await search_memories(db, user_id=ctx.user.id, query=body.query, top_k=body.top_k, only_approved=False)
    return {
        "results": [
            {
                "id": m.id,
                "title": m.title,
                "category": m.category,
                "content": m.content,
                "tags": m.tags,
                "user_approved": m.user_approved,
                "score": score,
            }
            for m, score in matches
        ]
    }


@router.delete("/memory/{memory_id}")
async def delete_memory(
    memory_id: str,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    entry = await db.get(MemoryEntry, memory_id)
    if entry is None or entry.user_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory entry not found")
    await db.delete(entry)
    await db.commit()
    return {"deleted": True}
