"""AETHER command-line interface."""

from __future__ import annotations

import argparse
import threading
import time

import uvicorn

from services.aether_core.companion.desktop_launcher import launch_desktop_window, start_companion_thread
from services.aether_core.config import get_settings


def main() -> None:
    parser = argparse.ArgumentParser(description="AETHER Local-First Multimodal Command Environment")
    sub = parser.add_subparsers(dest="command")

    serve_p = sub.add_parser("serve", help="Start AETHER backend, companion, and optional desktop window")
    serve_p.add_argument("--open-desktop", action="store_true", help="Launch Edge WebView2 app window")
    serve_p.add_argument("--with-companion", action="store_true", default=True, help="Start companion service on 127.0.0.1:8421")

    args = parser.parse_args()
    cfg = get_settings()

    if args.command in (None, "serve"):
        if getattr(args, "with_companion", True):
            start_companion_thread()
        if getattr(args, "open_desktop", False):
            def _delayed_open() -> None:
                time.sleep(1.6)
                launch_desktop_window(f"http://{cfg.aether_host}:{cfg.aether_port}")

            threading.Thread(target=_delayed_open, daemon=True).start()
        uvicorn.run("services.aether_core.app:app", host=cfg.aether_host, port=cfg.aether_port, log_level="info")


if __name__ == "__main__":
    main()
