"""Authentication, Argon2id credentials, recovery, WebAuthn passkeys, and companion pairing."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import AfterValidator, BaseModel, Field
from typing_extensions import Annotated
import re
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.config import Settings, get_settings
from services.aether_core.crypto import PasswordService, TokenService
from services.aether_core.db.base import get_db_session
from services.aether_core.db.models import (
    AuthenticationCredential,
    Session,
    TrustedDevice,
    User,
    UserProfile,
    VoicePreference,
)
from services.aether_core.security.audit import record_audit_log, record_security_event
from services.aether_core.security.dependencies import (
    AuthContext,
    get_current_session,
    get_token_service,
    require_unlocked_session,
)
from services.aether_core.security.rate_limit import rate_limiter
from services.aether_core.security.webauthn_service import (
    begin_passkey_authentication,
    begin_passkey_registration,
    finish_passkey_authentication,
    finish_passkey_registration,
)
from services.aether_core.vision.sentinel import sentinel_manager

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])
pwd_svc = PasswordService()


def _validate_email(v: str) -> str:
    cleaned = v.strip().lower()
    if not re.match(r"^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$", cleaned):
        raise ValueError("Invalid email address format.")
    return cleaned


LocalEmail = Annotated[str, AfterValidator(_validate_email)]


class RegisterRequest(BaseModel):
    email: LocalEmail
    username: str = Field(min_length=3, max_length=60)
    password: str = Field(min_length=10, max_length=128)
    display_name: str = Field(default="Commander", max_length=120)
    callsign: str = Field(default="OPERATOR-01", max_length=40)


class LoginRequest(BaseModel):
    email: LocalEmail
    password: str
    device_label: str = "AETHER Tactical HUD"


class RecoveryRequest(BaseModel):
    email: LocalEmail
    recovery_code: str
    new_password: str = Field(min_length=10, max_length=128)


class PasskeyRegisterFinishRequest(BaseModel):
    challenge_id: str
    credential: Dict[str, Any]
    label: str = "Windows Hello / Platform Passkey"


class PasskeyAuthBeginRequest(BaseModel):
    email: Optional[LocalEmail] = None


class PasskeyAuthFinishRequest(BaseModel):
    challenge_id: str
    credential: Dict[str, Any]
    device_label: str = "Passkey Session"


class CompanionPairRequest(BaseModel):
    device_name: str = "Windows Workstation Companion"


def _client_ip(req: Request) -> str:
    return req.client.host if req.client else "127.0.0.1"


async def _issue_session_response(
    db: AsyncSession,
    *,
    user: User,
    auth_method: str,
    device_label: str,
    ip_address: str,
    settings: Settings,
    token_svc: TokenService,
    response: Response,
    face_verified: bool = False,
) -> Dict[str, Any]:
    sess = Session(
        user_id=user.id,
        device_label=device_label,
        ip_address=ip_address,
        auth_method=auth_method,
        face_verified=face_verified,
        is_locked=False,
        sentinel_state="SECURE",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=12),
    )
    db.add(sess)
    await db.flush()
    sentinel_manager.get(sess.id, settings.sentinel_grace_seconds)

    token = token_svc.issue_access_token(user_id=user.id, session_id=sess.id, role=user.role, ttl_minutes=720)
    response.set_cookie(
        key="aether_session",
        value=token,
        httponly=True,
        samesite="lax",
        secure=(settings.aether_env == "production"),
        max_age=43200,
    )
    await record_security_event(
        db,
        event_type="LOGIN_SUCCESS",
        summary=f"Authenticated via {auth_method}",
        user_id=user.id,
        session_id=sess.id,
        ip_address=ip_address,
    )
    await db.commit()
    prof_res = await db.execute(select(UserProfile).where(UserProfile.user_id == user.id))
    prof = prof_res.scalar_one_or_none()
    return {
        "access_token": token,
        "token_type": "bearer",
        "session_id": sess.id,
        "user": {
            "id": user.id,
            "email": user.email,
            "username": user.username,
            "role": user.role,
            "display_name": prof.display_name if prof else user.username,
            "callsign": prof.callsign if prof else "OPERATOR-01",
        },
    }


@router.get("/bootstrap-status")
async def bootstrap_status(db: AsyncSession = Depends(get_db_session)) -> Dict[str, Any]:
    count = (await db.execute(select(func.count(User.id)))).scalar() or 0
    return {"has_primary_user": count > 0, "user_count": count}


@router.post("/register")
async def register(
    body: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    token_svc: TokenService = Depends(get_token_service),
) -> Dict[str, Any]:
    ip = _client_ip(request)
    allowed, retry = rate_limiter.check(f"register:{ip}", limit=10, window_seconds=300)
    if not allowed:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=f"Rate limited. Retry in {retry}s.")

    err = pwd_svc.validate_strength(body.password)
    if err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=err)

    email = body.email.lower().strip()
    existing_count = (await db.execute(select(func.count(User.id)))).scalar() or 0
    if (await db.execute(select(User).where(User.email == email))).scalar_one_or_none() is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered.")
    if (await db.execute(select(User).where(User.username == body.username.strip()))).scalar_one_or_none() is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username is already taken.")

    recovery_plain = f"AETHER-{secrets.token_hex(4).upper()}-{secrets.token_hex(4).upper()}"
    is_first = existing_count == 0
    user = User(
        email=email,
        username=body.username.strip(),
        role="primary_admin" if is_first else "authorized_user",
        is_primary=is_first,
        recovery_code_hash=pwd_svc.hash_password(recovery_plain),
    )
    db.add(user)
    await db.flush()

    db.add(UserProfile(user_id=user.id, display_name=body.display_name, callsign=body.callsign))
    db.add(VoicePreference(user_id=user.id))
    db.add(
        AuthenticationCredential(
            user_id=user.id,
            cred_type="password",
            secret_hash=pwd_svc.hash_password(body.password),
            label="Primary Argon2id Password",
        )
    )
    await record_audit_log(db, actor=email, action="user_registered", resource=f"user:{user.id}", user_id=user.id)
    payload = await _issue_session_response(
        db,
        user=user,
        auth_method="password",
        device_label="Initial Setup Session",
        ip_address=ip,
        settings=settings,
        token_svc=token_svc,
        response=response,
    )
    payload["recovery_code_once"] = recovery_plain
    return payload


@router.post("/login")
async def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    token_svc: TokenService = Depends(get_token_service),
) -> Dict[str, Any]:
    ip = _client_ip(request)
    email = body.email.lower().strip()
    allowed, retry = rate_limiter.check(f"login:{ip}:{email}", limit=8, window_seconds=120)
    if not allowed:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=f"Too many attempts. Retry in {retry}s.")

    user = (await db.execute(select(User).where(User.email == email, User.is_active.is_(True)))).scalar_one_or_none()
    cred = None
    if user:
        cred = (
            await db.execute(
                select(AuthenticationCredential).where(
                    AuthenticationCredential.user_id == user.id,
                    AuthenticationCredential.cred_type == "password",
                    AuthenticationCredential.is_enabled.is_(True),
                )
            )
        ).scalar_one_or_none()

    if not user or not cred or not cred.secret_hash or not pwd_svc.verify_password(cred.secret_hash, body.password):
        await record_security_event(
            db,
            event_type="LOGIN_FAILED",
            severity="warning",
            summary=f"Failed password login for {email}",
            user_id=user.id if user else None,
            ip_address=ip,
            notify=True,
        )
        await db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

    cred.last_used_at = datetime.now(timezone.utc)
    return await _issue_session_response(
        db,
        user=user,
        auth_method="password",
        device_label=body.device_label,
        ip_address=ip,
        settings=settings,
        token_svc=token_svc,
        response=response,
    )


@router.post("/recovery/reset")
async def recover_password(
    body: RecoveryRequest,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    ip = _client_ip(request)
    allowed, retry = rate_limiter.check(f"recover:{ip}", limit=5, window_seconds=300)
    if not allowed:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=f"Rate limited. Retry in {retry}s.")

    err = pwd_svc.validate_strength(body.new_password)
    if err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=err)

    user = (await db.execute(select(User).where(User.email == body.email.lower().strip()))).scalar_one_or_none()
    if not user or not user.recovery_code_hash or not pwd_svc.verify_password(user.recovery_code_hash, body.recovery_code.strip()):
        await record_security_event(
            db,
            event_type="RECOVERY_FAILED",
            severity="warning",
            summary=f"Failed account recovery for {body.email}",
            ip_address=ip,
        )
        await db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid recovery credentials.")

    cred = (
        await db.execute(
            select(AuthenticationCredential).where(
                AuthenticationCredential.user_id == user.id, AuthenticationCredential.cred_type == "password"
            )
        )
    ).scalar_one_or_none()
    if cred:
        cred.secret_hash = pwd_svc.hash_password(body.new_password)
    new_code = f"AETHER-{secrets.token_hex(4).upper()}-{secrets.token_hex(4).upper()}"
    user.recovery_code_hash = pwd_svc.hash_password(new_code)
    await record_security_event(
        db,
        event_type="PASSWORD_RECOVERED",
        severity="warning",
        summary="Password reset via recovery code",
        user_id=user.id,
        ip_address=ip,
    )
    await db.commit()
    return {"recovered": True, "new_recovery_code_once": new_code}


@router.post("/logout")
async def logout(
    response: Response,
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    ctx.session.revoked_at = datetime.now(timezone.utc)
    await record_security_event(
        db,
        event_type="LOGOUT",
        summary="Operator logged out and session revoked",
        user_id=ctx.user.id,
        session_id=ctx.session.id,
    )
    await db.commit()
    response.delete_cookie("aether_session")
    return {"logged_out": True}


@router.get("/me")
async def me(
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    prof = (await db.execute(select(UserProfile).where(UserProfile.user_id == ctx.user.id))).scalar_one_or_none()
    passkey_count = (
        await db.execute(
            select(func.count(AuthenticationCredential.id)).where(
                AuthenticationCredential.user_id == ctx.user.id,
                AuthenticationCredential.cred_type == "webauthn",
                AuthenticationCredential.is_enabled.is_(True),
            )
        )
    ).scalar() or 0
    return {
        "user": {
            "id": ctx.user.id,
            "email": ctx.user.email,
            "username": ctx.user.username,
            "role": ctx.user.role,
            "display_name": prof.display_name if prof else ctx.user.username,
            "callsign": prof.callsign if prof else "OPERATOR-01",
            "hud_theme": prof.hud_theme if prof else "cyan_mark",
            "perspective_3d": prof.perspective_3d if prof else True,
            "reduced_motion": prof.reduced_motion if prof else False,
            "performance_mode": prof.performance_mode if prof else False,
        },
        "session": {
            "id": ctx.session.id,
            "is_locked": ctx.session.is_locked,
            "lock_reason": ctx.session.lock_reason,
            "auth_method": ctx.session.auth_method,
            "face_verified": ctx.session.face_verified,
            "sentinel": sentinel_manager.get(ctx.session.id, settings.sentinel_grace_seconds).to_dict(),
        },
        "passkey_count": passkey_count,
    }


@router.post("/webauthn/register/options")
async def webauthn_register_options(
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return await begin_passkey_registration(db, user=ctx.user, settings=settings)


@router.post("/webauthn/register/verify")
async def webauthn_register_verify(
    body: PasskeyRegisterFinishRequest,
    request: Request,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    try:
        cred = await finish_passkey_registration(
            db,
            user=ctx.user,
            challenge_id=body.challenge_id,
            credential_payload=body.credential,
            label=body.label,
            settings=settings,
            origin_override=request.headers.get("origin"),
        )
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    await record_security_event(
        db,
        event_type="PASSKEY_ENROLLED",
        summary=f"Enrolled WebAuthn passkey: {cred.label}",
        user_id=ctx.user.id,
        session_id=ctx.session.id,
    )
    await db.commit()
    return {"enrolled": True, "credential_id": cred.id, "label": cred.label}


@router.post("/webauthn/login/options")
async def webauthn_login_options(
    body: PasskeyAuthBeginRequest,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return await begin_passkey_authentication(db, email=body.email, settings=settings)


@router.post("/webauthn/login/verify")
async def webauthn_login_verify(
    body: PasskeyAuthFinishRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    token_svc: TokenService = Depends(get_token_service),
) -> Dict[str, Any]:
    try:
        user = await finish_passkey_authentication(
            db,
            challenge_id=body.challenge_id,
            credential_payload=body.credential,
            settings=settings,
            origin_override=request.headers.get("origin"),
        )
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    return await _issue_session_response(
        db,
        user=user,
        auth_method="webauthn",
        device_label=body.device_label,
        ip_address=_client_ip(request),
        settings=settings,
        token_svc=token_svc,
        response=response,
    )


@router.post("/companion/pair")
async def pair_companion(
    body: CompanionPairRequest,
    request: Request,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    token_svc: TokenService = Depends(get_token_service),
) -> Dict[str, Any]:
    dev = TrustedDevice(
        user_id=ctx.user.id,
        device_name=body.device_name,
        device_kind="windows_companion",
        fingerprint_hash=token_svc.hash_token(f"{ctx.user.id}:{body.device_name}"),
        last_ip=_client_ip(request),
    )
    db.add(dev)
    await db.flush()
    pair_token = token_svc.sign_companion_token(ctx.user.id, dev.id, ttl_seconds=7200)
    dev.pairing_token_hash = token_svc.hash_token(pair_token)
    await record_audit_log(db, actor=ctx.user.email, action="companion_paired", resource=f"device:{dev.id}", user_id=ctx.user.id)
    await db.commit()
    return {"device_id": dev.id, "pair_token": pair_token, "expires_in_seconds": 7200}
