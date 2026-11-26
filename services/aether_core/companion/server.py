"""Windows Local Companion restricted tool registry & paired loopback HTTP server."""

from __future__ import annotations

import ctypes
import os
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from services.aether_core.companion.telemetry import telemetry_collector
from services.aether_core.config import Settings, get_settings
from services.aether_core.crypto import TokenService


@dataclass(frozen=True)
class ToolDefinition:
    tool_id: str
    description: str
    permission_level: str  # read | control | critical
    requires_confirmation: bool
    input_schema: Dict[str, Any]


RESTRICTED_TOOL_REGISTRY: List[ToolDefinition] = [
    ToolDefinition(
        tool_id="system_telemetry",
        description="Read real-time CPU, RAM, disk, USB drive, network, and battery telemetry.",
        permission_level="read",
        requires_confirmation=False,
        input_schema={"type": "object", "properties": {}},
    ),
    ToolDefinition(
        tool_id="list_workspace_files",
        description="List files strictly within configured allowed workspace roots.",
        permission_level="read",
        requires_confirmation=False,
        input_schema={"type": "object", "properties": {"relative_path": {"type": "string"}}},
    ),
    ToolDefinition(
        tool_id="read_workspace_file",
        description="Read up to 32KB of a UTF-8 text file within allowed workspace roots.",
        permission_level="read",
        requires_confirmation=False,
        input_schema={"type": "object", "required": ["relative_path"], "properties": {"relative_path": {"type": "string"}}},
    ),
    ToolDefinition(
        tool_id="media_control",
        description="Trigger safe Windows media keys (play_pause, next, prev, mute).",
        permission_level="control",
        requires_confirmation=True,
        input_schema={"type": "object", "required": ["action"], "properties": {"action": {"type": "string", "enum": ["play_pause", "next", "prev", "mute"]}}},
    ),
    ToolDefinition(
        tool_id="open_approved_app",
        description="Launch only explicitly allowlisted local tools (notepad, calc) without shell expansion.",
        permission_level="control",
        requires_confirmation=True,
        input_schema={"type": "object", "required": ["app_id"], "properties": {"app_id": {"type": "string", "enum": ["notepad", "calc"]}}},
    ),
    ToolDefinition(
        tool_id="lock_workstation",
        description="Lock Windows desktop workstation via User32 LockWorkStation (requires opt-in & confirmation).",
        permission_level="critical",
        requires_confirmation=True,
        input_schema={"type": "object", "properties": {}},
    ),
]

TOOL_BY_ID = {t.tool_id: t for t in RESTRICTED_TOOL_REGISTRY}


def _resolve_safe_path(relative_path: str, allowed_roots: List[Path]) -> Path:
    root = allowed_roots[0]
    cleaned = relative_path.strip().lstrip("/\\")
    candidate = (root / cleaned).resolve()
    if not any(candidate == r or r in candidate.parents for r in allowed_roots):
        raise PermissionError("Path traversal outside allowed workspace roots is forbidden.")
    return candidate


