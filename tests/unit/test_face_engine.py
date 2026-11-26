"""Unit tests for OpenCV local face analysis, quality validation, and similarity comparison."""

from __future__ import annotations

import base64

import cv2
import numpy as np

from services.aether_core.vision.face_engine import (
    analyze_face_frame,
    average_embeddings,
    compare_face_embeddings,
    decode_base64_image,
)


def test_face_engine_empty_frame_and_embedding_similarity() -> None:
    blank = np.zeros((240, 320, 3), dtype=np.uint8)
    res_blank = analyze_face_frame(blank)
    assert res_blank.face_detected is False
    assert res_blank.quality_score == 0.0
    assert len(res_blank.issues) >= 1

    # Base64 PNG round-trip
    ok, buf = cv2.imencode(".png", blank)
    assert ok
    b64 = "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode("ascii")
    decoded = decode_base64_image(b64)
    assert decoded.shape == (240, 320, 3)

    # Cosine similarity checks
    v1 = [1.0, 0.0, 0.0]
    v2 = [1.0, 0.0, 0.0]
    v3 = [0.0, 1.0, 0.0]
    assert compare_face_embeddings(v1, v2) == 1.0
    assert compare_face_embeddings(v1, v3) == 0.0
    avg = average_embeddings([[1.0, 0.0], [0.0, 1.0]])
    assert abs(avg[0] - avg[1]) < 1e-4
