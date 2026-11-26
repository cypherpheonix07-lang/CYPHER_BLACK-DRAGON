"""Integration tests for full-stack API workflows across auth, AI, memory, devices, voice, gestures, and automation."""

from __future__ import annotations

import httpx
import pytest


async def _register_and_auth_headers(client: httpx.AsyncClient) -> tuple[dict[str, str], str]:
    resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "commander@aether.local",
            "username": "commander",
            "password": "AetherCommand99!",
            "display_name": "Tony Operator",
            "callsign": "MARK-01",
        },
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["recovery_code_once"]


@pytest.mark.asyncio
async def test_full_multimodal_integration_flow(client: httpx.AsyncClient) -> None:
    headers, recovery_code = await _register_and_auth_headers(client)

    # 1. Capabilities & Live Hardware Telemetry
    cap = await client.get("/api/v1/system/capabilities")
    assert cap.status_code == 200
    assert cap.json()["sentinel_default_grace_seconds"] == 8

    tel = await client.get("/api/v1/telemetry/live", headers=headers)
    assert tel.status_code == 200
    assert "cpu" in tel.json() and "memory" in tel.json() and "disks" in tel.json()

    # 2. Memory create + semantic vector search
    m_res = await client.post(
        "/api/v1/memory",
        headers=headers,
        json={"title": "Morning Protocol", "content": "Always summarize unread emails and check workstation load at 9 AM.", "category": "routine"},
    )
    assert m_res.status_code == 200
    s_res = await client.post("/api/v1/memory/search", headers=headers, json={"query": "morning unread emails routine"})
    assert s_res.status_code == 200
    assert len(s_res.json()["results"]) >= 1
    assert s_res.json()["results"][0]["title"] == "Morning Protocol"

    # 3. AI Chat Orchestration (Local Offline + RAG + Agent)
    chat = await client.post("/api/v1/ai/chat", headers=headers, json={"prompt": "Summarize today's system status and morning protocol"})
    assert chat.status_code == 200
    chat_json = chat.json()
    assert chat_json["provider"] == "local_offline"
    assert chat_json["mode"] == "local_offline"
    assert "Host Telemetry" in chat_json["content"]

    # 4. Simulated Smart Device Command + Confirmation Gate
    devs = (await client.get("/api/v1/devices", headers=headers)).json()["devices"]
    assert len(devs) >= 5
    plug = next(d for d in devs if d["requires_confirmation"])
    light = next(d for d in devs if d["category"] == "light")

    # Sensitive device without confirmation waits for confirmation
    unconf = await client.post(f"/api/v1/devices/{plug['id']}/command", headers=headers, json={"command": "toggle", "confirmed": False})
    assert unconf.status_code == 200
    assert unconf.json()["status"] == "awaiting_confirmation"
    assert unconf.json()["acknowledged"] is False

    # Normal device toggles and acknowledges
    toggled = await client.post(f"/api/v1/devices/{light['id']}/command", headers=headers, json={"command": "toggle", "confirmed": True})
    assert toggled.status_code == 200
    assert toggled.json()["acknowledged"] is True
    assert toggled.json()["is_simulated"] is True

    # 5. Voice NLU Command Execution
    voice = await client.post("/api/v1/voice/interpret", headers=headers, json={"transcript": "Set room temperature to 22 degrees", "execute": True})
    assert voice.status_code == 200
    assert voice.json()["intent"] == "device_thermostat"
    assert voice.json()["executed"] is True

    # 6. Automation Create -> Run -> Execution History
    auto_create = await client.post(
        "/api/v1/automations",
        headers=headers,
        json={
            "name": "Critical Security Alert",
            "trigger_type": "security_event",
            "conditions": [{"field": "severity", "op": "equals", "value": "critical"}],
            "ai_processing": {"enabled": True},
            "actions": [{"type": "notify", "title": "Alert", "message": "Unknown face check"}],
        },
    )
    assert auto_create.status_code == 200
    auto_id = auto_create.json()["id"]
    run_res = await client.post(f"/api/v1/automations/{auto_id}/run", headers=headers, json={"trigger_payload": {"severity": "critical"}})
    assert run_res.status_code == 200
    assert run_res.json()["status"] == "succeeded"

    # 7. Recovery code reset
    rec = await client.post(
        "/api/v1/auth/recovery/reset",
        json={"email": "commander@aether.local", "recovery_code": recovery_code, "new_password": "NewAetherPassword99!"},
    )
    assert rec.status_code == 200
    assert rec.json()["recovered"] is True
