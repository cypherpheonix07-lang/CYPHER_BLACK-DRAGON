"""Persistent audit logging and security event recording."""

from __future__ import annotations

from typing import Any, Dict, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.db.models import AuditLog, Notification, SecurityEvent


async def record_security_event(
    db: AsyncSession,
    *,
    event_type: str,
    summary: str,
    severity: str = "info",
    user_id: Optional[str] = None,
    session_id: Optional[str] = None,
    ip_address: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    notify: bool = False,
) -> SecurityEvent:
    ev = SecurityEvent(
        user_id=user_id,
        session_id=session_id,
        event_type=event_type,
        severity=severity,
        summary=summary,
        ip_address=ip_address,
        details=details or {},
    )
    db.add(ev)
    if notify:
        db.add(
            Notification(
                user_id=user_id,
                title=f"Sentinel: {event_type}",
                message=summary,
                severity=severity,
                source="sentinel",
            )
        )
    await db.flush()
    return ev


async def record_audit_log(
    db: AsyncSession,
    *,
    actor: str,
    action: str,
    resource: str,
    outcome: str = "success",
    user_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
) -> AuditLog:
    entry = AuditLog(
        user_id=user_id,
        actor=actor,
        action=action,
        resource=resource,
        outcome=outcome,
        details=details or {},
    )
    db.add(entry)
    await db.flush()
    return entry
