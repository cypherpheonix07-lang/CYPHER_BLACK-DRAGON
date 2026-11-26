"""Real Windows/Host hardware telemetry collector using psutil (no fake sensor numbers)."""

from __future__ import annotations

import platform
import time
from typing import Any, Dict, List, Optional

import psutil


class TelemetryCollector:
    """Samples real CPU, RAM, fixed/removable disks, network rates, battery, and processes."""

    def __init__(self) -> None:
        self._last_net = psutil.net_io_counters()
        self._last_net_ts = time.monotonic()
        # Prime cpu_percent non-blocking baseline
        psutil.cpu_percent(interval=None, percpu=True)

    def collect(self) -> Dict[str, Any]:
        now_ts = time.monotonic()
        dt = max(0.1, now_ts - self._last_net_ts)
        net = psutil.net_io_counters()
        dl_bps = max(0.0, (net.bytes_recv - self._last_net.bytes_recv) / dt)
        ul_bps = max(0.0, (net.bytes_sent - self._last_net.bytes_sent) / dt)
        self._last_net = net
        self._last_net_ts = now_ts

        per_core = psutil.cpu_percent(interval=None, percpu=True)
        cpu_total = round(sum(per_core) / max(1, len(per_core)), 1)
        freq = psutil.cpu_freq()
        vm = psutil.virtual_memory()

        fixed_disks: List[Dict[str, Any]] = []
        removable_drives: List[Dict[str, Any]] = []
        for part in psutil.disk_partitions(all=False):
            opts = (part.opts or "").lower()
            is_removable = "removable" in opts or "cdrom" in opts
            entry: Dict[str, Any] = {
                "device": part.device,
                "mountpoint": part.mountpoint,
                "fstype": part.fstype or "unknown",
                "removable": is_removable,
            }
            try:
                usage = psutil.disk_usage(part.mountpoint)
                entry.update(
                    {
                        "status": "mounted",
                        "total_gb": round(usage.total / (1024**3), 2),
                        "used_gb": round(usage.used / (1024**3), 2),
                        "free_gb": round(usage.free / (1024**3), 2),
                        "percent": round(usage.percent, 1),
                    }
                )
            except (PermissionError, OSError):
                entry.update(
                    {
                        "status": "unready_or_removed",
                        "total_gb": 0.0,
                        "used_gb": 0.0,
                        "free_gb": 0.0,
                        "percent": 0.0,
                    }
                )
            if is_removable:
                removable_drives.append(entry)
            else:
                fixed_disks.append(entry)

        battery_info: Optional[Dict[str, Any]] = None
        try:
            batt = psutil.sensors_battery()
            if batt is not None:
                battery_info = {
                    "percent": round(batt.percent, 1),
                    "power_plugged": bool(batt.power_plugged),
                    "secsleft": batt.secsleft if batt.secsleft >= 0 else None,
                }
        except Exception:
            battery_info = None

        temps: Optional[float] = None
        if hasattr(psutil, "sensors_temperatures"):
            try:
                t_map = psutil.sensors_temperatures()
                if t_map:
                    first_list: List[Any] = next(iter(t_map.values()), [])
                    if first_list:
                        temps = round(float(first_list[0].current), 1)
            except Exception:
                temps = None

        top_procs: List[Dict[str, Any]] = []
        try:
            procs = []
            for p in psutil.process_iter(["pid", "name", "memory_info"]):
                info = p.info
                mem_mb = (info["memory_info"].rss / (1024**2)) if info.get("memory_info") else 0.0
                procs.append({"pid": info["pid"], "name": info["name"] or "unknown", "memory_mb": round(mem_mb, 1)})
            procs.sort(key=lambda x: x["memory_mb"], reverse=True)
            top_procs = procs[:6]
        except Exception:
            top_procs = []

        uptime_sec = max(0, int(time.time() - psutil.boot_time()))
        return {
            "timestamp": int(time.time()),
            "hostname": platform.node(),
            "os": f"{platform.system()} {platform.release()}",
            "arch": platform.machine(),
            "uptime_seconds": uptime_sec,
            "cpu": {
                "percent": cpu_total,
                "per_core": per_core,
                "core_count": psutil.cpu_count(logical=True) or len(per_core),
                "freq_mhz": round(freq.current, 0) if freq else None,
                "temp_c": temps,
            },
            "memory": {
                "percent": round(vm.percent, 1),
                "used_gb": round(vm.used / (1024**3), 2),
                "total_gb": round(vm.total / (1024**3), 2),
                "available_gb": round(vm.available / (1024**3), 2),
            },
            "network": {
                "download_kbps": round(dl_bps / 1024.0, 2),
                "upload_kbps": round(ul_bps / 1024.0, 2),
                "bytes_recv_mb": round(net.bytes_recv / (1024**2), 2),
                "bytes_sent_mb": round(net.bytes_sent / (1024**2), 2),
            },
            "disks": fixed_disks,
            "removable_drives": removable_drives,
            "battery": battery_info,
            "top_processes": top_procs,
        }


telemetry_collector = TelemetryCollector()
