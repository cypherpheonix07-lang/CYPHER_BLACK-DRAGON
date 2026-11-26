"""AETHER Motion — 21-landmark hand geometry, dynamic trajectory gestures, and NumPy/SciPy custom classifier."""

from __future__ import annotations

import json
import math
import time
from collections import Counter, deque
from dataclasses import dataclass
from typing import Any, Deque, Dict, List, Optional, Tuple

import numpy as np

from services.aether_core.config import DATA_DIR


CUSTOM_MODEL_PATH = DATA_DIR / "custom_gesture_model.json"

# Standard MediaPipe 21-landmark indices
WRIST = 0
THUMB_CMC, THUMB_MCP, THUMB_IP, THUMB_TIP = 1, 2, 3, 4
INDEX_MCP, INDEX_PIP, INDEX_DIP, INDEX_TIP = 5, 6, 7, 8
MIDDLE_MCP, MIDDLE_PIP, MIDDLE_DIP, MIDDLE_TIP = 9, 10, 11, 12
RING_MCP, RING_PIP, RING_DIP, RING_TIP = 13, 14, 15, 16
PINKY_MCP, PINKY_PIP, PINKY_DIP, PINKY_TIP = 17, 18, 19, 20


def extract_landmark_features(landmarks: List[List[float]]) -> List[float]:
    """Compute a translation- & scale-invariant 77-D geometric feature vector from 21 hand landmarks."""
    if len(landmarks) != 21:
        raise ValueError(f"Expected 21 hand landmarks, got {len(landmarks)}")

    pts = np.asarray(landmarks, dtype=np.float64)
    if pts.shape[1] == 2:
        pts = np.hstack([pts, np.zeros((21, 1), dtype=np.float64)])

    wrist = pts[WRIST]
    centered = pts - wrist
    palm_scale = float(np.linalg.norm(centered[MIDDLE_MCP]))
    if palm_scale < 1e-5:
        palm_scale = float(np.max(np.linalg.norm(centered, axis=1))) or 1.0
    norm_pts = centered / palm_scale

    # 1. Flattened 21x3 normalized coordinates = 63 features
    coords_flat = norm_pts.ravel()

    # 2. Finger extension ratios (tip distance from wrist / MCP distance) = 5 features
    tip_ids = [THUMB_TIP, INDEX_TIP, MIDDLE_TIP, RING_TIP, PINKY_TIP]
    mcp_ids = [THUMB_MCP, INDEX_MCP, MIDDLE_MCP, RING_MCP, PINKY_MCP]
    ext_ratios = []
    for tip, mcp in zip(tip_ids, mcp_ids):
        d_tip = float(np.linalg.norm(norm_pts[tip]))
        d_mcp = max(1e-4, float(np.linalg.norm(norm_pts[mcp])))
        ext_ratios.append(d_tip / d_mcp)

    # 3. Inter-fingertip & pinch distances = 5 features
    pinch_dist = float(np.linalg.norm(norm_pts[THUMB_TIP] - norm_pts[INDEX_TIP]))
    spreads = [
        pinch_dist,
        float(np.linalg.norm(norm_pts[INDEX_TIP] - norm_pts[MIDDLE_TIP])),
        float(np.linalg.norm(norm_pts[MIDDLE_TIP] - norm_pts[RING_TIP])),
        float(np.linalg.norm(norm_pts[RING_TIP] - norm_pts[PINKY_TIP])),
        float(np.linalg.norm(norm_pts[THUMB_TIP] - norm_pts[PINKY_TIP])),
    ]

    # 4. Palm vertical/horizontal orientation = 4 features
    palm_vec = norm_pts[MIDDLE_MCP]
    thumb_dir = norm_pts[THUMB_TIP] - norm_pts[THUMB_MCP]
    orient = [
        float(palm_vec[0]),
        float(palm_vec[1]),
        float(thumb_dir[0]),
        float(thumb_dir[1]),
    ]

    feat = np.concatenate([coords_flat, ext_ratios, spreads, orient])
    return [round(float(v), 6) for v in feat]


def _finger_extended(pts: np.ndarray, tip: int, pip: int, mcp: int) -> bool:
    return float(np.linalg.norm(pts[tip] - pts[WRIST])) > float(np.linalg.norm(pts[pip] - pts[WRIST])) * 1.06 and (
        float(np.linalg.norm(pts[tip] - pts[WRIST])) > float(np.linalg.norm(pts[mcp] - pts[WRIST])) * 1.15
    )


