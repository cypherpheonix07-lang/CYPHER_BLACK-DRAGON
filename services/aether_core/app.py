"""FastAPI application factory, security headers, static HUD serving, and capabilities probe."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from services.aether_core.api.auth_router import router as auth_router
from services.aether_core.api.ecosystem_router import router as ecosystem_router
from services.aether_core.api.intelligence_router import router as intelligence_router
from services.aether_core.api.multimodal_router import router as multimodal_router
from services.aether_core.api.sentinel_router import router as sentinel_router
from services.aether_core.api.ws import router as ws_router
from services.aether_core.config import BASE_DIR, Settings, get_settings
from services.aether_core.db.base import close_db, get_session_factory, init_db
from services.aether_core.db.seed import seed_defaults
from services.aether_core.voice.tts_stt import probe_audio_capabilities


def create_app(custom_settings: Optional[Settings] = None) -> FastAPI:
    cfg = custom_settings or get_settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        await init_db(cfg.database_url)
        factory = get_session_factory()
        async with factory() as session:
            await seed_defaults(session, cfg)
        yield
        await close_db()

    app = FastAPI(
        title="AETHER Personal Operating Environment",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Companion-Pair-Token"],
    )

    @app.middleware("http")
    async def add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    @app.get("/health")
    async def health() -> Dict[str, Any]:
        return {"status": "online", "service": "aether-core", "version": "0.1.0"}

    @app.get("/api/v1/system/capabilities")
    async def system_capabilities() -> Dict[str, Any]:
        return {
            "platform": "windows_local_first",
            "providers": {
                "openai_key_set": bool(cfg.openai_api_key),
                "gemini_key_set": bool(cfg.gemini_api_key),
                "anthropic_key_set": bool(cfg.anthropic_api_key),
                "google_oauth_set": bool(cfg.google_client_id and cfg.google_client_secret),
                "home_assistant_set": bool(cfg.home_assistant_url and cfg.home_assistant_token),
                "mqtt_set": bool(cfg.mqtt_broker_host),
            },
            "audio": probe_audio_capabilities(),
            "simulated_devices_enabled": cfg.simulated_devices_enabled,
            "sentinel_default_grace_seconds": cfg.sentinel_grace_seconds,
        }

    app.include_router(auth_router)
    app.include_router(sentinel_router)
    app.include_router(multimodal_router)
    app.include_router(intelligence_router)
    app.include_router(ecosystem_router)
    app.include_router(ws_router)

    web_dist = BASE_DIR / "apps" / "web" / "dist"
    if web_dist.exists() and (web_dist / "index.html").exists():
        assets_dir = web_dist / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}")
        async def spa_fallback(full_path: str):
            if full_path.startswith("api/") or full_path.startswith("ws/"):
                return JSONResponse({"detail": "Not found"}, status_code=404)
            candidate = web_dist / full_path
            if full_path and candidate.exists() and candidate.is_file():
                return FileResponse(str(candidate))
            return FileResponse(str(web_dist / "index.html"))

    return app


app = create_app()
