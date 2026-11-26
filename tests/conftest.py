"""Shared pytest fixtures for isolated async FastAPI & database testing."""

from __future__ import annotations

from pathlib import Path
from typing import AsyncIterator

import httpx
import pytest_asyncio

from services.aether_core.app import create_app
from services.aether_core.config import Settings
from services.aether_core.db.base import close_db, get_session_factory, init_db
from services.aether_core.db.seed import seed_defaults
from services.aether_core.security.rate_limit import rate_limiter


@pytest_asyncio.fixture()
async def test_settings(tmp_path: Path) -> Settings:
    db_file = tmp_path / "test_aether.db"
    rate_limiter.reset()
    return Settings(
        AETHER_ENV="test",
        AETHER_JWT_SECRET="test-jwt-secret-key-minimum-32-bytes-long",
        AETHER_MASTER_KEY="dGVzdC1tYXN0ZXIta2V5LTMyLWJ5dGVzLWxvbmctYWFh",
        AETHER_COMPANION_SECRET="test-companion-secret-32-bytes-minimum",
        DATABASE_URL=f"sqlite+aiosqlite:///{db_file.as_posix()}",
        AETHER_SENTINEL_GRACE_SECONDS=8,
        AETHER_SIMULATED_DEVICES_ENABLED=True,
    )


@pytest_asyncio.fixture()
async def client(test_settings: Settings) -> AsyncIterator[httpx.AsyncClient]:
    await close_db()
    await init_db(test_settings.database_url)
    factory = get_session_factory()
    async with factory() as session:
        await seed_defaults(session, test_settings)

    app = create_app(test_settings)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac
    await close_db()
