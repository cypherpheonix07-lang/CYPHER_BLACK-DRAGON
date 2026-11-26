"""ONNX Runtime execution provider detection & optimized CPU/GPU vision session wrapper."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np


class OnnxVisionSession:
    """Manages optional ONNX Runtime vision models with GPU-to-CPU fallback."""

    def __init__(self, model_path: Optional[Path] = None) -> None:
        self.model_path = model_path
        self.providers = self.available_providers()
        self.session = None
        self.load_error: Optional[str] = None
        if model_path and model_path.exists():
            self._load(model_path)

    @staticmethod
    def available_providers() -> List[str]:
        try:
            import onnxruntime as ort

            return list(ort.get_available_providers())
        except Exception:
            return ["CPUExecutionProvider"]

    def _load(self, path: Path) -> None:
        try:
            import onnxruntime as ort

            preferred = [
                p
                for p in ("CUDAExecutionProvider", "DmlExecutionProvider", "CPUExecutionProvider")
                if p in self.providers
            ] or ["CPUExecutionProvider"]
            self.session = ort.InferenceSession(str(path), providers=preferred)
        except Exception as exc:
            self.load_error = str(exc)
            self.session = None

    def infer(self, input_tensor: np.ndarray) -> Optional[List[np.ndarray]]:
        if self.session is None:
            return None
        inp_name = self.session.get_inputs()[0].name
        return self.session.run(None, {inp_name: input_tensor})

    def status(self) -> Dict[str, Any]:
        return {
            "onnxruntime_available": True,
            "providers": self.providers,
            "model_loaded": self.session is not None,
            "model_path": str(self.model_path) if self.model_path else None,
            "load_error": self.load_error,
        }