def classify_builtin_static(landmarks: List[List[float]]) -> Tuple[str, float, Dict[str, Any]]:
    """Rule-verified kinematic classifier for static default AETHER gestures."""
    pts = np.asarray(landmarks, dtype=np.float64)
    if pts.shape[1] == 2:
        pts = np.hstack([pts, np.zeros((21, 1), dtype=np.float64)])
    palm = max(1e-4, float(np.linalg.norm(pts[MIDDLE_MCP] - pts[WRIST])))

    idx_ext = _finger_extended(pts, INDEX_TIP, INDEX_PIP, INDEX_MCP)
    mid_ext = _finger_extended(pts, MIDDLE_TIP, MIDDLE_PIP, MIDDLE_MCP)
    rng_ext = _finger_extended(pts, RING_TIP, RING_PIP, RING_MCP)
    pnk_ext = _finger_extended(pts, PINKY_TIP, PINKY_PIP, PINKY_MCP)
    thumb_ext = float(np.linalg.norm(pts[THUMB_TIP] - pts[INDEX_MCP])) / palm > 0.68

    pinch_ratio = float(np.linalg.norm(pts[THUMB_TIP] - pts[INDEX_TIP])) / palm
    cursor = [round(float(pts[INDEX_TIP][0]), 4), round(float(pts[INDEX_TIP][1]), 4)]
    meta = {"cursor": cursor, "fingers": {"thumb": thumb_ext, "index": idx_ext, "middle": mid_ext, "ring": rng_ext, "pinky": pnk_ext}}

    # Pinch: thumb & index tips touch while middle/ring/pinky not clenched or relaxed
    if pinch_ratio < 0.36 and (mid_ext or rng_ext):
        conf = round(max(0.75, min(0.98, 1.05 - pinch_ratio)), 3)
        return "pinch", conf, meta

    # Two-finger point: index + middle extended, ring + pinky curled
    if idx_ext and mid_ext and not rng_ext and not pnk_ext:
        return "two_finger_point", 0.92, meta

    # Open palm vs raised hand (all 4+ fingers extended)
    if idx_ext and mid_ext and rng_ext and pnk_ext and thumb_ext:
        # Raised hand when wrist is near lower third & hand spans vertically
        if pts[WRIST][1] > 0.62 and pts[MIDDLE_TIP][1] < 0.38:
            return "raised_hand", 0.90, meta
        return "open_palm", 0.93, meta

    # Thumbs up / thumbs down: thumb extended vertically, all other 4 fingers curled
    if thumb_ext and not idx_ext and not mid_ext and not rng_ext and not pnk_ext:
        dy = float(pts[THUMB_TIP][1] - pts[THUMB_MCP][1]) / palm
        if dy < -0.35:
            return "thumbs_up", 0.91, meta
        if dy > 0.35:
            return "thumbs_down", 0.91, meta

    # Closed fist: all four primary fingers curled and thumb tucked
    if not idx_ext and not mid_ext and not rng_ext and not pnk_ext and not thumb_ext:
        return "closed_fist", 0.90, meta

    return "unclassified", 0.35, meta


