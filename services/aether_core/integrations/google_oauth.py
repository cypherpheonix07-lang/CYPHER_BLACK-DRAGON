"""Real Google OAuth 2.0, Gmail API, and Google Calendar API integration service."""

from __future__ import annotations

import asyncio
import base64
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import Any, Dict, List

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.config import Settings
from services.aether_core.crypto import FieldCipher
from services.aether_core.db.models import Integration, OAuthCredential

GOOGLE_SCOPES = [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.compose",
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/userinfo.email",
    "openid",
]


def is_google_oauth_configured(settings: Settings) -> bool:
    return bool(settings.google_client_id.strip() and settings.google_client_secret.strip())


def build_google_client_config(settings: Settings) -> Dict[str, Any]:
    return {
        "web": {
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "redirect_uris": [settings.google_redirect_uri],
        }
    }


def start_google_oauth_flow(settings: Settings, state: str) -> Dict[str, Any]:
    if not is_google_oauth_configured(settings):
        return {
            "configured": False,
            "setup_required": True,
            "instructions": [
                "Create a Google Cloud OAuth 2.0 Web Client with redirect URI matching GOOGLE_REDIRECT_URI.",
                "Enable Gmail API and Google Calendar API in Google Cloud Console.",
                "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env and restart AETHER.",
            ],
            "redirect_uri": settings.google_redirect_uri,
            "required_scopes": GOOGLE_SCOPES,
        }

    from google_auth_oauthlib.flow import Flow

    flow = Flow.from_client_config(
        build_google_client_config(settings),
        scopes=GOOGLE_SCOPES,
        redirect_uri=settings.google_redirect_uri,
    )
    auth_url, _ = flow.authorization_url(
        access_type="offline",
        include_granted_scopes="true",
        prompt="consent",
        state=state,
    )
    return {"configured": True, "auth_url": auth_url, "state": state, "scopes": GOOGLE_SCOPES}


async def complete_google_oauth_callback(
    db: AsyncSession,
    *,
    user_id: str,
    code: str,
    settings: Settings,
    cipher: FieldCipher,
) -> Dict[str, Any]:
    if not is_google_oauth_configured(settings):
        raise ValueError("Google OAuth client credentials are not configured.")

    from google_auth_oauthlib.flow import Flow
    from googleapiclient.discovery import build

    def _exchange() -> Dict[str, Any]:
        flow = Flow.from_client_config(
            build_google_client_config(settings),
            scopes=GOOGLE_SCOPES,
            redirect_uri=settings.google_redirect_uri,
        )
        flow.fetch_token(code=code)
        creds = flow.credentials
        oauth2 = build("oauth2", "v2", credentials=creds, cache_discovery=False)
        userinfo = oauth2.userinfo().get().execute()
        return {
            "token": creds.token,
            "refresh_token": creds.refresh_token,
            "expiry": creds.expiry,
            "scopes": list(creds.scopes or GOOGLE_SCOPES),
            "email": userinfo.get("email"),
        }

    result = await asyncio.to_thread(_exchange)

    res = await db.execute(
        select(OAuthCredential).where(OAuthCredential.user_id == user_id, OAuthCredential.provider == "google")
    )
    cred_row = res.scalar_one_or_none()
    enc_access = cipher.encrypt_str(result["token"], aad=f"oauth:google:{user_id}")
    enc_refresh = cipher.encrypt_str(result["refresh_token"] or "", aad=f"oauth:google:{user_id}")
    now = datetime.now(timezone.utc)

    if cred_row is None:
        cred_row = OAuthCredential(
            user_id=user_id,
            provider="google",
            account_email=result["email"],
            encrypted_access_token=enc_access,
            encrypted_refresh_token=enc_refresh or None,
            scopes=result["scopes"],
            expires_at=result["expiry"],
            verified_at=now,
        )
        db.add(cred_row)
    else:
        cred_row.account_email = result["email"]
        cred_row.encrypted_access_token = enc_access
        if enc_refresh:
            cred_row.encrypted_refresh_token = enc_refresh
        cred_row.scopes = result["scopes"]
        cred_row.expires_at = result["expiry"]
        cred_row.verified_at = now

    for slug in ("gmail", "google_calendar"):
        i_res = await db.execute(select(Integration).where(Integration.slug == slug))
        integ = i_res.scalar_one_or_none()
        if integ:
            integ.status = "connected"
            integ.health_message = f"Verified OAuth connection for {result['email']}"
            integ.last_sync_at = now
    await db.commit()
    return {"connected": True, "email": result["email"], "scopes": result["scopes"]}


