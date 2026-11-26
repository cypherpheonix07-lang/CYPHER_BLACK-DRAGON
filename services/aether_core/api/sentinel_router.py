"""AETHER Sentinel & Biometric Face Verification router."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.config import Settings, get_settings
from services.aether_core.crypto import FieldCipher, PasswordService
from services.aether_core.db.base import get_db_session
from services.aether_core.db.models import (
    ApplicationSetting,
    AuthenticationCredential,
    FaceTemplate,
    SecurityEvent,
    Session,
)
from services.aether_core.security.audit import record_security_event
from services.aether_core.security.dependencies import (
    AuthContext,
    get_current_session,
    require_unlocked_session,
)
from services.aether_core.security.rate_limit import rate_limiter
from services.aether_core.vision.face_engine import (
    analyze_face_frame,
    average_embeddings,
    compare_face_embeddings,
    decode_base64_image,
)
from services.aether_core.vision.sentinel import sentinel_manager

router = APIRouter(prefix="/api/v1/sentinel", tags=["sentinel"])
pwd_svc = PasswordService()


class FaceEnrollRequest(BaseModel):
    frames_b64: List[str] = Field(min_length=1, max_length=5)
    label: str = "Primary Operator Face"


class FaceVerifyRequest(BaseModel):
    frame_b64: str


class SentinelConfigRequest(BaseModel):
    monitoring_enabled: Optional[bool] = None
    grace_seconds: Optional[float] = Field(default=None, ge=3, le=60)
    face_threshold: Optional[float] = Field(default=None, ge=0.45, le=0.95)
    auto_lock_on_absence: Optional[bool] = None
    auto_lock_on_unknown_face: Optional[bool] = None
    workstation_lock_on_sentinel: Optional[bool] = None


class SentinelFrameRequest(BaseModel):
    frame_b64: Optional[str] = None
    camera_connected: bool = True


class UnlockRequest(BaseModel):
    password: Optional[str] = None
    frame_b64: Optional[str] = None


def _cipher(settings: Settings) -> FieldCipher:
    return FieldCipher(settings.master_key_b64)


async def _get_policy(db: AsyncSession, settings: Settings) -> Dict[str, Any]:
    row = await db.get(ApplicationSetting, "sentinel_policy")
    base = {
        "grace_seconds": settings.sentinel_grace_seconds,
        "face_threshold": settings.face_threshold,
        "camera_monitoring_consent": False,
        "auto_lock_on_absence": True,
        "auto_lock_on_unknown_face": True,
        "workstation_lock_on_sentinel": False,
    }
    if row and isinstance(row.value_json, dict):
        base.update(row.value_json)
    return base


async def _load_user_face_embedding(
    db: AsyncSession,
    user_id: str,
    cipher: FieldCipher,
) -> Optional[tuple[FaceTemplate, List[float]]]:
    res = await db.execute(
        select(FaceTemplate).where(FaceTemplate.user_id == user_id, FaceTemplate.is_active.is_(True))
    )
    tpl = res.scalar_one_or_none()
    if tpl is None:
        return None
    vec = cipher.decrypt_json(tpl.encrypted_embedding, aad=f"face:{user_id}")
    return tpl, vec


@router.get("/status")
async def sentinel_status(
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    policy = await _get_policy(db, settings)
    tpl_res = await db.execute(
        select(FaceTemplate).where(FaceTemplate.user_id == ctx.user.id, FaceTemplate.is_active.is_(True))
    )
    tpl = tpl_res.scalar_one_or_none()
    st = sentinel_manager.get(ctx.session.id, float(policy["grace_seconds"]))
    last_ev = (
        await db.execute(
            select(SecurityEvent)
            .where(SecurityEvent.user_id == ctx.user.id)
            .order_by(SecurityEvent.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    return {
        "session_locked": ctx.session.is_locked,
        "lock_reason": ctx.session.lock_reason,
        "sentinel": st.to_dict(),
        "policy": policy,
        "face_enrolled": tpl is not None,
        "face_template_meta": {
            "id": tpl.id,
            "label": tpl.label,
            "quality_score": tpl.quality_score,
            "sample_count": tpl.sample_count,
            "updated_at": tpl.updated_at.isoformat() if tpl.updated_at else None,
            "security_note": "Face recognition is a secondary presence signal, not equivalent to hardware WebAuthn biometrics. Raw images are discarded.",
        }
        if tpl
        else None,
        "last_security_event": {
            "event_type": last_ev.event_type,
            "severity": last_ev.severity,
            "summary": last_ev.summary,
            "created_at": last_ev.created_at.isoformat(),
        }
        if last_ev
        else None,
    }


@router.put("/config")
async def update_sentinel_config(
    body: SentinelConfigRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    row = await db.get(ApplicationSetting, "sentinel_policy")
    policy = await _get_policy(db, settings)
    if body.grace_seconds is not None:
        policy["grace_seconds"] = int(body.grace_seconds)
    if body.face_threshold is not None:
        policy["face_threshold"] = round(float(body.face_threshold), 3)
    if body.monitoring_enabled is not None:
        policy["camera_monitoring_consent"] = body.monitoring_enabled
    if body.auto_lock_on_absence is not None:
        policy["auto_lock_on_absence"] = body.auto_lock_on_absence
    if body.auto_lock_on_unknown_face is not None:
        policy["auto_lock_on_unknown_face"] = body.auto_lock_on_unknown_face
    if body.workstation_lock_on_sentinel is not None:
        policy["workstation_lock_on_sentinel"] = body.workstation_lock_on_sentinel

    if row is None:
        db.add(ApplicationSetting(key="sentinel_policy", value_json=policy))
    else:
        row.value_json = policy

    st = sentinel_manager.configure(
        ctx.session.id,
        monitoring_enabled=body.monitoring_enabled,
        grace_seconds=body.grace_seconds,
    )
    await record_security_event(
        db,
        event_type="SENTINEL_POLICY_UPDATED",
        summary=f"Sentinel config updated (grace={policy['grace_seconds']}s, monitoring={st.monitoring_enabled})",
        user_id=ctx.user.id,
        session_id=ctx.session.id,
    )
    await db.commit()
    return {"policy": policy, "sentinel": st.to_dict()}


@router.post("/face/enroll")
async def enroll_face(
    body: FaceEnrollRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    embeddings: List[List[float]] = []
    qualities: List[float] = []
    all_issues: List[str] = []
    last_analysis = None

    for b64 in body.frames_b64:
        try:
            img = decode_base64_image(b64)
        except Exception as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        res = analyze_face_frame(img)
        last_analysis = res
        if not res.face_detected or res.embedding is None:
            all_issues.extend(res.issues)
            continue
        if res.face_count > 1:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Multiple faces detected during enrollment.")
        embeddings.append(res.embedding)
        qualities.append(res.quality_score)

    if not embeddings:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No usable face detected. " + ("; ".join(dict.fromkeys(all_issues)) or "Center face in camera frame."),
        )

    avg_q = round(sum(qualities) / len(qualities), 3)
    combined = average_embeddings(embeddings)
    cipher = _cipher(settings)
    encrypted = cipher.encrypt_json(combined, aad=f"face:{ctx.user.id}")

    existing = (
        await db.execute(select(FaceTemplate).where(FaceTemplate.user_id == ctx.user.id, FaceTemplate.is_active.is_(True)))
    ).scalars().all()
    for old in existing:
        old.is_active = False

    tpl = FaceTemplate(
        user_id=ctx.user.id,
        label=body.label,
        encrypted_embedding=encrypted,
        quality_score=avg_q,
        sample_count=len(embeddings),
        is_active=True,
    )
    db.add(tpl)
    await record_security_event(
        db,
        event_type="FACE_ENROLLED",
        summary=f"Face template enrolled ({len(embeddings)} samples, quality={avg_q}); raw images discarded.",
        user_id=ctx.user.id,
        session_id=ctx.session.id,
    )
    await db.commit()
    return {
        "enrolled": True,
        "template_id": tpl.id,
        "sample_count": len(embeddings),
        "quality_score": avg_q,
        "sharpness": last_analysis.sharpness if last_analysis else 0.0,
        "brightness": last_analysis.brightness if last_analysis else 0.0,
        "eyes_detected": last_analysis.eyes_detected if last_analysis else 0,
        "issues": all_issues,
    }


@router.post("/face/verify")
async def verify_face(
    body: FaceVerifyRequest,
    request: Request,
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    ip = request.client.host if request.client else "127.0.0.1"
    allowed, retry = rate_limiter.check(f"face:{ctx.user.id}:{ip}", limit=30, window_seconds=60)
    if not allowed:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=f"Rate limited ({retry}s).")

    cipher = _cipher(settings)
    loaded = await _load_user_face_embedding(db, ctx.user.id, cipher)
    if loaded is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No enrolled face template found.")

    _, ref_emb = loaded
    try:
        img = decode_base64_image(body.frame_b64)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    analysis = analyze_face_frame(img)
    policy = await _get_policy(db, settings)
    threshold = float(policy["face_threshold"])

    if not analysis.face_detected or analysis.embedding is None:
        await record_security_event(
            db,
            event_type="FACE_VERIFY_NO_FACE",
            severity="warning",
            summary="Face verification attempted with no face visible",
            user_id=ctx.user.id,
            session_id=ctx.session.id,
        )
        await db.commit()
        return {"verified": False, "face_detected": False, "similarity": 0.0, "threshold": threshold, "issues": analysis.issues}

    sim = compare_face_embeddings(ref_emb, analysis.embedding)
    matched = sim >= threshold and analysis.face_count == 1
    await record_security_event(
        db,
        event_type="FACE_VERIFY_OK" if matched else "FACE_VERIFY_MISMATCH",
        severity="info" if matched else "warning",
        summary=f"Face verification {'passed' if matched else 'failed'} (similarity={sim}, threshold={threshold})",
        user_id=ctx.user.id,
        session_id=ctx.session.id,
    )
    if matched:
        ctx.session.face_verified = True
    await db.commit()
    return {
        "verified": matched,
        "face_detected": True,
        "similarity": sim,
        "threshold": threshold,
        "quality_score": analysis.quality_score,
        "eyes_detected": analysis.eyes_detected,
        "issues": analysis.issues,
    }


@router.delete("/face/template")
async def delete_face_template(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (await db.execute(select(FaceTemplate).where(FaceTemplate.user_id == ctx.user.id))).scalars().all()
    for r in rows:
        await db.delete(r)
    await record_security_event(
        db,
        event_type="FACE_TEMPLATE_DELETED",
        summary="Enrolled face templates purged by operator",
        user_id=ctx.user.id,
        session_id=ctx.session.id,
    )
    await db.commit()
    return {"deleted": len(rows)}


@router.post("/frame")
async def evaluate_sentinel_frame(
    body: SentinelFrameRequest,
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Process a continuous Sentinel camera check frame and advance the 8-second auto-lock state machine."""
    policy = await _get_policy(db, settings)
    st = sentinel_manager.get(ctx.session.id, float(policy["grace_seconds"]))
    if not st.monitoring_enabled:
        return {"sentinel": st.to_dict(), "session_locked": ctx.session.is_locked, "monitoring_enabled": False}

    if not body.camera_connected or not body.frame_b64:
        res = sentinel_manager.evaluate_presence(
            ctx.session.id,
            face_detected=False,
            matched=False,
            similarity=None,
            sensor_ok=body.camera_connected,
            auto_lock_on_absence=bool(policy["auto_lock_on_absence"]),
            auto_lock_on_unknown=bool(policy["auto_lock_on_unknown_face"]),
        )
    else:
        cipher = _cipher(settings)
        loaded = await _load_user_face_embedding(db, ctx.user.id, cipher)
        img = decode_base64_image(body.frame_b64)
        analysis = analyze_face_frame(img)
        if not analysis.face_detected or analysis.embedding is None:
            res = sentinel_manager.evaluate_presence(
                ctx.session.id,
                face_detected=False,
                matched=False,
                similarity=None,
                sensor_ok=True,
                auto_lock_on_absence=bool(policy["auto_lock_on_absence"]),
                auto_lock_on_unknown=bool(policy["auto_lock_on_unknown_face"]),
            )
        elif loaded is None:
            # Presence detected without enrolled template: presence only
            res = sentinel_manager.evaluate_presence(
                ctx.session.id,
                face_detected=True,
                matched=True,
                similarity=1.0,
                sensor_ok=True,
            )
        else:
            sim = compare_face_embeddings(loaded[1], analysis.embedding)
            matched = sim >= float(policy["face_threshold"]) and analysis.face_count == 1
            res = sentinel_manager.evaluate_presence(
                ctx.session.id,
                face_detected=True,
                matched=matched,
                similarity=sim,
                sensor_ok=True,
                auto_lock_on_absence=bool(policy["auto_lock_on_absence"]),
                auto_lock_on_unknown=bool(policy["auto_lock_on_unknown_face"]),
            )

    ev = res.get("event")
    if isinstance(ev, tuple) and len(ev) == 3:
        ev_type, ev_sev, ev_msg = str(ev[0]), str(ev[1]), str(ev[2])
        await record_security_event(
            db,
            event_type=ev_type,
            severity=ev_sev,
            summary=ev_msg,
            user_id=ctx.user.id,
            session_id=ctx.session.id,
            notify=(ev_sev == "critical"),
        )

    if res.get("should_lock"):
        ctx.session.is_locked = True
        ctx.session.lock_reason = str(res["state"]["last_reason"])  # type: ignore[index]
        ctx.session.locked_at = datetime.now(timezone.utc)
        ctx.session.sentinel_state = "LOCKED"

    await db.commit()
    return {"sentinel": res["state"], "session_locked": ctx.session.is_locked}


