"""Local OpenCV + NumPy face detection, quality validation, and descriptor embedding engine.

Note: Face verification is an additional local presence signal and must not be represented
as equivalent to hardware-backed FIDO2/WebAuthn biometrics. Raw images are never persisted
by default; only AES-256-GCM encrypted numeric feature embeddings are saved.
"""

from __future__ import annotations

import base64
from dataclasses import dataclass
from typing import List, Optional, Tuple

import cv2
import numpy as np


_HAAR_DIR = getattr(cv2, "data").haarcascades
_FACE_CASCADE = cv2.CascadeClassifier(_HAAR_DIR + "haarcascade_frontalface_default.xml")
_EYE_CASCADE = cv2.CascadeClassifier(_HAAR_DIR + "haarcascade_eye.xml")


@dataclass
class FaceAnalysisResult:
    face_detected: bool
    face_count: int
    quality_score: float
    sharpness: float
    brightness: float
    centered_score: float
    eyes_detected: int
    bbox: Optional[Tuple[int, int, int, int]]
    embedding: Optional[List[float]]
    issues: List[str]


def decode_base64_image(image_b64: str) -> np.ndarray:
    """Decode a base64 PNG/JPEG string (or data URL) into an OpenCV BGR ndarray."""
    payload = image_b64.split(",", 1)[1] if "," in image_b64 else image_b64
    raw = base64.b64decode(payload)
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode image frame.")
    return img


def _compute_lbp_hist(gray_patch: np.ndarray, grid_x: int = 4, grid_y: int = 4) -> np.ndarray:
    """Compute a spatial Uniform-like Local Binary Pattern histogram over a 64x64 face ROI."""
    img = cv2.resize(gray_patch, (64, 64), interpolation=cv2.INTER_AREA)
    img = cv2.equalizeHist(img)
    padded = np.pad(img, 1, mode="edge")
    center = padded[1:-1, 1:-1]
    offsets = [
        (-1, -1), (-1, 0), (-1, 1), (0, 1),
        (1, 1), (1, 0), (1, -1), (0, -1),
    ]
    lbp = np.zeros_like(center, dtype=np.uint8)
    for bit, (dy, dx) in enumerate(offsets):
        nbr = padded[1 + dy : 1 + dy + 64, 1 + dx : 1 + dx + 64]
        lbp |= ((nbr >= center).astype(np.uint8) << bit)

    # Reduce to 16 quantized bins per spatial cell -> 4*4*16 = 256 dims, then add gradient stats
    quant = lbp // 16
    cell_h, cell_w = 64 // grid_y, 64 // grid_x
    features: List[np.ndarray] = []
    for r in range(grid_y):
        for c in range(grid_x):
            cell = quant[r * cell_h : (r + 1) * cell_h, c * cell_w : (c + 1) * cell_w]
            hist = np.bincount(cell.ravel(), minlength=16).astype(np.float64)
            hist /= max(1.0, hist.sum())
            features.append(hist)

    # Spatial edge-orientation summary (32 dims)
    gx = cv2.Sobel(img, cv2.CV_64F, 1, 0, ksize=3)
    gy = cv2.Sobel(img, cv2.CV_64F, 0, 1, ksize=3)
    mag = np.hypot(gx, gy)
    ang = (np.arctan2(gy, gx) + np.pi) / (2 * np.pi)
    ang_bins = np.clip((ang * 16).astype(np.int32), 0, 15)
    grad_hist = np.bincount(ang_bins.ravel(), weights=mag.ravel(), minlength=16).astype(np.float64)
    grad_hist /= max(1e-6, float(np.linalg.norm(grad_hist)))
    features.append(grad_hist)

    # Low-frequency cosine/intensity downsample (8x8 = 64 dims)
    tiny = cv2.resize(img, (8, 8), interpolation=cv2.INTER_AREA).astype(np.float64).ravel()
    tiny = (tiny - tiny.mean()) / max(1e-6, tiny.std())
    features.append(tiny)

    vec = np.concatenate(features)
    norm = float(np.linalg.norm(vec))
    if norm > 1e-12:
        vec /= norm
    return vec