async def _load_google_credentials(
    db: AsyncSession,
    *,
    user_id: str,
    settings: Settings,
    cipher: FieldCipher,
):
    from google.auth.transport.requests import Request as GoogleAuthRequest
    from google.oauth2.credentials import Credentials

    res = await db.execute(
        select(OAuthCredential).where(OAuthCredential.user_id == user_id, OAuthCredential.provider == "google")
    )
    row = res.scalar_one_or_none()
    if row is None:
        return None

    access_token = cipher.decrypt_str(row.encrypted_access_token, aad=f"oauth:google:{user_id}")
    refresh_token = (
        cipher.decrypt_str(row.encrypted_refresh_token, aad=f"oauth:google:{user_id}")
        if row.encrypted_refresh_token
        else None
    )
    creds = Credentials(
        token=access_token,
        refresh_token=refresh_token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
        scopes=row.scopes or GOOGLE_SCOPES,
    )
    if creds.expired and creds.refresh_token:
        await asyncio.to_thread(creds.refresh, GoogleAuthRequest())
        row.encrypted_access_token = cipher.encrypt_str(creds.token, aad=f"oauth:google:{user_id}")
        row.expires_at = creds.expiry
        await db.commit()
    return creds


async def list_gmail_messages(
    db: AsyncSession,
    *,
    user_id: str,
    settings: Settings,
    cipher: FieldCipher,
    query: str = "in:inbox",
    max_results: int = 10,
) -> Dict[str, Any]:
    creds = await _load_google_credentials(db, user_id=user_id, settings=settings, cipher=cipher)
    if creds is None:
        return {
            "connected": False,
            "configured": is_google_oauth_configured(settings),
            "messages": [],
            "status_message": "Gmail not connected. Complete Google OAuth authorization first.",
        }

    from googleapiclient.discovery import build

    def _fetch() -> List[Dict[str, Any]]:
        svc = build("gmail", "v1", credentials=creds, cache_discovery=False)
        listed = svc.users().messages().list(userId="me", q=query, maxResults=max_results).execute()
        items = []
        for m in listed.get("messages", []):
            detail = svc.users().messages().get(userId="me", id=m["id"], format="metadata", metadataHeaders=["From", "Subject", "Date"]).execute()
            headers = {h["name"]: h["value"] for h in detail.get("payload", {}).get("headers", [])}
            items.append(
                {
                    "id": detail["id"],
                    "thread_id": detail.get("threadId"),
                    "snippet": detail.get("snippet", ""),
                    "from": headers.get("From", ""),
                    "subject": headers.get("Subject", "(No Subject)"),
                    "date": headers.get("Date", ""),
                    "labels": detail.get("labelIds", []),
                    "unread": "UNREAD" in detail.get("labelIds", []),
                }
            )
        return items

    messages = await asyncio.to_thread(_fetch)
    return {"connected": True, "configured": True, "messages": messages}


