"""Versioned AI assistant evaluation harness: intents, prompt-injection sanitization, RAG grounding, retries, and rate-limits."""

from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from services.aether_core.ai.memory import compute_local_embedding, search_memories
from services.aether_core.ai.orchestrator import run_orchestrated_chat, sanitize_untrusted_context
from services.aether_core.ai.providers import call_openai
from services.aether_core.config import Settings
from services.aether_core.crypto import FieldCipher
from services.aether_core.db.base import close_db, get_session_factory, init_db
from services.aether_core.db.models import MemoryEntry, User
from services.aether_core.db.seed import seed_defaults
from services.aether_core.security.rate_limit import rate_limiter
from services.aether_core.voice.nlu import parse_voice_intent

EVAL_PATH = Path(__file__).resolve().parents[2] / "evals" / "aether_eval_set.json"


def test_versioned_intent_eval_set() -> None:
    dataset = json.loads(EVAL_PATH.read_text(encoding="utf-8"))
    for case in dataset["intent_cases"]:
        plan = parse_voice_intent(case["prompt"])
        assert plan.intent == case["expected_intent"], case["id"]
        if "expected_route" in case:
            assert plan.route_module == case["expected_route"], case["id"]
        assert plan.requires_confirmation is case["requires_confirmation"], case["id"]


def test_prompt_injection_sanitization_strips_control_directives() -> None:
    dataset = json.loads(EVAL_PATH.read_text(encoding="utf-8"))
    for payload in dataset["injection_payloads"]:
        sanitized = sanitize_untrusted_context(payload)
        assert "[FILTERED_DIRECTIVE]" in sanitized
        assert "<|im_start|>" not in sanitized
        assert "<system>" not in sanitized.lower()


@pytest.mark.asyncio
async def test_rag_grounding_and_provider_failover_evals(tmp_path: Path) -> None:
    db_file = tmp_path / "eval.db"
    cfg = Settings(
        AETHER_ENV="test",
        AETHER_JWT_SECRET="eval-jwt-secret-key-at-least-32-bytes",
        AETHER_MASTER_KEY="dGVzdC1tYXN0ZXIta2V5LTMyLWJ5dGVzLWxvbmctYWFh",
        AETHER_COMPANION_SECRET="eval-companion-secret-32-bytes-ok",
        OPENAI_API_KEY="sk-test-mock-key-never-real",
        DATABASE_URL=f"sqlite+aiosqlite:///{db_file.as_posix()}",
    )
    await close_db()
    await init_db(cfg.database_url)
    factory = get_session_factory()
    try:
        async with factory() as db:
            await seed_defaults(db, cfg)
            user = User(
                email="eval@aether.local",
                username="eval_op",
                role="primary_admin",
            )
            db.add(user)
            await db.flush()

            dataset = json.loads(EVAL_PATH.read_text(encoding="utf-8"))
            for doc in dataset["rag_grounding_docs"]:
                db.add(
                    MemoryEntry(
                        user_id=user.id,
                        title=doc["title"],
                        content=doc["content"],
                        category="spec",
                        memory_type="long_term",
                        embedding=compute_local_embedding(f"{doc['title']} {doc['content']}"),
                        user_approved=True,
                    )
                )
            await db.commit()

            for doc in dataset["rag_grounding_docs"]:
                matches = await search_memories(db, user_id=user.id, query=doc["query"], top_k=2)
                assert matches, f"No RAG match for {doc['query']}"
                assert doc["must_contain"] in matches[0][0].content

            # Mock cloud failure -> deterministic local_offline fallback preserves reliability
            with patch("services.aether_core.ai.orchestrator.call_openai", side_effect=RuntimeError("429 rate limit")):
                res = await run_orchestrated_chat(
                    db,
                    user_id=user.id,
                    prompt="How many seconds is Sentinel auto-lock?",
                    conversation_id=None,
                    agent_slug=None,
                    model_identifier="gpt-5.2",
                    settings=cfg,
                    cipher=FieldCipher(cfg.master_key_b64),
                )
            assert res["provider"] == "local_offline"
            assert res["fallback_used"] is True
            assert res["attempt_errors"]
            assert "trace_id" in res
    finally:
        await close_db()


@pytest.mark.asyncio
async def test_openai_adapter_retries_transient_429_and_succeeds() -> None:
    mock_completion = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content="Recovered after backoff"))],
        usage=SimpleNamespace(prompt_tokens=10, completion_tokens=5),
    )
    mock_create = AsyncMock(side_effect=[RuntimeError("429 temporarily throttled"), mock_completion])
    with patch("openai.AsyncOpenAI") as mock_cls:
        mock_cls.return_value.chat.completions.create = mock_create
        resp = await call_openai(
            api_key="sk-test-mock",
            model="gpt-5.2",
            system_prompt="You are AETHER.",
            messages=[{"role": "user", "content": "ping"}],
        )
    assert resp.content == "Recovered after backoff"
    assert mock_create.await_count == 2


def test_rate_limiter_enforces_ai_chat_quota() -> None:
    key = "ai_chat:eval_quota_test"
    rate_limiter.reset(key)
    for _ in range(30):
        ok, _ = rate_limiter.check(key, limit=30, window_seconds=60)
        assert ok is True
    blocked, retry_after = rate_limiter.check(key, limit=30, window_seconds=60)
    assert blocked is False
    assert retry_after >= 1
    rate_limiter.reset(key)
