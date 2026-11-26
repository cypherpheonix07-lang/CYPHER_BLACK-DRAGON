"""Authenticated WebSocket hub streaming real hardware telemetry, Sentinel updates, and events."""

from __future__ import annotations

import asyncio
import json
from typing import Any, Dict, Set

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from services.aether_core.companion.telemetry import telemetry_collector
from services.aether_core.config import get_settings
from services.aether_core.crypto import TokenService
from services.aether_core.db.base import get_session_factory
from services.aether_core.security.dependencies import resolve_auth_context
from services.aether_core.vision.sentinel import sentinel_manager

router = APIRouter(tags=["websocket"])


class ConnectionHub:
    def __init__(self) -> None:
        self._connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, user_id: str, ws: WebSocket) -> None:
        await ws.accept()
        self._connections.setdefault(user_id, set()).add(ws)

    def disconnect(self, user_id: str, ws: WebSocket) -> None:
        bucket = self._connections.get(user_id)
        if bucket and ws in bucket:
            bucket.remove(ws)

    async def broadcast_user(self, user_id: str, event_type: str, payload: Dict[str, Any]) -> None:
        bucket = list(self._connections.get(user_id, ()))
        msg = json.dumps({"type": event_type, "payload": payload})
        for ws in bucket:
            try:
                await ws.send_text(msg)
            except Exception:
                self.disconnect(user_id, ws)


ws_hub = ConnectionHub()


@router.websocket("/ws/stream")
async def websocket_stream(ws: WebSocket) -> None:
    token = ws.query_params.get("token") or ws.cookies.get("aether_session")
    if not token:
        await ws.close(code=4401, reason="Authentication required")
        return

    settings = get_settings()
    token_svc = TokenService(settings.jwt_secret, settings.companion_secret)
    factory = get_session_factory()
    async with factory() as db:
        try:
            ctx = await resolve_auth_context(token, db, token_svc)
            user_id = ctx.user.id
            session_id = ctx.session.id
        except Exception:
            await ws.close(code=4401, reason="Invalid session")
            return

    await ws_hub.connect(user_id, ws)
    try:
        while True:
            async with factory() as db:
                from services.aether_core.db.models import Session

                sess = await db.get(Session, session_id)
                is_locked = bool(sess.is_locked) if sess else True
                sentinel_dict = sentinel_manager.get(session_id, settings.sentinel_grace_seconds).to_dict()

            payload = {
                "telemetry": telemetry_collector.collect(),
                "sentinel": sentinel_dict,
                "session_locked": is_locked,
            }
            await ws.send_text(json.dumps({"type": "telemetry_tick", "payload": payload}))
            try:
                raw_in = await asyncio.wait_for(ws.receive_text(), timeout=1.5)
                if raw_in == "ping":
                    await ws.send_text(json.dumps({"type": "pong"}))
            except asyncio.TimeoutError:
                pass
    except WebSocketDisconnect:
        pass
    finally:
        ws_hub.disconnect(user_id, ws)