class CustomGestureModel:
    """Standardized distance-weighted k-NN classifier with stratified evaluation & JSON persistence."""

    def __init__(self) -> None:
        self.version: int = 0
        self.labels: List[str] = []
        self.mean: Optional[np.ndarray] = None
        self.std: Optional[np.ndarray] = None
        self.X_train: Optional[np.ndarray] = None
        self.y_train: List[str] = []
        self.metrics: Dict[str, Any] = {}
        self.load()

    def load(self) -> None:
        if CUSTOM_MODEL_PATH.exists():
            try:
                data = json.loads(CUSTOM_MODEL_PATH.read_text(encoding="utf-8"))
                self.version = int(data.get("version", 1))
                self.labels = list(data.get("labels", []))
                self.mean = np.asarray(data["mean"], dtype=np.float64)
                self.std = np.asarray(data["std"], dtype=np.float64)
                self.X_train = np.asarray(data["X_train"], dtype=np.float64)
                self.y_train = list(data["y_train"])
                self.metrics = dict(data.get("metrics", {}))
            except Exception:
                pass

    def save(self) -> None:
        if self.X_train is None or self.mean is None or self.std is None:
            return
        CUSTOM_MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "version": self.version,
            "labels": self.labels,
            "mean": self.mean.tolist(),
            "std": self.std.tolist(),
            "X_train": self.X_train.tolist(),
            "y_train": self.y_train,
            "metrics": self.metrics,
        }
        CUSTOM_MODEL_PATH.write_text(json.dumps(payload), encoding="utf-8")

    @staticmethod
    def _predict_matrix(X_z: np.ndarray, X_ref_z: np.ndarray, y_ref: List[str], k: int = 5) -> List[Tuple[str, float]]:
        preds: List[Tuple[str, float]] = []
        k_eff = max(1, min(k, len(y_ref)))
        for row in X_z:
            dists = np.linalg.norm(X_ref_z - row, axis=1)
            nn_idx = np.argsort(dists)[:k_eff]
            weights: Dict[str, float] = {}
            total_w = 0.0
            for idx in nn_idx:
                w = 1.0 / (float(dists[idx]) + 0.15)
                lbl = y_ref[int(idx)]
                weights[lbl] = weights.get(lbl, 0.0) + w
                total_w += w
            best_lbl = max(weights, key=weights.get)  # type: ignore[arg-type]
            conf = weights[best_lbl] / max(1e-9, total_w)
            # Distance attenuation if sample is far from known manifold
            min_d = float(dists[nn_idx[0]])
            att = math.exp(-0.08 * max(0.0, min_d - 2.5))
            preds.append((best_lbl, round(conf * att, 3)))
        return preds

    def train(self, features: List[List[float]], labels: List[str]) -> Dict[str, Any]:
        if len(features) < 4 or len(set(labels)) < 2:
            raise ValueError("Training requires at least 2 distinct gesture labels and 4 total samples.")

        X = np.asarray(features, dtype=np.float64)
        mean = X.mean(axis=0)
        std = np.where(X.std(axis=0) < 1e-6, 1.0, X.std(axis=0))
        X_z = (X - mean) / std
        uniq_labels = sorted(set(labels))
        label_to_idx = {lbl: i for i, lbl in enumerate(uniq_labels)}

        # Leave-one-out / stratified fold honest evaluation
        cm = np.zeros((len(uniq_labels), len(uniq_labels)), dtype=int)
        correct = 0
        for i in range(len(labels)):
            mask = np.ones(len(labels), dtype=bool)
            mask[i] = False
            y_sub = [labels[j] for j in range(len(labels)) if mask[j]]
            pred_lbl, _ = self._predict_matrix(X_z[i : i + 1], X_z[mask], y_sub, k=3)[0]
            cm[label_to_idx[labels[i]], label_to_idx[pred_lbl]] += 1
            if pred_lbl == labels[i]:
                correct += 1

        accuracy = round(correct / len(labels), 4)
        per_class = {}
        for idx, lbl in enumerate(uniq_labels):
            tp = int(cm[idx, idx])
            fp = int(cm[:, idx].sum() - tp)
            fn = int(cm[idx, :].sum() - tp)
            prec = round(tp / max(1, tp + fp), 3)
            rec = round(tp / max(1, tp + fn), 3)
            per_class[lbl] = {"precision": prec, "recall": rec, "support": int(cm[idx, :].sum())}

        self.version += 1
        self.labels = uniq_labels
        self.mean = mean
        self.std = std
        self.X_train = X_z
        self.y_train = list(labels)
        self.metrics = {
            "accuracy": accuracy,
            "sample_count": len(labels),
            "class_count": len(uniq_labels),
            "evaluation_method": "leave_one_out_cv",
            "per_class": per_class,
            "confusion_matrix": {"labels": uniq_labels, "matrix": cm.tolist()},
            "trained_at": int(time.time()),
        }
        self.save()
        return {"version": self.version, **self.metrics}

    def predict(self, feature_vec: List[float]) -> Optional[Tuple[str, float]]:
        if self.X_train is None or self.mean is None or self.std is None or not self.y_train:
            return None
        row = (np.asarray(feature_vec, dtype=np.float64) - self.mean) / self.std
        return self._predict_matrix(row.reshape(1, -1), self.X_train, self.y_train, k=5)[0]


