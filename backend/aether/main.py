"""Canonical FastAPI entry point (`backend/aether/main.py`) with desktop companion runner."""

from __future__ import annotations

import argparse
import threading
import time

import uvicorn

from services.aether_core.app import app, create_app
from services.aether_core.companion.desktop_launcher import (
    launch_desktop_window,
    start_companion_thread,
)
from services.aether_core.config import get_settings

__all__ = ["app", "create_app", "main"]


def main() -> None:
    parser = argparse.ArgumentParser(description="AETHER Python-First FastAPI Backend & Desktop Launcher")
    parser.add_argument("--open-desktop", action="store_true", help="Open Edge WebView2 window")
    parser.add_argument("--no-companion", action="store_true", help="Skip companion thread")
    args = parser.parse_args()

    cfg = get_settings()
    if not args.no_companion:
        start_companion_thread()
    if args.open_desktop:
        def _open() -> None:
            time.sleep(1.5)
            launch_desktop_window(f"http://{cfg.aether_host}:{cfg.aether_port}")

        threading.Thread(target=_open, daemon=True).start()

    uvicorn.run(
        "backend.aether.main:app",
        host=cfg.aether_host,
        port=cfg.aether_port,
        log_level="info",
    )


if __name__ == "__main__":
    main()
