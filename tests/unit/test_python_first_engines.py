"""Tests for LangGraph orchestration, Adaptive Resource Manager, CameraManager, ONNX probe, and Voice pipeline."""

from __future__ import annotations

import numpy as np
import pytest
import httpx

from services.aether_core.ai.langgraph_engine import run_agent_planning_graph
from services.aether_core.system.resource_manager import AdaptiveResourceManager
from services.aether_core.vision.camera_manager import CameraConfig, CameraManager
from services.aether_core.vision.onnx_inference import OnnxVisionSession
from services.aether_core.voice.pipeline import (
    AudioStreamingManager,
    IntentRecognitionEngine,
    SpeechToTextEngine,
    VoiceActivityDetector,
    WakeWordAdapter,
)


def test_langgraph_stateful_agent_planning() -> None:
    res = run_agent_planning_graph(prompt="Schedule a meeting tomorrow at 10 AM")
    assert res["selected_agent"] == "calendar_agent"
    assert res["requires_approval"] is True
    assert res["permission_granted"] is False
    node_names = [step["node"] for step in res["trace"]]
    assert node_names == [
        "receive_request",
        "identify_intent",
        "build_execution_plan",
        "select_agent",
        "validate_permissions",
        "verify_and_summarize",
    ]

    safe_res = run_agent_planning_graph(prompt="Summarize today's activities")
    assert safe_res["requires_approval"] is False
    assert safe_res["verified"] is True


def test_adaptive_resource_manager_and_onnx() -> None:
    mgr = AdaptiveResourceManager()
    rec = mgr.evaluate()
    assert rec.quality_mode in ("performance", "balanced", "conservation")
    assert rec.vision_target_fps in (4, 8, 12, 15)
    assert len(rec.onnx_providers) >= 1

    onnx = OnnxVisionSession()
    st = onnx.status()
    assert st["onnxruntime_available"] is True
    assert st["model_loaded"] is False


def test_camera_manager_lifecycle() -> None:
    cam = CameraManager()
    cams = cam.discover_cameras(max_index=1)
    assert len(cams) == 1
    assert "available" in cams[0]
    cam.acquire("test_consumer", CameraConfig(device_index=99))
    st = cam.release("test_consumer")
    assert st["active"] is False
    assert st["consumers"] == []


def test_voice_pipeline_components() -> None:
    vad = VoiceActivityDetector()
    silent = np.zeros(1600, dtype=np.float32)
    assert vad.is_speech(silent)["speech"] is False

    t = np.linspace(0, 0.1, 1600, endpoint=False)
    tone = (0.25 * np.sin(2 * np.pi * 220 * t)).astype(np.float32)
    assert vad.is_speech(tone)["speech"] is True

    intent_eng = IntentRecognitionEngine()
    parsed = intent_eng.parse("Schedule a meeting tomorrow at 10 AM")
    assert parsed.intent == "calendar.create_event"
    assert parsed.entities["date"] == "tomorrow"
    assert parsed.requires_confirmation is True

    wake = WakeWordAdapter("hey aether")
    assert wake.matches("Hey AETHER open calendar") is True
    assert wake.matches("open calendar") is False

    stream = AudioStreamingManager()
    stream.start()
    chunk = stream.push_pcm_chunk(tone)
    assert chunk["active"] is True and chunk["speech"] is True
    stream.stop()

    stt = SpeechToTextEngine()
    caps = stt.capabilities()
    assert "recommended_tier" in caps


@pytest.mark.asyncio
async def test_python_first_endpoints_and_correlation_id(client: httpx.AsyncClient) -> None:
    ready = await client.get("/ready", headers={"X-Correlation-ID": "trace-aether-001"})
    assert ready.status_code == 200
    assert ready.headers.get("X-Correlation-ID") == "trace-aether-001"
    assert ready.json()["ready"] is True

    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "pyfirst@aether.dev", "username": "pyfirst", "password": "PythonFirst99!"},
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    r_res = await client.get("/api/v1/system/resources", headers=headers)
    assert r_res.status_code == 200
    assert "onnx_providers" in r_res.json()

    v_res = await client.get("/api/v1/vision/status", headers=headers)
    assert v_res.status_code == 200
    assert "camera" in v_res.json()

    vp_res = await client.get("/api/v1/voice/pipeline-status", headers=headers)
    assert vp_res.status_code == 200
    assert "stt" in vp_res.json()

    si = await client.post(
        "/api/v1/voice/intent-structured",
        headers=headers,
        json={"transcript": "Schedule a project meeting tomorrow at 10 AM"},
    )
    assert si.status_code == 200
    assert si.json()["intent"] == "calendar.create_event"

    # Section 15 alias routes
    sec = await client.get("/api/v1/security/status", headers=headers)
    assert sec.status_code == 200
    asst = await client.post("/api/v1/assistant/chat", headers=headers, json={"prompt": "System status?"})
    assert asst.status_code == 200
