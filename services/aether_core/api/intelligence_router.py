"""AETHER Intelligence router: AI chat, multi-model providers, 10 agents, approvals, and vector memory."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.ai.gateway import gateway_metrics
from services.aether_core.ai.memory import compute_local_embedding, search_memories
from services.aether_core.ai.orchestrator import run_orchestrated_chat
from services.aether_core.ai.providers import probe_ollama
from services.aether_core.api.ws import ws_hub
from services.aether_core.config import Settings, get_settings
from services.aether_core.crypto import FieldCipher
from services.aether_core.db.base import get_db_session
from services.aether_core.db.models import (
    AIAgent,
    AIModel,
    AIProvider,
    AgentExecution,
    AgentTask,
    ApplicationSetting,
    AuditLog,
    Automation,
    AutomationExecution,
    Conversation,
    MemoryEntry,
    Message,
    Session as UserSessionModel,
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


class ApprovalRuleItem(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    label: str = Field(min_length=1, max_length=160)
    scope: str = Field(default="read_only", max_length=64)
    enabled: bool = True


class ApprovalRulesUpdateRequest(BaseModel):
    rules: List[ApprovalRuleItem]


class BudgetUpdateRequest(BaseModel):
    monthly_limit_usd: float = Field(ge=1.0, le=100000.0)
    alert_threshold_pct: int = Field(default=80, ge=10, le=100)


class TaskDispatchRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=8000)
    conversation_id: Optional[str] = None
    agent_slug: Optional[str] = None
    model_identifier: Optional[str] = "auto"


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


_FIVE_AGENT_ROLE_MAP = {
    "personal_assistant": "CORE",
    "research_agent": "RESEARCH",
    "coding_agent": "ENGINEERING",
    "system_agent": "SYSTEM",
    "security_agent": "SECURITY",
}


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
                "specialist_role": _FIVE_AGENT_ROLE_MAP.get(a.slug, "SPECIALIST"),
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
    try:
        await ws_hub.broadcast_user(
            ctx.user.id,
            "tool_completed" if body.approved else "task_cancelled",
            {
                "task_id": task.id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "agent_id": task.agent_slug,
                "status": task.status,
                "approved": body.approved,
            },
        )
    except Exception:
        pass
    return {"task_id": task.id, "status": task.status, "approved": body.approved}


@router.get("/ai/metrics")
async def get_ai_and_agent_metrics(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    tasks = (await db.execute(select(AgentTask).where(AgentTask.user_id == ctx.user.id))).scalars().all()
    completed = sum(1 for t in tasks if t.status == "completed")
    awaiting = sum(1 for t in tasks if t.status == "awaiting_approval")
    rejected = sum(1 for t in tasks if t.status == "rejected")
    by_agent: Dict[str, int] = {}
    for t in tasks:
        by_agent[t.agent_slug] = by_agent.get(t.agent_slug, 0) + 1
    return {
        "gateway": gateway_metrics.snapshot(),
        "tasks": {
            "total": len(tasks),
            "completed": completed,
            "awaiting_approval": awaiting,
            "rejected": rejected,
            "by_agent": by_agent,
        },
    }


@router.get("/ai/overview")
async def get_cognitive_os_overview(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

    agents = (await db.execute(select(AIAgent).order_by(AIAgent.name))).scalars().all()
    tasks = (
        await db.execute(select(AgentTask).where(AgentTask.user_id == ctx.user.id).order_by(AgentTask.created_at.desc()))
    ).scalars().all()
    convs = (await db.execute(select(Conversation.id).where(Conversation.user_id == ctx.user.id))).scalars().all()
    msgs: List[Message] = []
    if convs:
        msgs = list(
            (
                await db.execute(
                    select(Message).where(Message.conversation_id.in_(convs), Message.role == "assistant")
                )
            ).scalars().all()
        )
    autos = (
        await db.execute(select(Automation).where(Automation.user_id == ctx.user.id).order_by(Automation.created_at.desc()))
    ).scalars().all()
    audits = (
        await db.execute(
            select(AuditLog).where(AuditLog.user_id == ctx.user.id).order_by(AuditLog.created_at.desc()).limit(12)
        )
    ).scalars().all()
    active_sessions = (
        await db.execute(
            select(UserSessionModel).where(UserSessionModel.user_id == ctx.user.id, UserSessionModel.revoked_at.is_(None))
        )
    ).scalars().all()

    pending_tasks = [t for t in tasks if t.status == "awaiting_approval"]
    completed_24h = [
        t for t in tasks if t.status == "completed" and (t.completed_at or t.created_at) >= now - timedelta(hours=24)
    ]
    running_tasks = [t for t in tasks if t.status in ("queued", "running", "in_progress")]

    today_spend = round(sum(m.estimated_cost_usd for m in msgs if m.created_at >= day_start), 4)
    total_spend = round(sum(m.estimated_cost_usd for m in msgs), 4)
    today_by_provider: Dict[str, float] = {}
    for m in msgs:
        if m.created_at >= day_start:
            key = m.provider or "local"
            today_by_provider[key] = round(today_by_provider.get(key, 0.0) + m.estimated_cost_usd, 4)

    return {
        "generated_at": now.isoformat(),
        "active_sessions": len(active_sessions),
        "fleet": {
            "total_agents": len(agents),
            "specialists_count": sum(1 for a in agents if a.slug in _FIVE_AGENT_ROLE_MAP),
            "pending_approvals": len(pending_tasks),
            "running_tasks": len(running_tasks),
            "closed_24h": len(completed_24h),
            "total_tasks": len(tasks),
            "success_rate_pct": round((sum(1 for t in tasks if t.status == "completed") / len(tasks)) * 100.0, 1)
            if tasks
            else None,
        },
        "spend": {
            "today_usd": today_spend,
            "total_usd": total_spend,
            "today_by_provider": today_by_provider,
        },
        "waiting_on_you": [
            {
                "id": t.id,
                "agent_slug": t.agent_slug,
                "title": t.title,
                "created_at": t.created_at.isoformat(),
                "plan_steps": t.plan_steps,
            }
            for t in pending_tasks[:5]
        ],
        "schedule_preview": [
            {
                "id": a.id,
                "name": a.name,
                "trigger_type": a.trigger_type,
                "is_enabled": a.is_enabled,
                "last_run_at": a.last_run_at.isoformat() if a.last_run_at else None,
            }
            for a in autos[:6]
        ],
        "recent_activity": [
            {
                "id": a.id,
                "actor": a.actor,
                "action": a.action,
                "resource": a.resource,
                "outcome": a.outcome,
                "created_at": a.created_at.isoformat(),
            }
            for a in audits
        ],
        "gateway": gateway_metrics.snapshot(),
    }


@router.get("/ai/executions")
async def list_agent_executions(
    agent_slug: Optional[str] = Query(default=None),
    limit: int = Query(default=40, ge=1, le=100),
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    task_ids = (
        await db.execute(select(AgentTask.id).where(AgentTask.user_id == ctx.user.id))
    ).scalars().all()
    execs: List[AgentExecution] = []
    if task_ids:
        stmt = select(AgentExecution).where(AgentExecution.task_id.in_(task_ids))
        if agent_slug:
            stmt = stmt.where(AgentExecution.agent_slug == agent_slug)
        execs = list((await db.execute(stmt.order_by(AgentExecution.created_at.desc()).limit(limit))).scalars().all())

    auto_ids = (
        await db.execute(select(Automation.id).where(Automation.user_id == ctx.user.id))
    ).scalars().all()
    auto_execs: List[AutomationExecution] = []
    if auto_ids:
        auto_execs = list(
            (
                await db.execute(
                    select(AutomationExecution)
                    .where(AutomationExecution.automation_id.in_(auto_ids))
                    .order_by(AutomationExecution.started_at.desc())
                    .limit(20)
                )
            ).scalars().all()
        )

    return {
        "executions": [
            {
                "id": e.id,
                "task_id": e.task_id,
                "agent_slug": e.agent_slug,
                "tool_name": e.tool_name,
                "status": e.status,
                "latency_ms": e.latency_ms,
                "output_payload": e.output_payload,
                "created_at": e.created_at.isoformat(),
            }
            for e in execs
        ],
        "automation_executions": [
            {
                "id": ae.id,
                "automation_id": ae.automation_id,
                "status": ae.status,
                "step_logs": ae.step_logs,
                "error_message": ae.error_message,
                "started_at": ae.started_at.isoformat(),
                "finished_at": ae.finished_at.isoformat() if ae.finished_at else None,
            }
            for ae in auto_execs
        ],
    }


@router.get("/ai/approvals/summary")
async def get_approvals_summary(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    tasks = (
        await db.execute(select(AgentTask).where(AgentTask.user_id == ctx.user.id).order_by(AgentTask.created_at.desc()))
    ).scalars().all()

    pending = [t for t in tasks if t.status == "awaiting_approval"]
    approved_today = sum(
        1
        for t in tasks
        if t.approved_by_user is True and (t.completed_at or t.created_at) >= day_start
    )
    denied_today = sum(
        1
        for t in tasks
        if t.approved_by_user is False and (t.completed_at or t.created_at) >= day_start
    )
    auto_completed = sum(1 for t in tasks if t.status == "completed" and t.approved_by_user is None)
    waits = [
        max(0.0, ((t.completed_at - t.created_at).total_seconds() / 60.0))
        for t in tasks
        if t.approved_by_user is not None and t.completed_at is not None
    ]
    avg_wait_min = round(sum(waits) / len(waits), 1) if waits else None

    hourly = [0] * 24
    cutoff = now - timedelta(hours=24)
    for t in tasks:
        ts = t.completed_at or t.created_at
        if ts >= cutoff:
            hourly[ts.hour] += 1

    rules_row = await db.get(ApplicationSetting, f"approval_rules:{ctx.user.id}")
    default_rules = [
        {"id": "read-only-search", "label": "Read-only memory & repository search", "scope": "read_only", "enabled": True},
        {"id": "telemetry-checks", "label": "Local host telemetry & readiness probes", "scope": "system", "enabled": True},
    ]
    rules = (rules_row.value_json.get("rules") if rules_row else None) or default_rules

    return {
        "pending": [
            {
                "id": t.id,
                "agent_slug": t.agent_slug,
                "title": t.title,
                "input_prompt": t.input_prompt,
                "plan_steps": t.plan_steps,
                "created_at": t.created_at.isoformat(),
            }
            for t in pending
        ],
        "counts": {
            "pending": len(pending),
            "approved_today": approved_today,
            "denied_today": denied_today,
            "auto_approved": auto_completed,
            "avg_wait_minutes": avg_wait_min,
        },
        "decisions_by_hour": [{"hour": h, "count": hourly[h]} for h in range(24)],
        "rules": rules,
    }


@router.put("/ai/approvals/rules")
async def save_approval_rules(
    body: ApprovalRulesUpdateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    key = f"approval_rules:{ctx.user.id}"
    payload = {"rules": [r.model_dump() for r in body.rules]}
    row = await db.get(ApplicationSetting, key)
    if row is None:
        db.add(ApplicationSetting(key=key, value_json=payload))
    else:
        row.value_json = payload
    await record_audit_log(
        db,
        actor=ctx.user.email,
        action="approval_rules_updated",
        resource=key,
        user_id=ctx.user.id,
        details={"count": len(body.rules)},
    )
    await db.commit()
    return payload


@router.get("/ai/usage/summary")
async def get_usage_and_cost_summary(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = day_start - timedelta(days=6)
    month_start = day_start.replace(day=1)

    convs = (await db.execute(select(Conversation.id).where(Conversation.user_id == ctx.user.id))).scalars().all()
    msgs: List[Message] = []
    if convs:
        msgs = list(
            (
                await db.execute(
                    select(Message).where(Message.conversation_id.in_(convs), Message.role == "assistant")
                )
            ).scalars().all()
        )

    today_usd = round(sum(m.estimated_cost_usd for m in msgs if m.created_at >= day_start), 4)
    last_7d_usd = round(sum(m.estimated_cost_usd for m in msgs if m.created_at >= week_start), 4)
    this_month_usd = round(sum(m.estimated_cost_usd for m in msgs if m.created_at >= month_start), 4)
    days_elapsed = max(1, now.day)
    projected_month_usd = round((this_month_usd / days_elapsed) * 30.0, 2) if this_month_usd > 0 else 0.0

    daily_map: Dict[str, Dict[str, float]] = {}
    for offset in range(13, -1, -1):
        d = (day_start - timedelta(days=offset)).strftime("%Y-%m-%d")
        daily_map[d] = {}
    for m in msgs:
        d_key = m.created_at.astimezone(timezone.utc).strftime("%Y-%m-%d")
        if d_key in daily_map:
            prov = m.provider or "local"
            daily_map[d_key][prov] = round(daily_map[d_key].get(prov, 0.0) + m.estimated_cost_usd, 5)

    daily_14d = [
        {"date": d, "by_provider": provs, "total_usd": round(sum(provs.values()), 4)}
        for d, provs in daily_map.items()
    ]

    agent_stats: Dict[str, Dict[str, Any]] = {}
    for m in msgs:
        slug = m.agent_slug or "personal_assistant"
        row = agent_stats.setdefault(
            slug,
            {"agent_slug": slug, "tokens_in": 0, "tokens_out": 0, "cost_usd": 0.0, "responses": 0},
        )
        row["tokens_in"] += int(m.tokens_in or 0)
        row["tokens_out"] += int(m.tokens_out or 0)
        row["cost_usd"] = round(float(row["cost_usd"]) + float(m.estimated_cost_usd or 0.0), 5)
        row["responses"] += 1

    for row in agent_stats.values():
        row["per_response_usd"] = round(row["cost_usd"] / max(1, row["responses"]), 5)

    budget_row = await db.get(ApplicationSetting, f"monthly_budget:{ctx.user.id}")
    budget_cfg = (budget_row.value_json if budget_row else None) or {
        "monthly_limit_usd": 120.0,
        "alert_threshold_pct": 80,
    }

    return {
        "totals": {
            "today_usd": today_usd,
            "last_7_days_usd": last_7d_usd,
            "this_month_usd": this_month_usd,
            "projected_month_usd": projected_month_usd,
            "total_tokens": sum(int(m.tokens_in or 0) + int(m.tokens_out or 0) for m in msgs),
            "responses_count": len(msgs),
        },
        "daily_14d": daily_14d,
        "by_agent": sorted(agent_stats.values(), key=lambda x: x["cost_usd"], reverse=True),
        "budget": {
            "monthly_limit_usd": float(budget_cfg.get("monthly_limit_usd", 120.0)),
            "alert_threshold_pct": int(budget_cfg.get("alert_threshold_pct", 80)),
            "spent_month_usd": this_month_usd,
        },
        "external_quota_limits": {
            "status": "unavailable",
            "reason": "Provider 5h/weekly quota windows are not exposed via configured API keys.",
        },
        "gateway": gateway_metrics.snapshot(),
    }


@router.put("/settings/budget")
async def update_monthly_budget(
    body: BudgetUpdateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    key = f"monthly_budget:{ctx.user.id}"
    payload = body.model_dump()
    row = await db.get(ApplicationSetting, key)
    if row is None:
        db.add(ApplicationSetting(key=key, value_json=payload))
    else:
        row.value_json = payload
    await db.commit()
    return payload


@router.post("/ai/tasks")
async def dispatch_task_command(
    body: TaskDispatchRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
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
