"""Ecosystem router: Integrations, Gmail, Calendar, Devices, Automations, Files, Browser, Notes, Telemetry, Analytics."""

from __future__ import annotations

import secrets
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.automation.engine import execute_automation
from services.aether_core.companion.server import RESTRICTED_TOOL_REGISTRY, execute_restricted_tool
from services.aether_core.companion.telemetry import telemetry_collector
from services.aether_core.config import Settings, get_settings
from services.aether_core.crypto import FieldCipher
from services.aether_core.db.base import get_db_session
from services.aether_core.db.models import (
    AuditLog,
    Automation,
    AutomationExecution,
    Device,
    DeviceCommand,
    Integration,
    Message,
    Notification,
    SecurityEvent,
    UserNote,
    UserProfile,
)
from services.aether_core.devices.gateway import execute_device_command, sync_home_assistant
from services.aether_core.integrations.connectors import inspect_url_safely, test_and_connect_token_integration
from services.aether_core.integrations.google_oauth import (
    complete_google_oauth_callback,
    create_calendar_event,
    create_or_send_gmail,
    is_google_oauth_configured,
    list_calendar_events,
    list_gmail_messages,
    revoke_google_oauth,
    start_google_oauth_flow,
)
from services.aether_core.security.audit import record_audit_log
from services.aether_core.security.dependencies import AuthContext, require_unlocked_session

router = APIRouter(prefix="/api/v1", tags=["ecosystem"])


class TokenConnectRequest(BaseModel):
    token: str = Field(min_length=4)
    extra_config: Dict[str, Any] = {}


class GmailSendRequest(BaseModel):
    to: str
    subject: str
    body: str
    send_immediately: bool = False
    confirmed: bool = False


class CalendarCreateRequest(BaseModel):
    summary: str
    start_iso: str
    end_iso: str
    description: str = ""


class DeviceCreateRequest(BaseModel):
    external_id: str
    name: str
    category: str = "light"
    room: str = "Command Room"
    adapter_type: str = "mqtt"
    is_simulated: bool = False
    requires_confirmation: bool = False


class DeviceCommandRequest(BaseModel):
    command: str
    params: Dict[str, Any] = {}
    confirmed: bool = False


class HomeAssistantSyncRequest(BaseModel):
    url: Optional[str] = None
    token: Optional[str] = None


class AutomationCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str = ""
    trigger_type: str = "manual"
    trigger_config: Dict[str, Any] = {}
    conditions: List[Dict[str, Any]] = []
    ai_processing: Dict[str, Any] = {}
    actions: List[Dict[str, Any]] = []
    requires_approval: bool = False


class AutomationRunRequest(BaseModel):
    trigger_payload: Dict[str, Any] = {}
    approved: bool = False


class NoteCreateRequest(BaseModel):
    title: str = "HUD Note"
    content: str = Field(min_length=1, max_length=4000)


class BrowserInspectRequest(BaseModel):
    url: str


class CompanionExecRequest(BaseModel):
    tool_id: str
    params: Dict[str, Any] = {}
    confirmed: bool = False


class HudPreferencesUpdate(BaseModel):
    display_name: Optional[str] = None
    callsign: Optional[str] = None
    hud_theme: Optional[str] = None
    perspective_3d: Optional[bool] = None
    reduced_motion: Optional[bool] = None
    performance_mode: Optional[bool] = None


# --- Integrations & Google Services ---