def execute_restricted_tool(
    tool_id: str,
    params: Dict[str, Any],
    *,
    confirmed: bool,
    settings: Settings,
) -> Dict[str, Any]:
    """Execute an explicitly allowlisted local tool with strict validation and no shell invocation."""
    tool = TOOL_BY_ID.get(tool_id)
    if tool is None:
        raise ValueError(f"Unknown or forbidden tool '{tool_id}'. Arbitrary commands are blocked.")

    if tool.requires_confirmation and not confirmed:
        return {
            "tool_id": tool_id,
            "status": "awaiting_confirmation",
            "requires_confirmation": True,
            "message": f"Tool '{tool_id}' requires explicit operator confirmation.",
        }

    if tool_id == "system_telemetry":
        return {"tool_id": tool_id, "status": "completed", "data": telemetry_collector.collect()}

    if tool_id == "list_workspace_files":
        rel = str(params.get("relative_path", ""))
        target = _resolve_safe_path(rel, settings.allowed_workspace_roots)
        if not target.exists() or not target.is_dir():
            raise FileNotFoundError(f"Directory not found: {rel or '.'}")
        skip = {".venv", "node_modules", ".git", "__pycache__", "dist"}
        entries = []
        for child in sorted(target.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower())):
            if child.name in skip:
                continue
            entries.append(
                {
                    "name": child.name,
                    "is_dir": child.is_dir(),
                    "size_bytes": 0 if child.is_dir() else child.stat().st_size,
                    "relative_path": str(child.relative_to(settings.allowed_workspace_roots[0])).replace("\\", "/"),
                }
            )
            if len(entries) >= 200:
                break
        return {"tool_id": tool_id, "status": "completed", "root": str(settings.allowed_workspace_roots[0]), "entries": entries}

    if tool_id == "read_workspace_file":
        rel = str(params.get("relative_path", ""))
        if not rel:
            raise ValueError("relative_path is required")
        target = _resolve_safe_path(rel, settings.allowed_workspace_roots)
        if not target.exists() or not target.is_file():
            raise FileNotFoundError(f"File not found: {rel}")
        raw = target.read_bytes()[:32768]
        return {
            "tool_id": tool_id,
            "status": "completed",
            "relative_path": rel,
            "size_bytes": target.stat().st_size,
            "content": raw.decode("utf-8", errors="replace"),
        }

    if tool_id == "media_control":
        action = str(params.get("action", "play_pause"))
        vk_map = {"play_pause": 0xB3, "next": 0xB0, "prev": 0xB1, "mute": 0xAD}
        vk = vk_map.get(action)
        if vk is None:
            raise ValueError(f"Unsupported media action: {action}")
        if sys.platform == "win32":
            ctypes.windll.user32.keybd_event(vk, 0, 0, 0)
            ctypes.windll.user32.keybd_event(vk, 0, 2, 0)
            return {"tool_id": tool_id, "status": "completed", "action": action}
        return {"tool_id": tool_id, "status": "unsupported_os", "action": action}

    if tool_id == "open_approved_app":
        app_id = str(params.get("app_id", ""))
        app_bins = {"notepad": "notepad.exe", "calc": "calc.exe"}
        exe = app_bins.get(app_id)
        if exe is None:
            raise ValueError(f"Application '{app_id}' is not in the companion allowlist.")
        if sys.platform == "win32":
            subprocess.Popen([exe], shell=False)
            return {"tool_id": tool_id, "status": "completed", "launched": exe}
        return {"tool_id": tool_id, "status": "unsupported_os", "app_id": app_id}

    if tool_id == "lock_workstation":
        if not settings.companion_allow_workstation_lock:
            raise PermissionError("Workstation lock is disabled by AETHER_COMPANION_ALLOW_WORKSTATION_LOCK policy.")
        if sys.platform == "win32":
            ok = bool(ctypes.windll.user32.LockWorkStation())
            return {"tool_id": tool_id, "status": "completed" if ok else "failed"}
        return {"tool_id": tool_id, "status": "unsupported_os"}

    raise ValueError(f"Unhandled tool: {tool_id}")


class CompanionToolRequest(BaseModel):
    tool_id: str
    params: Dict[str, Any] = {}
    confirmed: bool = False


def create_companion_app(settings: Optional[Settings] = None) -> FastAPI:
    """Create the isolated loopback Windows Companion FastAPI microservice (port 8421)."""
    cfg = settings or get_settings()
    token_svc = TokenService(cfg.jwt_secret, cfg.companion_secret)

    app = FastAPI(title="AETHER Windows Companion", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type", "X-Companion-Pair-Token"],
    )

    def _verify_companion(request: Request, x_companion_pair_token: Optional[str] = Header(default=None)) -> Dict[str, str]:
        origin = request.headers.get("origin")
        if origin and origin not in cfg.allowed_origins:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Disallowed Origin for local companion")
        if not x_companion_pair_token:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing pairing token")
        verified = token_svc.verify_companion_token(x_companion_pair_token)
        if not verified:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired pairing token")
        return verified

    @app.get("/health")
    def companion_health() -> Dict[str, Any]:
        return {"status": "online", "platform": sys.platform, "pid": os.getpid(), "loopback_only": True}

    @app.get("/tools")
    def list_tools(request: Request, x_companion_pair_token: Optional[str] = Header(default=None)) -> Dict[str, Any]:
        _verify_companion(request, x_companion_pair_token)
        return {"tools": [t.__dict__ for t in RESTRICTED_TOOL_REGISTRY]}

    @app.post("/execute")
    def run_tool(
        body: CompanionToolRequest,
        request: Request,
        x_companion_pair_token: Optional[str] = Header(default=None),
    ) -> Dict[str, Any]:
        _verify_companion(request, x_companion_pair_token)
        try:
            return execute_restricted_tool(body.tool_id, body.params, confirmed=body.confirmed, settings=cfg)
        except PermissionError as exc:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
        except (ValueError, FileNotFoundError) as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return app
