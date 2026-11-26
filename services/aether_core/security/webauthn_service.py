"""WebAuthn / FIDO2 passkey registration & authentication via python-webauthn."""

from __future__ import annotations

import base64
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from services.aether_core.config import Settings
from services.aether_core.db.models import AuthenticationCredential, User, WebAuthnChallenge


def _b64u_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64u_decode(val: str) -> bytes:
    pad = "=" * ((4 - len(val) % 4) % 4)
    return base64.urlsafe_b64decode(val + pad)


async def begin_passkey_registration(
    db: AsyncSession,
    *,
    user: User,
    settings: Settings,
) -> Dict[str, Any]:
    res = await db.execute(
        select(AuthenticationCredential).where(
            AuthenticationCredential.user_id == user.id,
            AuthenticationCredential.cred_type == "webauthn",
            AuthenticationCredential.is_enabled.is_(True),
        )
    )
    existing = res.scalars().all()
    exclude = [
        PublicKeyCredentialDescriptor(id=_b64u_decode(c.webauthn_credential_id))
        for c in existing
        if c.webauthn_credential_id
    ]
    challenge = secrets.token_bytes(32)
    options = generate_registration_options(
        rp_id=settings.webauthn_rp_id,
        rp_name=settings.webauthn_rp_name,
        user_id=user.id.encode("utf-8"),
        user_name=user.email,
        user_display_name=user.username,
        challenge=challenge,
        exclude_credentials=exclude,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.PREFERRED,
            user_verification=UserVerificationRequirement.PREFERRED,
        ),
    )
    ch_rec = WebAuthnChallenge(
        user_id=user.id,
        flow_type="register",
        challenge_b64=_b64u_encode(challenge),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=5),
    )
    db.add(ch_rec)
    await db.commit()
    return {"challenge_id": ch_rec.id, "options": json.loads(options_to_json(options))}


async def finish_passkey_registration(
    db: AsyncSession,
    *,
    user: User,
    challenge_id: str,
    credential_payload: Dict[str, Any],
    label: str,
    settings: Settings,
    origin_override: str | None = None,
) -> AuthenticationCredential:
    ch = await db.get(WebAuthnChallenge, challenge_id)
    if ch is None or ch.user_id != user.id or ch.flow_type != "register":
        raise ValueError("Invalid or unknown registration challenge.")
    exp = ch.expires_at if ch.expires_at.tzinfo else ch.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise ValueError("Registration challenge expired.")

    expected_origins = list(dict.fromkeys([origin_override] + settings.allowed_origins + [settings.webauthn_origin]))
    expected_origins = [o for o in expected_origins if o]

    verified = verify_registration_response(
        credential=credential_payload,
        expected_challenge=_b64u_decode(ch.challenge_b64),
        expected_rp_id=settings.webauthn_rp_id,
        expected_origin=expected_origins,
        require_user_verification=False,
    )
    await db.delete(ch)

    cred = AuthenticationCredential(
        user_id=user.id,
        cred_type="webauthn",
        webauthn_credential_id=_b64u_encode(verified.credential_id),
        webauthn_public_key=_b64u_encode(verified.credential_public_key),
        webauthn_sign_count=verified.sign_count,
        label=label or "Platform Passkey",
        transports=credential_payload.get("response", {}).get("transports") or ["internal"],
    )
    db.add(cred)
    await db.commit()
    return cred


async def begin_passkey_authentication(
    db: AsyncSession,
    *,
    email: str | None,
    settings: Settings,
) -> Dict[str, Any]:
    allow_creds: List[PublicKeyCredentialDescriptor] = []
    target_user_id: str | None = None
    if email:
        u_res = await db.execute(select(User).where(User.email == email.lower().strip()))
        user = u_res.scalar_one_or_none()
        if user:
            target_user_id = user.id
            c_res = await db.execute(
                select(AuthenticationCredential).where(
                    AuthenticationCredential.user_id == user.id,
                    AuthenticationCredential.cred_type == "webauthn",
                    AuthenticationCredential.is_enabled.is_(True),
                )
            )
            for c in c_res.scalars().all():
                if c.webauthn_credential_id:
                    allow_creds.append(PublicKeyCredentialDescriptor(id=_b64u_decode(c.webauthn_credential_id)))

    challenge = secrets.token_bytes(32)
    options = generate_authentication_options(
        rp_id=settings.webauthn_rp_id,
        challenge=challenge,
        allow_credentials=allow_creds or None,
        user_verification=UserVerificationRequirement.PREFERRED,
    )
    ch_rec = WebAuthnChallenge(
        user_id=target_user_id,
        flow_type="authenticate",
        challenge_b64=_b64u_encode(challenge),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=5),
    )
    db.add(ch_rec)
    await db.commit()
    return {"challenge_id": ch_rec.id, "options": json.loads(options_to_json(options))}


async def finish_passkey_authentication(
    db: AsyncSession,
    *,
    challenge_id: str,
    credential_payload: Dict[str, Any],
    settings: Settings,
    origin_override: str | None = None,
) -> User:
    ch = await db.get(WebAuthnChallenge, challenge_id)
    if ch is None or ch.flow_type != "authenticate":
        raise ValueError("Invalid authentication challenge.")
    exp = ch.expires_at if ch.expires_at.tzinfo else ch.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise ValueError("Authentication challenge expired.")

    cred_id = credential_payload.get("id") or credential_payload.get("rawId")
    if not cred_id:
        raise ValueError("Missing credential identifier.")

    c_res = await db.execute(
        select(AuthenticationCredential).where(
            AuthenticationCredential.cred_type == "webauthn",
            AuthenticationCredential.webauthn_credential_id == cred_id,
            AuthenticationCredential.is_enabled.is_(True),
        )
    )
    cred = c_res.scalar_one_or_none()
    if cred is None or not cred.webauthn_public_key:
        raise ValueError("Passkey credential not recognized.")

    expected_origins = list(dict.fromkeys([origin_override] + settings.allowed_origins + [settings.webauthn_origin]))
    expected_origins = [o for o in expected_origins if o]

    verified = verify_authentication_response(
        credential=credential_payload,
        expected_challenge=_b64u_decode(ch.challenge_b64),
        expected_rp_id=settings.webauthn_rp_id,
        expected_origin=expected_origins,
        credential_public_key=_b64u_decode(cred.webauthn_public_key),
        credential_current_sign_count=cred.webauthn_sign_count,
        require_user_verification=False,
    )
    cred.webauthn_sign_count = verified.new_sign_count
    cred.last_used_at = datetime.now(timezone.utc)
    await db.delete(ch)

    user = await db.get(User, cred.user_id)
    if user is None or not user.is_active:
        raise ValueError("Associated operator account is inactive.")
    await db.commit()
    return user
