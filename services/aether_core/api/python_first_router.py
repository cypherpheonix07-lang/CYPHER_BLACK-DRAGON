"""Python-first system resources, CameraManager, Voice pipeline, and Section 15 endpoint aliases."""

from __future__ import annotations

import asyncio
import json
import re
from typing import Any, AsyncGenerator, Dict, List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.companion.telemetry import telemetry_collector

from services.aether_core.api.ecosystem_router import calendar_events, gmail_messages
from services.aether_core.api.intelligence_router import ChatRequest, ai_chat
from services.aether_core.api.sentinel_router import (
    UnlockRequest,
    list_security_events,
    manual_lock,
    sentinel_status,
    unlock_session,
)
from services.aether_core.config import Settings, get_settings
from services.aether_core.db.base import get_db_session
from services.aether_core.security.dependencies import AuthContext, get_current_session, require_unlocked_session
from services.aether_core.system.resource_manager import resource_manager
from services.aether_core.vision.camera_manager import CameraConfig, camera_manager
from services.aether_core.vision.onnx_inference import OnnxVisionSession
from services.aether_core.voice.pipeline import (
    IntentRecognitionEngine,
    SpeechToTextEngine,
    TextToSpeechEngine,
)

router = APIRouter(prefix="/api/v1", tags=["python-first"])
_intent_engine = IntentRecognitionEngine()
_stt_engine = SpeechToTextEngine()
_tts_engine = TextToSpeechEngine()


class CameraAcquireRequest(BaseModel):
    consumer: str = "sentinel"
    device_index: int = 0
    width: int = 640
    height: int = 480
    target_fps: int = 10


class CameraReleaseRequest(BaseModel):
    consumer: str = "sentinel"


class StructuredIntentRequest(BaseModel):
    transcript: str


class TtsRequest(BaseModel):
    text: str
    rate_factor: float = 1.0


@router.get("/system/resources")
async def get_system_resources(
    ctx: AuthContext = Depends(get_current_session),
) -> Dict[str, Any]:
    return resource_manager.evaluate().to_dict()


@router.get("/system/vision-runtime")
async def get_vision_runtime(
    ctx: AuthContext = Depends(get_current_session),
) -> Dict[str, Any]:
    return {
        "onnx": OnnxVisionSession().status(),
        "camera": camera_manager.get_status(),
    }


@router.get("/vision/status")
async def vision_status(ctx: AuthContext = Depends(require_unlocked_session)) -> Dict[str, Any]:
    return {
        "camera": camera_manager.get_status(),
        "onnx": OnnxVisionSession().status(),
        "resource_recommendation": resource_manager.evaluate().to_dict(),
    }


@router.get("/vision/cameras")
async def discover_vision_cameras(ctx: AuthContext = Depends(require_unlocked_session)) -> Dict[str, Any]:
    return {"cameras": camera_manager.discover_cameras()}


@router.post("/vision/camera/acquire")
async def acquire_vision_camera(
    body: CameraAcquireRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
) -> Dict[str, Any]:
    cfg = CameraConfig(
        device_index=body.device_index,
        width=body.width,
        height=body.height,
        target_fps=body.target_fps,
    )
    return camera_manager.acquire(body.consumer, cfg)


@router.post("/vision/camera/release")
async def release_vision_camera(
    body: CameraReleaseRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
) -> Dict[str, Any]:
    return camera_manager.release(body.consumer)


@router.get("/voice/pipeline-status")
async def voice_pipeline_status(ctx: AuthContext = Depends(require_unlocked_session)) -> Dict[str, Any]:
    piper_model = _tts_engine.find_piper_voice()
    return {
        "stt": _stt_engine.capabilities(),
        "piper_voice_loaded": piper_model.name if piper_model else None,
        "resources": resource_manager.evaluate().to_dict(),
    }


@router.post("/voice/intent-structured")
async def voice_intent_structured(
    body: StructuredIntentRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
) -> Dict[str, Any]:
    return _intent_engine.parse(body.transcript).model_dump()


