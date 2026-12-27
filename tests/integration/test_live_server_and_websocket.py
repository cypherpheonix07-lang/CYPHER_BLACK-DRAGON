"""Live Uvicorn server, static Vite SPA delivery, WebSocket stream, and Gesture Studio integration tests."""

from __future__ import annotations

import asyncio
import json
import socket
import threading
from pathlib import Path

import httpx
import pytest
import uvicorn
import websockets

import services.aether_core.app as aether_app_module
import services.aether_core.vision.gesture_engine as gesture_engine_module
from services.aether_core.app import create_app
from services.aether_core.config import Settings
from services.aether_core.db.base import close_db, get_session_factory, init_db
from services.aether_core.db.seed import seed_defaults


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _hand(open_all: bool) -> list[list[float]]:
    pts = [[0.5, 0.72, 0.0] for _ in range(21)]
    pts[1], pts[2] = [0.44, 0.66, 0.0], [0.39, 0.60, 0.0]
    pts[3] = [0.34 if open_all else 0.44, 0.54 if open_all else 0.61, 0.0]
    pts[4] = [0.28 if open_all else 0.46, 0.50 if open_all else 0.60, 0.0]
    for mcp, x in ((5, 0.44), (9, 0.50), (13, 0.56), (17, 0.62)):
        pts[mcp] = [x, 0.52, 0.0]
        if open_all:
            pts[mcp + 1], pts[mcp + 2], pts[mcp + 3] = [x, 0.41, 0.0], [x, 0.31, 0.0], [x, 0.22, 0.0]
        else:
            pts[mcp + 1], pts[mcp + 2], pts[mcp + 3] = [x, 0.50, 0.0], [x, 0.58, 0.0], [x, 0.64, 0.0]
    return pts


@pytest.mark.asyncio
async def test_live_uvicorn_spa_websocket_and_gesture_studio(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    db_file = tmp_path / "live_test.db"
    cfg = Settings(
        AETHER_ENV="test",
        AETHER_JWT_SECRET="live-test-jwt-secret-key-at-least-32-bytes",
        AETHER_MASTER_KEY="dGVzdC1tYXN0ZXIta2V5LTMyLWJ5dGVzLWxvbmctYWFh",
        AETHER_COMPANION_SECRET="live-test-companion-secret-32-bytes-ok",
        DATABASE_URL=f"sqlite+aiosqlite:///{db_file.as_posix()}",
    )
    await close_db()
    await init_db(cfg.database_url)
    factory = get_session_factory()
    async with factory() as db:
        await seed_defaults(db, cfg)

    # The backend CI job runs independently from the frontend build job, so
    # create a deterministic SPA fixture instead of relying on a shared dist folder.
    web_dist = tmp_path / "apps" / "web" / "dist"
    assets_dir = web_dist / "assets"
    assets_dir.mkdir(parents=True)
    (web_dist / "index.html").write_text(
        "<!doctype html><html><body>AETHER test shell</body></html>",
        encoding="utf-8",
    )
    (assets_dir / "app.test.js").write_text("window.__AETHER_TEST__ = true;", encoding="utf-8")
    monkeypatch.setattr(aether_app_module, "BASE_DIR", tmp_path)
    isolated_model_path = tmp_path / "custom_gesture_model.json"
    monkeypatch.setattr(gesture_engine_module, "CUSTOM_MODEL_PATH", isolated_model_path)
    monkeypatch.setattr(
        gesture_engine_module.gesture_engine,
        "custom_model",
        gesture_engine_module.CustomGestureModel(),
    )

    app = create_app(cfg)
    port = _free_port()
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    try:
        base_url = f"http://127.0.0.1:{port}"
        ready = False
        async with httpx.AsyncClient(timeout=15.0, trust_env=False) as hc:
            for _ in range(90):
                try:
                    r = await hc.get(f"{base_url}/health")
                    if r.status_code == 200:
                        ready = True
                        break
                except Exception:
                    pass
                await asyncio.sleep(0.2)
            assert ready, "Live Uvicorn server failed to become ready"

            # Verify Vite production bundle is served at /
            root_html = await hc.get(f"{base_url}/")
            assert root_html.status_code == 200
            assert "AETHER" in root_html.text

            asset = await hc.get(f"{base_url}/assets/app.test.js")
            assert asset.status_code == 200
            assert "AETHER_TEST" in asset.text

            deep_link = await hc.get(f"{base_url}/aether/overview")
            assert deep_link.status_code == 200
            assert "AETHER" in deep_link.text

            # Register & connect authenticated WebSocket stream
            reg = await hc.post(
                f"{base_url}/api/v1/auth/register",
                json={"email": "live@aether.dev", "username": "liveop", "password": "LivePassword99!"},
            )
            assert reg.status_code == 200
            token = reg.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            async with websockets.connect(f"ws://127.0.0.1:{port}/ws/stream?token={token}", proxy=None) as ws:
                raw = await ws.recv()
                frame = json.loads(raw)
                assert frame["type"] == "telemetry_tick"
                assert "cpu" in frame["payload"]["telemetry"]
                assert frame["payload"]["sentinel"]["state"] == "SECURE"

            async with websockets.connect(f"ws://127.0.0.1:{port}/ws/system?token={token}", proxy=None) as ws_sys:
                sys_frame = json.loads(await ws_sys.recv())
                assert sys_frame["type"] == "system_tick"
                assert "resources" in sys_frame["payload"]

            async with websockets.connect(f"ws://127.0.0.1:{port}/ws/security?token={token}", proxy=None) as ws_sec:
                sec_frame = json.loads(await ws_sec.recv())
                assert sec_frame["type"] == "security_tick"
                assert sec_frame["payload"]["session_locked"] is False

            # End-to-end Gesture Studio API: create 2 profiles -> record samples -> train -> classify -> export
            p1 = (await hc.post(f"{base_url}/api/v1/gestures/profiles", headers=headers, json={"name": "Shield Up", "label": "shield_up", "action": "activate_shield"})).json()
            p2 = (await hc.post(f"{base_url}/api/v1/gestures/profiles", headers=headers, json={"name": "Vault Close", "label": "vault_close", "action": "close_vault"})).json()

            for _ in range(3):
                r1 = await hc.post(f"{base_url}/api/v1/gestures/samples", headers=headers, json={"profile_id": p1["id"], "landmarks": _hand(True)})
                r2 = await hc.post(f"{base_url}/api/v1/gestures/samples", headers=headers, json={"profile_id": p2["id"], "landmarks": _hand(False)})
                assert r1.status_code == 200 and r2.status_code == 200

            tr = await hc.post(f"{base_url}/api/v1/gestures/train", headers=headers)
            assert tr.status_code == 200
            assert isolated_model_path.exists()
            assert tr.json()["accuracy"] >= 0.9

            cl = await hc.post(f"{base_url}/api/v1/gestures/classify", headers=headers, json={"landmarks": _hand(True)})
            assert cl.status_code == 200
            assert "gesture" in cl.json()

            exp = await hc.get(f"{base_url}/api/v1/gestures/export", headers=headers)
            assert exp.status_code == 200
            assert len(exp.json()["profiles"]) >= 10
    finally:
        server.should_exit = True
        thread.join(timeout=5)
        await close_db()