@dataclass
class GestureSessionTracker:
    trajectory: Deque[Tuple[float, float, float]]
    recent_labels: Deque[str]
    last_trigger_ts: float = 0.0
    last_triggered_label: str = ""


class GestureEngine:
    """Real-time gesture classification with dynamic trajectories, custom ML override, smoothing & debounce."""

    def __init__(self) -> None:
        self.custom_model = CustomGestureModel()
        self._sessions: Dict[str, GestureSessionTracker] = {}

    def _tracker(self, session_id: str) -> GestureSessionTracker:
        tr = self._sessions.get(session_id)
        if tr is None:
            tr = GestureSessionTracker(trajectory=deque(maxlen=16), recent_labels=deque(maxlen=5))
            self._sessions[session_id] = tr
        return tr

    def _detect_dynamic_trajectory(self, tracker: GestureSessionTracker) -> Optional[Tuple[str, float]]:
        pts = list(tracker.trajectory)
        if len(pts) < 6:
            return None
        recent = [p for p in pts if pts[-1][2] - p[2] <= 1.2]
        if len(recent) < 5:
            return None
        dx = recent[-1][0] - recent[0][0]
        dy = recent[-1][1] - recent[0][1]
        if abs(dx) > 0.22 and abs(dx) > abs(dy) * 1.6:
            return ("right_swipe" if dx > 0 else "left_swipe"), min(0.95, 0.72 + abs(dx))

        # Circular motion check around centroid
        xs = np.array([p[0] for p in recent])
        ys = np.array([p[1] for p in recent])
        cx, cy = float(xs.mean()), float(ys.mean())
        radii = np.hypot(xs - cx, ys - cy)
        if float(radii.mean()) > 0.04 and len(recent) >= 8:
            angles = np.unwrap(np.arctan2(ys - cy, xs - cx))
            sweep = abs(float(angles[-1] - angles[0]))
            if sweep >= math.radians(240):
                return "circular_movement", round(min(0.94, sweep / (2 * math.pi)), 3)
        return None

    def classify(
        self,
        *,
        session_id: str,
        landmarks: List[List[float]],
        debounce_seconds: float = 1.1,
        min_confidence: float = 0.65,
    ) -> Dict[str, Any]:
        now = time.monotonic()
        features = extract_landmark_features(landmarks)
        tracker = self._tracker(session_id)
        idx_tip = landmarks[INDEX_TIP]
        tracker.trajectory.append((float(idx_tip[0]), float(idx_tip[1]), now))

        # 1. Dynamic motion check
        dyn = self._detect_dynamic_trajectory(tracker)
        if dyn is not None:
            label, conf = dyn
            source = "trajectory_kinematic"
            meta: Dict[str, Any] = {"cursor": [round(float(idx_tip[0]), 4), round(float(idx_tip[1]), 4)]}
        else:
            # 2. Custom trained classifier if confident, else built-in kinematic rules
            builtin_lbl, builtin_conf, meta = classify_builtin_static(landmarks)
            custom_pred = self.custom_model.predict(features)
            if custom_pred and custom_pred[1] >= max(0.74, builtin_conf):
                label, conf = custom_pred
                source = f"custom_knn_v{self.custom_model.version}"
            else:
                label, conf = builtin_lbl, builtin_conf
                source = "builtin_kinematic"

        tracker.recent_labels.append(label)
        smoothed_label, count = Counter(tracker.recent_labels).most_common(1)[0]
        is_stable = count >= 2 or source == "trajectory_kinematic"

        debounced_trigger = False
        if (
            smoothed_label != "unclassified"
            and conf >= min_confidence
            and is_stable
            and (now - tracker.last_trigger_ts >= debounce_seconds or smoothed_label != tracker.last_triggered_label)
        ):
            debounced_trigger = True
            tracker.last_trigger_ts = now
            tracker.last_triggered_label = smoothed_label
            if source == "trajectory_kinematic":
                tracker.trajectory.clear()

        return {
            "gesture": smoothed_label,
            "raw_gesture": label,
            "confidence": conf,
            "source": source,
            "stable": is_stable,
            "triggered": debounced_trigger,
            "cursor": meta.get("cursor", [0.5, 0.5]),
            "features": features,
            "meta": meta,
        }


gesture_engine = GestureEngine()