@router.get("/integrations")
async def list_integrations(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    rows = (await db.execute(select(Integration).order_by(Integration.category, Integration.name))).scalars().all()
    return {
        "google_oauth_configured": is_google_oauth_configured(settings),
        "integrations": [
            {
                "id": i.id,
                "slug": i.slug,
                "name": i.name,
                "category": i.category,
                "status": i.status,
                "required_scopes": i.required_scopes,
                "available_actions": i.available_actions,
                "health_message": i.health_message,
                "last_sync_at": i.last_sync_at.isoformat() if i.last_sync_at else None,
            }
            for i in rows
        ],
    }


@router.post("/integrations/google/oauth/start")
async def google_oauth_start(
    ctx: AuthContext = Depends(require_unlocked_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    state = f"{ctx.user.id}:{secrets.token_urlsafe(16)}"
    return start_google_oauth_flow(settings, state=state)


@router.get("/integrations/google/callback")
async def google_oauth_callback(
    code: str = Query(...),
    state: str = Query(""),
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    cipher = FieldCipher(settings.master_key_b64)
    try:
        return await complete_google_oauth_callback(db, user_id=ctx.user.id, code=code, settings=settings, cipher=cipher)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/integrations/google/disconnect")
async def google_oauth_disconnect(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    await revoke_google_oauth(db, user_id=ctx.user.id)
    return {"disconnected": True}


@router.post("/integrations/{slug}/connect-token")
async def connect_token_integration(
    slug: str,
    body: TokenConnectRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    cipher = FieldCipher(settings.master_key_b64)
    try:
        return await test_and_connect_token_integration(
            db, user_id=ctx.user.id, slug=slug, token=body.token, cipher=cipher, extra_config=body.extra_config
        )
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/integrations/gmail/messages")
async def gmail_messages(
    query: str = "in:inbox",
    max_results: int = 10,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    cipher = FieldCipher(settings.master_key_b64)
    return await list_gmail_messages(db, user_id=ctx.user.id, settings=settings, cipher=cipher, query=query, max_results=max_results)


@router.post("/integrations/gmail/compose")
async def gmail_compose(
    body: GmailSendRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    if body.send_immediately and not body.confirmed:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Sending email requires explicit confirmation.")
    cipher = FieldCipher(settings.master_key_b64)
    try:
        return await create_or_send_gmail(
            db,
            user_id=ctx.user.id,
            settings=settings,
            cipher=cipher,
            to_addr=body.to,
            subject=body.subject,
            body=body.body,
            send_immediately=body.send_immediately,
        )
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/integrations/calendar/events")
async def calendar_events(
    days: int = 7,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    cipher = FieldCipher(settings.master_key_b64)
    return await list_calendar_events(db, user_id=ctx.user.id, settings=settings, cipher=cipher, days_ahead=days)


@router.post("/integrations/calendar/events")
async def calendar_create(
    body: CalendarCreateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    cipher = FieldCipher(settings.master_key_b64)
    try:
        return await create_calendar_event(
            db,
            user_id=ctx.user.id,
            settings=settings,
            cipher=cipher,
            summary=body.summary,
            start_iso=body.start_iso,
            end_iso=body.end_iso,
            description=body.description,
        )
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


# --- Devices & Smart Home ---

@router.get("/devices")
async def list_devices(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    devs = (await db.execute(select(Device).order_by(Device.is_simulated, Device.room, Device.name))).scalars().all()
    cmds = (await db.execute(select(DeviceCommand).order_by(DeviceCommand.created_at.desc()).limit(20))).scalars().all()
    return {
        "devices": [
            {
                "id": d.id,
                "external_id": d.external_id,
                "name": d.name,
                "category": d.category,
                "room": d.room,
                "adapter_type": d.adapter_type,
                "is_simulated": d.is_simulated,
                "is_online": d.is_online,
                "state_json": d.state_json,
                "capabilities": d.capabilities,
                "requires_confirmation": d.requires_confirmation,
                "energy_watts": d.energy_watts,
                "last_communication_at": d.last_communication_at.isoformat(),
            }
            for d in devs
        ],
        "recent_commands": [
            {
                "id": c.id,
                "device_id": c.device_id,
                "command": c.command,
                "status": c.status,
                "acknowledged": c.acknowledged,
                "result_message": c.result_message,
                "created_at": c.created_at.isoformat(),
            }
            for c in cmds
        ],
    }


@router.post("/devices")
async def register_device(
    body: DeviceCreateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    dev = Device(
        external_id=body.external_id,
        name=body.name,
        category=body.category,
        room=body.room,
        adapter_type=body.adapter_type,
        is_simulated=body.is_simulated,
        is_online=True,
        capabilities=["toggle", "turn_on", "turn_off"],
        requires_confirmation=body.requires_confirmation,
    )
    db.add(dev)
    await db.commit()
    return {"id": dev.id, "external_id": dev.external_id}


@router.post("/devices/{device_id}/command")
async def send_device_command(
    device_id: str,
    body: DeviceCommandRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    dev = await db.get(Device, device_id)
    if dev is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
    rec = await execute_device_command(
        db,
        device=dev,
        user_id=ctx.user.id,
        command=body.command,
        params=body.params,
        confirmed=body.confirmed,
        settings=settings,
    )
    return {
        "command_id": rec.id,
        "status": rec.status,
        "acknowledged": rec.acknowledged,
        "result_message": rec.result_message,
        "device_state": dev.state_json,
        "is_simulated": dev.is_simulated,
    }


@router.post("/devices/home-assistant/sync")
async def ha_sync(
    body: HomeAssistantSyncRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    url = body.url or settings.home_assistant_url
    token = body.token or settings.home_assistant_token
    try:
        return await sync_home_assistant(db, ha_url=url, ha_token=token)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


# --- Automations ---

@router.get("/automations")
async def list_automations(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (
        await db.execute(select(Automation).where(Automation.user_id == ctx.user.id).order_by(Automation.created_at.desc()))
    ).scalars().all()
    execs = (
        await db.execute(select(AutomationExecution).order_by(AutomationExecution.started_at.desc()).limit(25))
    ).scalars().all()
    return {
        "automations": [
            {
                "id": a.id,
                "name": a.name,
                "description": a.description,
                "is_enabled": a.is_enabled,
                "trigger_type": a.trigger_type,
                "conditions": a.conditions,
                "ai_processing": a.ai_processing,
                "actions": a.actions,
                "requires_approval": a.requires_approval,
                "last_run_at": a.last_run_at.isoformat() if a.last_run_at else None,
            }
            for a in rows
        ],
        "executions": [
            {
                "id": e.id,
                "automation_id": e.automation_id,
                "status": e.status,
                "step_logs": e.step_logs,
                "error_message": e.error_message,
                "started_at": e.started_at.isoformat(),
                "finished_at": e.finished_at.isoformat() if e.finished_at else None,
            }
            for e in execs
        ],
    }


@router.post("/automations")
async def create_automation(
    body: AutomationCreateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    auto = Automation(
        user_id=ctx.user.id,
        name=body.name,
        description=body.description,
        trigger_type=body.trigger_type,
        trigger_config=body.trigger_config,
        conditions=body.conditions,
        ai_processing=body.ai_processing,
        actions=body.actions,
        requires_approval=body.requires_approval,
    )
    db.add(auto)
    await db.commit()
    return {"id": auto.id, "name": auto.name}


@router.post("/automations/{automation_id}/run")
async def run_automation(
    automation_id: str,
    body: AutomationRunRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    auto = await db.get(Automation, automation_id)
    if auto is None or auto.user_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Automation not found")
    ex = await execute_automation(db, auto, trigger_payload=body.trigger_payload, approved=body.approved)
    return {"execution_id": ex.id, "status": ex.status, "step_logs": ex.step_logs, "error": ex.error_message}


class AutomationToggleRequest(BaseModel):
    is_enabled: bool


@router.patch("/automations/{automation_id}")
async def toggle_automation(
    automation_id: str,
    body: AutomationToggleRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    auto = await db.get(Automation, automation_id)
    if auto is None or auto.user_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Automation not found")
    auto.is_enabled = body.is_enabled
    await db.commit()
    return {"id": auto.id, "is_enabled": auto.is_enabled}


@router.delete("/automations/{automation_id}")
async def delete_automation(
    automation_id: str,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    auto = await db.get(Automation, automation_id)
    if auto is None or auto.user_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Automation not found")
    await db.delete(auto)
    await db.commit()
    return {"deleted": True}


# --- Companion, Telemetry, Files, Browser, Notes, Activity, Analytics, Settings ---

@router.get("/telemetry/live")
async def live_telemetry(ctx: AuthContext = Depends(require_unlocked_session)) -> Dict[str, Any]:
    return telemetry_collector.collect()


@router.get("/companion/tools")
async def companion_tools(ctx: AuthContext = Depends(require_unlocked_session)) -> Dict[str, Any]:
    return {"tools": [t.__dict__ for t in RESTRICTED_TOOL_REGISTRY]}


@router.post("/companion/execute")
async def companion_execute(
    body: CompanionExecRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    try:
        res = execute_restricted_tool(body.tool_id, body.params, confirmed=body.confirmed, settings=settings)
    except PermissionError as exc:
        await record_audit_log(db, actor=ctx.user.email, action="companion_denied", resource=body.tool_id, outcome="denied", user_id=ctx.user.id)
        await db.commit()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    await record_audit_log(db, actor=ctx.user.email, action="companion_tool", resource=body.tool_id, user_id=ctx.user.id)
    await db.commit()
    return res


@router.post("/browser/inspect")
async def browser_inspect(
    body: BrowserInspectRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
) -> Dict[str, Any]:
    try:
        return await inspect_url_safely(body.url)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/notes")
async def list_notes(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (await db.execute(select(UserNote).where(UserNote.user_id == ctx.user.id).order_by(UserNote.updated_at.desc()))).scalars().all()
    return {"notes": [{"id": n.id, "title": n.title, "content": n.content, "updated_at": n.updated_at.isoformat()} for n in rows]}


@router.post("/notes")
async def create_note(
    body: NoteCreateRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    note = UserNote(user_id=ctx.user.id, title=body.title, content=body.content)
    db.add(note)
    await db.commit()
    return {"id": note.id, "title": note.title, "content": note.content}


@router.delete("/notes/{note_id}")
async def delete_note(
    note_id: str,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    note = await db.get(UserNote, note_id)
    if note is None or note.user_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")
    await db.delete(note)
    await db.commit()
    return {"deleted": True}


@router.get("/activity")
async def activity_timeline(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    audits = (await db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(40))).scalars().all()
    sec_evs = (await db.execute(select(SecurityEvent).order_by(SecurityEvent.created_at.desc()).limit(30))).scalars().all()
    notifs = (await db.execute(select(Notification).order_by(Notification.created_at.desc()).limit(25))).scalars().all()
    return {
        "audit_logs": [
            {"id": a.id, "actor": a.actor, "action": a.action, "resource": a.resource, "outcome": a.outcome, "created_at": a.created_at.isoformat()}
            for a in audits
        ],
        "security_events": [
            {"id": e.id, "event_type": e.event_type, "severity": e.severity, "summary": e.summary, "created_at": e.created_at.isoformat()}
            for e in sec_evs
        ],
        "notifications": [
            {"id": n.id, "title": n.title, "message": n.message, "severity": n.severity, "source": n.source, "is_read": n.is_read, "created_at": n.created_at.isoformat()}
            for n in notifs
        ],
    }


@router.get("/analytics")
async def system_analytics(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    msgs = (await db.execute(select(Message).where(Message.role == "assistant"))).scalars().all()
    total_tokens = sum(m.tokens_in + m.tokens_out for m in msgs)
    total_cost = round(sum(m.estimated_cost_usd for m in msgs), 6)
    avg_latency = round(sum(m.latency_ms for m in msgs) / max(1, len(msgs)), 1)
    by_provider: Dict[str, int] = {}
    for m in msgs:
        k = m.provider or "unknown"
        by_provider[k] = by_provider.get(k, 0) + 1

    dev_online = (await db.execute(select(func.count(Device.id)).where(Device.is_online.is_(True)))).scalar() or 0
    sec_count = (await db.execute(select(func.count(SecurityEvent.id)))).scalar() or 0
    return {
        "ai_responses_count": len(msgs),
        "total_tokens": total_tokens,
        "estimated_total_cost_usd": total_cost,
        "average_latency_ms": avg_latency,
        "usage_by_provider": by_provider,
        "online_devices": dev_online,
        "security_events_total": sec_count,
        "host_telemetry": telemetry_collector.collect(),
    }


@router.put("/settings/hud")
async def update_hud_settings(
    body: HudPreferencesUpdate,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    prof = (await db.execute(select(UserProfile).where(UserProfile.user_id == ctx.user.id))).scalar_one_or_none()
    if prof is None:
        prof = UserProfile(user_id=ctx.user.id)
        db.add(prof)
    for k in ("display_name", "callsign", "hud_theme", "perspective_3d", "reduced_motion", "performance_mode"):
        val = getattr(body, k)
        if val is not None:
            setattr(prof, k, val)
    await db.commit()
    return {"updated": True}
