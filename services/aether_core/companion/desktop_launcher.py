"""Native Windows Edge/WebView2 desktop launcher & local companion runner."""

from __future__ import annotations

import shutil
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path
from typing import Optional

import uvicorn

from services.aether_core.companion.server import create_companion_app
from services.aether_core.config import get_settings


EDGE_CANDIDATES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]


def find_edge_executable() -> Optional[str]:
    for cand in EDGE_CANDIDATES:
        if Path(cand).exists():
            return cand
    return shutil.which("msedge")


def launch_desktop_window(url: str) -> bool:
    """Open AETHER in a frameless Edge WebView app window if Edge exists, else default browser."""
    edge = find_edge_executable()
    if edge and sys.platform == "win32":
        subprocess.Popen(
            [
                edge,
                f"--app={url}",
                "--window-size=1480,920",
                "--disable-features=msEdgeSidebarV2",
            ],
            shell=False,
        )
        return True
    return webbrowser.open(url)


def start_companion_thread() -> threading.Thread:
    settings = get_settings()
    comp_app = create_companion_app(settings)

    def _run() -> None:
        uvicorn.run(
            comp_app,
            host=settings.companion_host,
            port=settings.companion_port,
            log_level="warning",
        )

    th = threading.Thread(target=_run, daemon=True, name="aether-companion")
    th.start()
    return th


if __name__ == "__main__":
    cfg = get_settings()
    start_companion_thread()
    time.sleep(0.6)
    launch_desktop_window(f"http://{cfg.aether_host}:{cfg.aether_port}")
    uvicorn.run("services.aether_core.app:app", host=cfg.aether_host, port=cfg.aether_port, log_level="info")
