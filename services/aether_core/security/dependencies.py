"""FastAPI authentication, RBAC, and server-side Sentinel lock enforcement."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.config import Settings, get_settings
from services.aether_core.crypto import TokenService
from services.aether_core.db.base import get_db_session
from services.aether_core.db.models import Session, User


bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class AuthContext:
    user: User
    session: Session


def get_token_service(settings: Settings = Depends(get_settings)) -> TokenService:
    return TokenService(settings.jwt_secret, settings.companion_secret)


def _extract_token(
    request: Request,
    creds: Optional[HTTPAuthorizationCredentials],
) -> Optional[str]:
    if creds and creds.credentials:
        return creds.credentials
    cookie_token = request.cookies.get("aether_session")
    if cookie_token:
        return cookie_token
    return None


async def resolve_auth_context(
    token: str,
    db: AsyncSession,
    token_svc: TokenService,
) -> AuthContext:
    try:
        payload = token_svc.decode_access_token(token)
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired session token: {exc}",
        ) from exc

    user_id = payload.get("sub")
    session_id = payload.get("sid")
    if not user_id or not session_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed token")

    sess = await db.get(Session, session_id)
    if sess is None or sess.user_id != user_id or sess.revoked_at is not None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session revoked or unknown")

    now = datetime.now(timezone.utc)
    expires_at = sess.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired")

    user_res = await db.execute(select(User).where(User.id == user_id, User.is_active.is_(True)))
    user = user_res.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User disabled or missing")

    sess.last_activity_at = now
    await db.commit()
    return AuthContext(user=user, session=sess)


async def get_current_session(
    request: Request,
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db_session),
    token_svc: TokenService = Depends(get_token_service),
) -> AuthContext:
    """Authenticate user session (allowed even when locked so user can unlock or inspect lock state)."""
    token = _extract_token(request, creds)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    return await resolve_auth_context(token, db, token_svc)


async def require_unlocked_session(
    ctx: AuthContext = Depends(get_current_session),
) -> AuthContext:
    """Enforce AETHER Sentinel lock strictly on the backend (returns 423 Locked)."""
    if ctx.session.is_locked:
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail={
                "error": "AETHER_SESSION_LOCKED",
                "message": "Session is locked by AETHER Sentinel. Reauthenticate to continue.",
                "lock_reason": ctx.session.lock_reason or "Security lock active",
                "sentinel_state": ctx.session.sentinel_state,
            },
        )
    return ctx


def require_admin(ctx: AuthContext = Depends(require_unlocked_session)) -> AuthContext:
    if ctx.user.role != "primary_admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Primary operator privileges required",
        )
    return ctx