@router.post("/lock")
async def manual_lock(
    reason: str = "Manual operator lock",
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    ctx.session.is_locked = True
    ctx.session.lock_reason = reason
    ctx.session.locked_at = datetime.now(timezone.utc)
    ctx.session.sentinel_state = "LOCKED"
    st = sentinel_manager.mark_locked(ctx.session.id, reason, alert=False)
    await record_security_event(
        db,
        event_type="MANUAL_LOCK",
        summary=reason,
        user_id=ctx.user.id,
        session_id=ctx.session.id,
    )
    await db.commit()
    return {"locked": True, "sentinel": st.to_dict()}


@router.post("/emergency-lockdown")
async def emergency_lockdown(
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    """Lock all active sessions for the primary operator and trigger a critical security alert."""
    sessions = (
        await db.execute(select(Session).where(Session.user_id == ctx.user.id, Session.revoked_at.is_(None)))
    ).scalars().all()
    now = datetime.now(timezone.utc)
    for s in sessions:
        s.is_locked = True
        s.lock_reason = "Emergency lockdown activated"
        s.locked_at = now
        s.sentinel_state = "SECURITY_ALERT"
        sentinel_manager.mark_locked(s.id, "Emergency lockdown activated", alert=True)
    await record_security_event(
        db,
        event_type="EMERGENCY_LOCKDOWN",
        severity="critical",
        summary=f"Emergency lockdown locked {len(sessions)} active sessions",
        user_id=ctx.user.id,
        session_id=ctx.session.id,
        notify=True,
    )
    await db.commit()
    return {"lockdown": True, "sessions_locked": len(sessions)}


@router.post("/unlock")
async def unlock_session(
    body: UnlockRequest,
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Reauthenticate a locked session using Argon2id password (or enrolled face when verified)."""
    verified = False
    method = ""
    if body.password:
        cred = (
            await db.execute(
                select(AuthenticationCredential).where(
                    AuthenticationCredential.user_id == ctx.user.id,
                    AuthenticationCredential.cred_type == "password",
                )
            )
        ).scalar_one_or_none()
        if cred and cred.secret_hash and pwd_svc.verify_password(cred.secret_hash, body.password):
            verified = True
            method = "password"
    elif body.frame_b64:
        cipher = _cipher(settings)
        loaded = await _load_user_face_embedding(db, ctx.user.id, cipher)
        if loaded:
            img = decode_base64_image(body.frame_b64)
            analysis = analyze_face_frame(img)
            policy = await _get_policy(db, settings)
            if analysis.face_detected and analysis.embedding is not None:
                sim = compare_face_embeddings(loaded[1], analysis.embedding)
                if sim >= float(policy["face_threshold"]) and analysis.face_count == 1:
                    verified = True
                    method = f"face_verify(sim={sim})"

    if not verified:
        await record_security_event(
            db,
            event_type="UNLOCK_FAILED",
            severity="warning",
            summary="Failed attempt to unlock AETHER Sentinel session",
            user_id=ctx.user.id,
            session_id=ctx.session.id,
            notify=True,
        )
        await db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Reauthentication failed.")

    ctx.session.is_locked = False
    ctx.session.lock_reason = None
    ctx.session.sentinel_state = "SECURE"
    st = sentinel_manager.mark_unlocked(ctx.session.id)
    await record_security_event(
        db,
        event_type="SESSION_UNLOCKED",
        summary=f"Session unlocked via {method}",
        user_id=ctx.user.id,
        session_id=ctx.session.id,
    )
    await db.commit()
    return {"unlocked": True, "method": method, "sentinel": st.to_dict()}


@router.get("/events")
async def list_security_events(
    limit: int = 50,
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (
        await db.execute(
            select(SecurityEvent)
            .where(SecurityEvent.user_id == ctx.user.id)
            .order_by(SecurityEvent.created_at.desc())
            .limit(min(200, max(1, limit)))
        )
    ).scalars().all()
    return {
        "events": [
            {
                "id": r.id,
                "event_type": r.event_type,
                "severity": r.severity,
                "summary": r.summary,
                "ip_address": r.ip_address,
                "details": r.details,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.get("/sessions")
async def list_sessions(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    rows = (
        await db.execute(
            select(Session)
            .where(Session.user_id == ctx.user.id, Session.revoked_at.is_(None))
            .order_by(Session.created_at.desc())
        )
    ).scalars().all()
    return {
        "sessions": [
            {
                "id": s.id,
                "is_current": s.id == ctx.session.id,
                "device_label": s.device_label,
                "ip_address": s.ip_address,
                "auth_method": s.auth_method,
                "is_locked": s.is_locked,
                "sentinel_state": s.sentinel_state,
                "last_activity_at": s.last_activity_at.isoformat(),
                "created_at": s.created_at.isoformat(),
            }
            for s in rows
        ]
    }


@router.delete("/sessions/{session_id}")
async def revoke_session(
    session_id: str,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    target = await db.get(Session, session_id)
    if target is None or target.user_id != ctx.user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    target.revoked_at = datetime.now(timezone.utc)
    await record_security_event(
        db,
        event_type="SESSION_REVOKED",
        severity="warning",
        summary=f"Revoked session {session_id[:8]} ({target.device_label})",
        user_id=ctx.user.id,
        session_id=ctx.session.id,
    )
    await db.commit()
    return {"revoked": True, "session_id": session_id}