async def create_or_send_gmail(
    db: AsyncSession,
    *,
    user_id: str,
    settings: Settings,
    cipher: FieldCipher,
    to_addr: str,
    subject: str,
    body: str,
    send_immediately: bool = False,
) -> Dict[str, Any]:
    creds = await _load_google_credentials(db, user_id=user_id, settings=settings, cipher=cipher)
    if creds is None:
        raise ValueError("Gmail is not connected.")

    from googleapiclient.discovery import build

    msg = EmailMessage()
    msg["To"] = to_addr
    msg["Subject"] = subject
    msg.set_content(body)
    raw_b64 = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")

    def _exec() -> Dict[str, Any]:
        svc = build("gmail", "v1", credentials=creds, cache_discovery=False)
        if send_immediately:
            res = svc.users().messages().send(userId="me", body={"raw": raw_b64}).execute()
            return {"mode": "sent", "id": res.get("id")}
        res = svc.users().drafts().create(userId="me", body={"message": {"raw": raw_b64}}).execute()
        return {"mode": "draft", "id": res.get("id")}

    return await asyncio.to_thread(_exec)


async def list_calendar_events(
    db: AsyncSession,
    *,
    user_id: str,
    settings: Settings,
    cipher: FieldCipher,
    days_ahead: int = 7,
) -> Dict[str, Any]:
    creds = await _load_google_credentials(db, user_id=user_id, settings=settings, cipher=cipher)
    if creds is None:
        return {
            "connected": False,
            "configured": is_google_oauth_configured(settings),
            "events": [],
            "status_message": "Google Calendar not connected. Complete Google OAuth authorization first.",
        }

    from googleapiclient.discovery import build

    now = datetime.now(timezone.utc)
    time_min = now.isoformat()
    time_max = (now + timedelta(days=days_ahead)).isoformat()

    def _fetch() -> List[Dict[str, Any]]:
        svc = build("calendar", "v3", credentials=creds, cache_discovery=False)
        resp = (
            svc.events()
            .list(
                calendarId="primary",
                timeMin=time_min,
                timeMax=time_max,
                singleEvents=True,
                orderBy="startTime",
                maxResults=25,
            )
            .execute()
        )
        return [
            {
                "id": ev.get("id"),
                "summary": ev.get("summary", "Untitled Event"),
                "start": ev.get("start", {}).get("dateTime") or ev.get("start", {}).get("date"),
                "end": ev.get("end", {}).get("dateTime") or ev.get("end", {}).get("date"),
                "location": ev.get("location", ""),
                "status": ev.get("status", "confirmed"),
            }
            for ev in resp.get("items", [])
        ]

    events = await asyncio.to_thread(_fetch)
    return {"connected": True, "configured": True, "events": events}


async def create_calendar_event(
    db: AsyncSession,
    *,
    user_id: str,
    settings: Settings,
    cipher: FieldCipher,
    summary: str,
    start_iso: str,
    end_iso: str,
    description: str = "",
) -> Dict[str, Any]:
    creds = await _load_google_credentials(db, user_id=user_id, settings=settings, cipher=cipher)
    if creds is None:
        raise ValueError("Google Calendar is not connected.")

    from googleapiclient.discovery import build

    def _insert() -> Dict[str, Any]:
        svc = build("calendar", "v3", credentials=creds, cache_discovery=False)
        ev = (
            svc.events()
            .insert(
                calendarId="primary",
                body={
                    "summary": summary,
                    "description": description,
                    "start": {"dateTime": start_iso},
                    "end": {"dateTime": end_iso},
                },
            )
            .execute()
        )
        return {"id": ev.get("id"), "html_link": ev.get("htmlLink"), "status": ev.get("status")}

    return await asyncio.to_thread(_insert)


async def revoke_google_oauth(db: AsyncSession, *, user_id: str) -> bool:
    res = await db.execute(
        select(OAuthCredential).where(OAuthCredential.user_id == user_id, OAuthCredential.provider == "google")
    )
    row = res.scalar_one_or_none()
    if row is not None:
        await db.delete(row)
    for slug in ("gmail", "google_calendar"):
        i_res = await db.execute(select(Integration).where(Integration.slug == slug))
        integ = i_res.scalar_one_or_none()
        if integ:
            integ.status = "requires_credentials"
            integ.health_message = "Disconnected by operator"
    await db.commit()
    return True
