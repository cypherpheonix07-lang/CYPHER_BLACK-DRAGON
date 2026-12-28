"""Unit tests for Gesture ML, Voice NLU, Memory vector search, and Automation conditions."""

from __future__ import annotations

import math
from pathlib import Path

import pytest

import services.aether_core.vision.gesture_engine as gesture_engine_module
from services.aether_core.ai.memory import compute_local_embedding, cosine_similarity
from services.aether_core.automation.engine import evaluate_conditions
from services.aether_core.vision.gesture_engine import (
    CustomGestureModel,
    classify_builtin_static,
    extract_landmark_features,
)
from services.aether_core.voice.nlu import parse_voice_intent


def _make_hand(open_fingers: tuple[bool, bool, bool, bool, bool], thumb_dir: float = -1.0) -> list[list[float]]:
    """Construct realistic 21-point normalized 3D hand landmarks for kinematic testing."""
    pts = [[0.5, 0.7, 0.0] for _ in range(21)]
    # Thumb
    pts[1] = [0.45, 0.65, 0.0]
    pts[2] = [0.40, 0.60, 0.0]
    pts[3] = [0.35 if open_fingers[0] else 0.44, 0.56 if open_fingers[0] else 0.60, 0.0]
    pts[4] = [
        0.26 if open_fingers[0] else 0.47,
        (0.60 + 0.14 * thumb_dir) if open_fingers[0] else 0.62,
        0.0,
    ]
    bases = [(5, 0.44), (9, 0.50), (13, 0.56), (17, 0.62)]
    for (mcp, x), ext in zip(bases, open_fingers[1:]):
        pts[mcp] = [x, 0.50, 0.0]
        if ext:
            pts[mcp + 1] = [x, 0.40, 0.0]
            pts[mcp + 2] = [x, 0.30, 0.0]
            pts[mcp + 3] = [x, 0.22, 0.0]
        else:
            pts[mcp + 1] = [x, 0.48, 0.0]
            pts[mcp + 2] = [x, 0.56, 0.0]
            pts[mcp + 3] = [x, 0.62, 0.0]
    return pts


def test_gesture_kinematics_and_custom_ml_training(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    isolated_model_path = tmp_path / "custom_gesture_model.json"
    monkeypatch.setattr(gesture_engine_module, "CUSTOM_MODEL_PATH", isolated_model_path)

    palm = _make_hand((True, True, True, True, True))
    fist = _make_hand((False, False, False, False, False))
    point = _make_hand((False, True, True, False, False))
    thumb_up = _make_hand((True, False, False, False, False), thumb_dir=-1.0)
    thumb_down = _make_hand((True, False, False, False, False), thumb_dir=1.0)

    assert classify_builtin_static(palm)[0] in ("open_palm", "raised_hand")
    assert classify_builtin_static(fist)[0] == "closed_fist"
    assert classify_builtin_static(point)[0] == "two_finger_point"
    assert classify_builtin_static(thumb_up)[0] == "thumbs_up"
    assert classify_builtin_static(thumb_down)[0] == "thumbs_down"

    # Translation & scale invariance check
    f1 = extract_landmark_features(palm)
    shifted = [[x * 1.4 + 0.2, y * 1.4 - 0.1, z] for x, y, z in palm]
    f2 = extract_landmark_features(shifted)
    assert len(f1) == 77
    diff = math.sqrt(sum((a - b) ** 2 for a, b in zip(f1, f2)))
    assert diff < 0.05

    # Custom ML model training with real LOOCV metrics
    model = CustomGestureModel()
    feats = [extract_landmark_features(palm) for _ in range(4)] + [extract_landmark_features(fist) for _ in range(4)]
    labels = ["custom_alpha"] * 4 + ["custom_omega"] * 4
    report = model.train(feats, labels)
    assert isolated_model_path.exists()
    assert report["accuracy"] == 1.0
    assert report["confusion_matrix"]["labels"] == ["custom_alpha", "custom_omega"]
    pred = model.predict(extract_landmark_features(palm))
    assert pred is not None and pred[0] == "custom_alpha"


def test_voice_nlu_intents() -> None:
    p_lock = parse_voice_intent("Hey AETHER, lock the system immediately")
    assert p_lock.intent == "sentinel_lock"

    p_lights = parse_voice_intent("Turn off the living room lights")
    assert p_lights.intent == "device_power"
    assert p_lights.params["power"] == "off"
    assert p_lights.params["room"] == "living room"

    p_temp = parse_voice_intent("Set the room temperature to 24 degrees")
    assert p_temp.intent == "device_thermostat"
    assert p_temp.params["target_c"] == 24.0

    p_cal = parse_voice_intent("Schedule a meeting tomorrow at 10 AM")
    assert p_cal.intent == "calendar_create"
    assert p_cal.requires_confirmation is True

    p_gest = parse_voice_intent("Enable gesture control")
    assert p_gest.intent == "enable_gestures"
    assert p_gest.route_module == "gestures"


def test_memory_embeddings_and_workflow_conditions() -> None:
    v1 = compute_local_embedding("Python FastAPI architecture preferences")
    v2 = compute_local_embedding("FastAPI Python backend architecture")
    v3 = compute_local_embedding("Bedroom smart thermostat night schedule")
    assert cosine_similarity(v1, v2) > cosine_similarity(v1, v3)

    assert evaluate_conditions([{"field": "severity", "op": "equals", "value": "critical"}], {"severity": "critical"}) is True
    assert evaluate_conditions([{"field": "temp", "op": "gt", "value": 25}], {"temp": 22}) is False
    assert evaluate_conditions([{"field": "subject", "op": "contains", "value": "urgent"}], {"subject": "URGENT briefing"}) is True
