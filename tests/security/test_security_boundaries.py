"""Security boundary tests: backend 423 lock, unauthorized rejection, SSRF, path traversal, encryption."""

from __future__ import annotations

import httpx
import pytest
from sqlalchemy import select

from services.aether_core.companion.server import create_companion_app
from services.aether_core.config import Settings
from services.aether_core.crypto import TokenService
from services.aether_core.db.base import get_session_factory
from services.aether_core.db.models import AIProvider


@pytest.mark.asyncio
async def test_backend_lock_and_auth_enforcement(client: httpx.AsyncClient) -> None:
    # Unauthenticated blocked
    assert (await client.get("/api/v1/telemetry/live")).status_code == 401
    assert (await client.get("/api/v1/devices")).status_code == 401

    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "sec@aether.local", "username": "secadmin", "password": "StrongPassword99!"},
    )
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Lock session via Sentinel
    lock_resp = await client.post("/api/v1/sentinel/lock", headers=headers)
    assert lock_resp.status_code == 200

    # All protected APIs MUST reject with 423 Locked independently of any frontend overlay
    for path in ("/api/v1/telemetry/live", "/api/v1/devices", "/api/v1/memory", "/api/v1/analytics"):
        r = await client.get(path, headers=headers)
        assert r.status_code == 423, f"Expected 423 on locked {path}, got {r.status_code}"

    # Wrong unlock password fails 401 and keeps lock active
    bad_unlock = await client.post("/api/v1/sentinel/unlock", headers=headers, json={"password": "WrongPassword99!"})
    assert bad_unlock.status_code == 401
    assert (await client.get("/api/v1/devices", headers=headers)).status_code == 423

    # Correct password unlocks backend session
    good_unlock = await client.post("/api/v1/sentinel/unlock", headers=headers, json={"password": "StrongPassword99!"})
    assert good_unlock.status_code == 200
    assert (await client.get("/api/v1/devices", headers=headers)).status_code == 200


@pytest.mark.asyncio
async def test_path_traversal_ssrf_and_encrypted_secrets(client: httpx.AsyncClient, test_settings: Settings) -> None:
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "guard@aether.local", "username": "guard", "password": "StrongPassword99!"},
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Companion path traversal blocked
    trav = await client.post(
        "/api/v1/companion/execute",
        headers=headers,
        json={"tool_id": "read_workspace_file", "params": {"relative_path": "../../Windows/win.ini"}},
    )
    assert trav.status_code == 403

    # Arbitrary shell tool blocked
    arb = await client.post(
        "/api/v1/companion/execute",
        headers=headers,
        json={"tool_id": "run_powershell", "params": {"cmd": "whoami"}, "confirmed": True},
    )
    assert arb.status_code == 400

    # SSRF localhost blocked
    ssrf = await client.post("/api/v1/browser/inspect", headers=headers, json={"url": "http://127.0.0.1:8420/health"})
    assert ssrf.status_code == 400

    # Provider API key stored AES-256-GCM encrypted in DB
    up = await client.put("/api/v1/ai/providers/openai", headers=headers, json={"api_key": "sk-live-secret-plaintext-999"})
    assert up.status_code == 200
    factory = get_session_factory()
    async with factory() as db:
        prov = (await db.execute(select(AIProvider).where(AIProvider.slug == "openai"))).scalar_one()
        assert prov.encrypted_api_key is not None
        assert prov.encrypted_api_key.startswith("enc:v1:")
        assert "sk-live-secret" not in prov.encrypted_api_key


@pytest.mark.asyncio
async def test_companion_microservice_pairing_isolation(test_settings: Settings) -> None:
    comp_app = create_companion_app(test_settings)
    tok_svc = TokenService(test_settings.jwt_secret, test_settings.companion_secret)
    valid_pair = tok_svc.sign_companion_token("u1", "d1")

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=comp_app), base_url="http://127.0.0.1:8421") as cac:
        assert (await cac.get("/tools")).status_code == 401
        assert (await cac.get("/tools", headers={"X-Companion-Pair-Token": "invalid"})).status_code == 401
        assert (
            await cac.get("/tools", headers={"X-Companion-Pair-Token": valid_pair, "Origin": "https://evil.example"})
        ).status_code == 403
        ok = await cac.get("/tools", headers={"X-Companion-Pair-Token": valid_pair, "Origin": "http://127.0.0.1:5173"})
        assert ok.status_code == 200
        # Lock workstation policy disabled by default -> 403
        deny_lock = await cac.post(
            "/execute",
            headers={"X-Companion-Pair-Token": valid_pair},
            json={"tool_id": "lock_workstation", "confirmed": True},
        )
        assert deny_lock.status_code == 403


def test_websocket_foreign_origin_rejected(test_settings: Settings) -> None:
    """Cross-origin browser WebSocket upgrade MUST be rejected before accept()."""
    from fastapi.testclient import TestClient
    from starlette.websockets import WebSocketDisconnect

    from services.aether_core.app import create_app

    app = create_app(test_settings)
    with TestClient(app) as tc:
        with pytest.raises(WebSocketDisconnect) as exc_info:
            with tc.websocket_connect("/ws/stream", headers={"Origin": "https://evil.example"}):
                pass
        assert exc_info.value.code == 4403
