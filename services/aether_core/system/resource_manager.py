"""Adaptive Resource Manager: monitors RAM/CPU/ONNX providers and throttles heavy local workloads."""

from __future__ import annotations

import platform
from dataclasses import dataclass
from typing import Any, Dict, List

import psutil


@dataclass
class ResourceRecommendation:
    quality_mode: str  # performance | balanced | conservation
    whisper_model_tier: str  # small | base | tiny | disabled_low_ram
    vision_target_fps: int
    allow_concurrent_local_llm: bool
    onnx_providers: List[str]
    cuda_available: bool
    directml_available: bool
    ram_total_gb: float
    ram_available_gb: float
    cpu_percent: float
    cpu_cores: int
    warnings: List[str]

    def to_dict(self) -> Dict[str, Any]:
        return {
            "quality_mode": self.quality_mode,
            "whisper_model_tier": self.whisper_model_tier,
            "vision_target_fps": self.vision_target_fps,
            "allow_concurrent_local_llm": self.allow_concurrent_local_llm,
            "onnx_providers": self.onnx_providers,
            "cuda_available": self.cuda_available,
            "directml_available": self.directml_available,
            "ram_total_gb": self.ram_total_gb,
            "ram_available_gb": self.ram_available_gb,
            "cpu_percent": self.cpu_percent,
            "cpu_cores": self.cpu_cores,
            "warnings": self.warnings,
            "platform": platform.platform(),
        }


class AdaptiveResourceManager:
    """Monitors host hardware headroom before scheduling CV, STT, and local AI tasks."""

    def __init__(self) -> None:
        self._onnx_providers_cache: List[str] | None = None

    def detect_onnx_providers(self) -> List[str]:
        if self._onnx_providers_cache is not None:
            return self._onnx_providers_cache
        try:
            import onnxruntime as ort

            self._onnx_providers_cache = list(ort.get_available_providers())
        except Exception:
            self._onnx_providers_cache = ["CPUExecutionProvider (onnxruntime unavailable)"]
        return self._onnx_providers_cache

    def evaluate(self) -> ResourceRecommendation:
        vm = psutil.virtual_memory()
        avail_gb = round(vm.available / (1024**3), 2)
        total_gb = round(vm.total / (1024**3), 2)
        cpu_pct = round(float(psutil.cpu_percent(interval=None)), 1)
        cores = psutil.cpu_count(logical=True) or 4
        providers = self.detect_onnx_providers()
        cuda_ok = any("CUDA" in p for p in providers)
        dml_ok = any("Dml" in p for p in providers)

        warnings: List[str] = []
        if avail_gb < 1.2:
            quality_mode = "conservation"
            whisper_tier = "disabled_low_ram"
            vision_fps = 4
            allow_local_llm = False
            warnings.append(
                f"Low available RAM ({avail_gb} GB): pausing heavy local Whisper/Ollama models; using lightweight NLU & low-FPS CV."
            )
        elif avail_gb < 2.5 or cpu_pct > 75.0:
            quality_mode = "balanced"
            whisper_tier = "tiny"
            vision_fps = 8
            allow_local_llm = False
            warnings.append(f"Moderate headroom ({avail_gb} GB free): capping vision at 8 FPS and Whisper at 'tiny'.")
        elif avail_gb < 4.5:
            quality_mode = "balanced"
            whisper_tier = "base"
            vision_fps = 12
            allow_local_llm = True
        else:
            quality_mode = "performance"
            whisper_tier = "small"
            vision_fps = 15
            allow_local_llm = True

        return ResourceRecommendation(
            quality_mode=quality_mode,
            whisper_model_tier=whisper_tier,
            vision_target_fps=vision_fps,
            allow_concurrent_local_llm=allow_local_llm,
            onnx_providers=providers,
            cuda_available=cuda_ok,
            directml_available=dml_ok,
            ram_total_gb=total_gb,
            ram_available_gb=avail_gb,
            cpu_percent=cpu_pct,
            cpu_cores=cores,
            warnings=warnings,
        )


resource_manager = AdaptiveResourceManager()