@router.post("/voice/tts-synthesize")
async def voice_tts_synthesize(
    body: TtsRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
) -> Dict[str, Any]:
    return await _tts_engine.synthesize(body.text, rate_factor=body.rate_factor)


# --- Clean Section 15 REST Path Aliases (delegating directly to primary handlers) ---

@router.post("/assistant/chat")
async def assistant_chat_alias(
    body: ChatRequest,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return await ai_chat(body=body, ctx=ctx, db=db, settings=settings)


@router.get("/security/status")
async def security_status_alias(
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return await sentinel_status(ctx=ctx, db=db, settings=settings)


@router.get("/security/events")
async def security_events_alias(
    limit: int = 50,
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return await list_security_events(limit=limit, ctx=ctx, db=db)


@router.post("/security/lock")
async def security_lock_alias(
    reason: str = "Manual operator lock",
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
) -> Dict[str, Any]:
    return await manual_lock(reason=reason, ctx=ctx, db=db)


@router.post("/security/unlock")
async def security_unlock_alias(
    body: UnlockRequest,
    ctx: AuthContext = Depends(get_current_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return await unlock_session(body=body, ctx=ctx, db=db, settings=settings)


@router.get("/gmail/messages")
async def gmail_messages_alias(
    query: str = "in:inbox",
    max_results: int = 10,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return await gmail_messages(query=query, max_results=max_results, ctx=ctx, db=db, settings=settings)


@router.get("/calendar/events")
async def calendar_events_alias(
    days: int = 7,
    ctx: AuthContext = Depends(require_unlocked_session),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return await calendar_events(days=days, ctx=ctx, db=db, settings=settings)


@router.get("/system/correlation")
async def correlation_echo(request: Request) -> Dict[str, Optional[str]]:
    return {"correlation_id": getattr(request.state, "correlation_id", None)}


@router.get("/telemetry/sse")
async def telemetry_sse_stream(request: Request) -> StreamingResponse:
    """Local-only Server-Sent Events stream for the J.A.R.V.I.S. HUD telemetry worker."""

    async def event_generator() -> AsyncGenerator[str, None]:
        while not await request.is_disconnected():
            snapshot = telemetry_collector.collect()
            yield f"data: {json.dumps(snapshot)}\n\n"
            await asyncio.sleep(1.5)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


_GITHUB_USER_RE = re.compile(r"^[A-Za-z0-9-]{1,39}$")


@router.get("/github/profile-repos")
async def github_profile_repos_proxy(
    user: str = Query(default="cypherpheonix07-lang", min_length=1, max_length=39),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Server-side GitHub repository proxy — never exposes GITHUB_TOKEN to the client."""
    clean_user = user.strip()
    if not _GITHUB_USER_RE.match(clean_user):
        raise HTTPException(status_code=400, detail="Invalid GitHub username format")

    headers: Dict[str, str] = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "aether-jarvis-hud",
    }
    if settings.github_token:
        headers["Authorization"] = f"Bearer {settings.github_token}"

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"https://api.github.com/users/{clean_user}/repos",
                params={"per_page": 12, "sort": "updated"},
                headers=headers,
            )
        if resp.status_code != 200:
            return {"owner": clean_user, "repos": [], "totalOpenIssues": 0}
        raw_repos: List[Dict[str, Any]] = resp.json()
    except Exception:
        return {"owner": clean_user, "repos": [], "totalOpenIssues": 0}

    repos: List[Dict[str, Any]] = []
    total_issues = 0
    for item in raw_repos:
        issues = int(item.get("open_issues_count") or 0)
        total_issues += issues
        repos.append(
            {
                "name": str(item.get("name") or ""),
                "language": str(item.get("language") or "Multi"),
                "openIssues": issues,
                "updatedAt": str(item.get("updated_at") or ""),
                "defaultBranch": str(item.get("default_branch") or "main"),
                "ciStatus": "SYNCED" if not item.get("archived") else "STANDBY",
                "htmlUrl": str(item.get("html_url") or ""),
            }
        )
    return {"owner": clean_user, "repos": repos, "totalOpenIssues": total_issues}
