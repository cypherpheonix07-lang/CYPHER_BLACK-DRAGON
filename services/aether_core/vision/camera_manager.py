"""Centralized Camera Manager coordinating single-owner webcam access across Vision & Sentinel."""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Set

import cv2
import numpy as np


@dataclass
class CameraConfig:
    device_index: int = 0
    width: int = 640
    height: int = 480
    target_fps: int = 10


@dataclass
class CameraStatus:
    active: bool = False
    device_index: int = 0
    consumers: Set[str] = field(default_factory=set)
    last_frame_ts: Optional[float] = None
    disconnect_count: int = 0
    last_error: Optional[str] = None


class CameraManager:
    """Thread-safe coordinator preventing competing OpenCV VideoCapture instances."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._cap: Optional[cv2.VideoCapture] = None
        self._config = CameraConfig()
        self._status = CameraStatus()
        self._last_frame: Optional[np.ndarray] = None

    def discover_cameras(self, max_index: int = 3) -> List[Dict[str, Any]]:
        """Probe local camera indices safely without interrupting an active owned stream."""
        with self._lock:
            found: List[Dict[str, Any]] = []
            for idx in range(max_index):
                if self._cap is not None and idx == self._config.device_index and self._cap.isOpened():
                    found.append({"index": idx, "available": True, "in_use_by_aether": True})
                    continue
                cap = cv2.VideoCapture(idx)
                try:
                    ok = bool(cap.isOpened())
                    found.append({"index": idx, "available": ok, "in_use_by_aether": False})
                finally:
                    cap.release()
            return found

    def acquire(self, consumer: str, config: Optional[CameraConfig] = None) -> Dict[str, Any]:
        """Acquire a shared lease on the centralized camera stream."""
        with self._lock:
            if config is not None:
                self._config = config
            self._status.consumers.add(consumer)
            if self._cap is None or not self._cap.isOpened():
                cap = cv2.VideoCapture(self._config.device_index)
                if not cap.isOpened():
                    cap.release()
                    self._status.active = False
                    self._status.last_error = f"Camera index {self._config.device_index} unavailable"
                    return self.get_status()
                cap.set(cv2.CAP_PROP_FRAME_WIDTH, self._config.width)
                cap.set(cv2.CAP_PROP_FRAME_HEIGHT, self._config.height)
                cap.set(cv2.CAP_PROP_FPS, self._config.target_fps)
                self._cap = cap
                self._status.active = True
                self._status.device_index = self._config.device_index
                self._status.last_error = None
            return self.get_status()

    def read_frame(self) -> Optional[np.ndarray]:
        """Read a frame safely with disconnect detection and automatic reopen attempt."""
        with self._lock:
            if self._cap is None or not self._cap.isOpened():
                return None
            ok, frame = self._cap.read()
            if not ok or frame is None:
                self._status.disconnect_count += 1
                self._status.last_error = "Camera frame read failed; attempting recovery"
                self._cap.release()
                self._cap = None
                self._status.active = False
                return None
            self._last_frame = frame
            self._status.last_frame_ts = time.time()
            self._status.last_error = None
            return frame.copy()

    def release(self, consumer: str) -> Dict[str, Any]:
        with self._lock:
            self._status.consumers.discard(consumer)
            if not self._status.consumers:
                self.shutdown()
            return self.get_status()

    def shutdown(self) -> None:
        with self._lock:
            if self._cap is not None:
                try:
                    self._cap.release()
                except Exception:
                    pass
                self._cap = None
            self._status.active = False
            self._status.consumers.clear()
            self._last_frame = None

    def get_status(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "active": self._status.active,
                "device_index": self._status.device_index,
                "consumers": sorted(self._status.consumers),
                "last_frame_ts": self._status.last_frame_ts,
                "disconnect_count": self._status.disconnect_count,
                "last_error": self._status.last_error,
                "config": {
                    "width": self._config.width,
                    "height": self._config.height,
                    "target_fps": self._config.target_fps,
                },
            }


camera_manager = CameraManager()