def analyze_face_frame(frame_bgr: np.ndarray) -> FaceAnalysisResult:
    """Detect primary face, validate quality & positioning, and extract normalized descriptor."""
    h, w = frame_bgr.shape[:2]
    gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY)
    faces = _FACE_CASCADE.detectMultiScale(
        gray,
        scaleFactor=1.1,
        minNeighbors=4,
        minSize=(max(48, w // 10), max(48, h // 10)),
    )

    if len(faces) == 0:
        return FaceAnalysisResult(
            face_detected=False,
            face_count=0,
            quality_score=0.0,
            sharpness=0.0,
            brightness=round(float(gray.mean()), 1),
            centered_score=0.0,
            eyes_detected=0,
            bbox=None,
            embedding=None,
            issues=["No face detected in frame. Position your face within the reticle."],
        )

    # Select largest face
    faces_sorted = sorted(faces, key=lambda b: int(b[2]) * int(b[3]), reverse=True)
    x, y, fw, fh = [int(v) for v in faces_sorted[0]]
    roi_gray = gray[y : y + fh, x : x + fw]

    sharpness = float(cv2.Laplacian(roi_gray, cv2.CV_64F).var())
    brightness = float(roi_gray.mean())
    cx = (x + fw / 2.0) / max(1.0, w)
    cy = (y + fh / 2.0) / max(1.0, h)
    dist_center = float(np.hypot(cx - 0.5, cy - 0.5))
    centered_score = max(0.0, 1.0 - dist_center * 2.2)
    area_ratio = (fw * fh) / max(1.0, w * h)

    eyes = _EYE_CASCADE.detectMultiScale(roi_gray, scaleFactor=1.1, minNeighbors=3, minSize=(12, 12))
    eyes_count = int(len(eyes))

    issues: List[str] = []
    if len(faces_sorted) > 1:
        issues.append("Multiple faces detected; ensure only primary operator is visible.")
    if sharpness < 25.0:
        issues.append("Frame appears blurry; hold still in good focus.")
    if brightness < 45.0:
        issues.append("Lighting is too dark for reliable verification.")
    elif brightness > 220.0:
        issues.append("Frame is overexposed.")
    if area_ratio < 0.04:
        issues.append("Move closer to the camera.")
    if centered_score < 0.45:
        issues.append("Center your face inside the AETHER target guide.")

    sharp_norm = min(1.0, sharpness / 120.0)
    bright_norm = 1.0 - min(1.0, abs(brightness - 128.0) / 110.0)
    size_norm = min(1.0, area_ratio / 0.14)
    eye_bonus = 0.15 if eyes_count >= 1 else 0.0
    quality = round(
        max(0.0, min(1.0, 0.30 * sharp_norm + 0.25 * bright_norm + 0.20 * centered_score + 0.15 * size_norm + eye_bonus)),
        3,
    )

    emb = _compute_lbp_hist(roi_gray)
    return FaceAnalysisResult(
        face_detected=True,
        face_count=len(faces_sorted),
        quality_score=quality,
        sharpness=round(sharpness, 2),
        brightness=round(brightness, 1),
        centered_score=round(centered_score, 3),
        eyes_detected=eyes_count,
        bbox=(x, y, fw, fh),
        embedding=[round(float(v), 6) for v in emb],
        issues=issues,
    )


def compare_face_embeddings(a: List[float], b: List[float]) -> float:
    """Return cosine similarity in [0.0, 1.0] between two normalized face descriptors."""
    if not a or not b or len(a) != len(b):
        return 0.0
    va = np.asarray(a, dtype=np.float64)
    vb = np.asarray(b, dtype=np.float64)
    na = float(np.linalg.norm(va))
    nb = float(np.linalg.norm(vb))
    if na < 1e-12 or nb < 1e-12:
        return 0.0
    sim = float(np.dot(va, vb) / (na * nb))
    return round(max(0.0, min(1.0, sim)), 4)


def average_embeddings(embeddings: List[List[float]]) -> List[float]:
    """Combine multiple enrollment samples into a single L2-normalized template vector."""
    mat = np.asarray(embeddings, dtype=np.float64)
    mean = mat.mean(axis=0)
    norm = float(np.linalg.norm(mean))
    if norm > 1e-12:
        mean /= norm
    return [round(float(v), 6) for v in mean]
