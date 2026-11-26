"""Voice & natural-language command intent parser with permission metadata."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Dict, List


@dataclass
class IntentPlan:
    intent: str
    confidence: float
    target_agent: str
    action: str
    params: Dict[str, Any] = field(default_factory=dict)
    requires_confirmation: bool = False
    permission_scope: str = "read"
    route_module: str | None = None
    explanation: str = ""


MODULE_KEYWORDS: Dict[str, tuple[str, List[str]]] = {
    "command-centre": ("Command Centre", ["command centre", "command center", "home", "dashboard", "hud"]),
    "ai-assistant": ("AI Assistant", ["assistant", "chat"]),
    "ai-models": ("AI Model Control", ["model control", "models", "providers"]),
    "agents": ("Agent Command", ["agents", "agent command"]),
    "voice": ("Voice Intelligence", ["voice", "speech"]),
    "gestures": ("Gesture Intelligence", ["gesture", "gestures", "motion"]),
    "face-recognition": ("Face Recognition", ["face recognition", "face enroll", "biometrics"]),
    "security": ("Security Sentinel", ["security", "sentinel", "audit"]),
    "devices": ("Device Ecosystem", ["devices", "device ecosystem"]),
    "smart-home": ("Smart Home", ["smart home", "lights", "thermostat"]),
    "gmail": ("Gmail Command", ["gmail", "email", "emails", "inbox"]),
    "calendar": ("Calendar Command", ["calendar", "meetings", "schedule"]),
    "integrations": ("Digital Integrations", ["integrations", "connectors"]),
    "automation": ("Automation Studio", ["automation", "workflows"]),
    "memory": ("Personal Memory", ["memory", "memories"]),
    "files": ("File Intelligence", ["files", "workspace", "development workspace"]),
    "browser": ("Browser Control", ["browser"]),
    "activity": ("Activity Timeline", ["activity", "timeline"]),
    "analytics": ("Analytics & Diagnostics", ["analytics", "diagnostics"]),
    "settings": ("Settings & Administration", ["settings", "preferences"]),
}


def parse_voice_intent(transcript: str) -> IntentPlan:
    """Classify spoken or typed command into a structured permission-checked IntentPlan."""
    cleaned = re.sub(r"^(hey\s+aether|aether)[,\s]+", "", transcript.strip(), flags=re.IGNORECASE)
    low = cleaned.lower()

    if not low:
        return IntentPlan(
            intent="empty",
            confidence=0.0,
            target_agent="personal_assistant",
            action="noop",
            explanation="Empty voice input.",
        )

    # 1. Immediate security lock
    if any(k in low for k in ("lock the system", "lock aether", "lock system", "emergency lockdown", "lock immediately")):
        is_emergency = "emergency" in low or "lockdown" in low
        return IntentPlan(
            intent="sentinel_lock",
            confidence=0.98,
            target_agent="security_agent",
            action="emergency_lockdown" if is_emergency else "lock_session",
            params={"reason": "Voice security lock command"},
            requires_confirmation=is_emergency,
            permission_scope="security_control",
            explanation="Locks the active AETHER backend session immediately.",
        )

    # 2. Gesture mode activation/deactivation
    if "gesture" in low and any(w in low for w in ("enable", "start", "activate", "open", "turn on")):
        return IntentPlan(
            intent="enable_gestures",
            confidence=0.95,
            target_agent="personal_assistant",
            action="navigate_and_enable_gestures",
            params={"module": "gestures", "enabled": True},
            route_module="gestures",
            permission_scope="ui_control",
            explanation="Opens Gesture Intelligence and activates tracking mode.",
        )

    # 3. Device controls (lights, plugs, thermostat, night mode, online devices)
    if any(w in low for w in ("light", "lights", "plug", "plugs", "thermostat", "temperature", "night mode", "online devices")):
        if "online devices" in low or ("show" in low and "device" in low):
            return IntentPlan(
                intent="device_list",
                confidence=0.93,
                target_agent="device_agent",
                action="list_online_devices",
                route_module="devices",
                permission_scope="device_read",
                explanation="Lists all online registered devices and connection statuses.",
            )
        if "night mode" in low:
            return IntentPlan(
                intent="device_night_mode",
                confidence=0.94,
                target_agent="device_agent",
                action="activate_night_mode",
                params={"command": "activate_night_mode"},
                requires_confirmation=True,
                permission_scope="device_control",
                explanation="Activates night mode across authorized devices (confirmation gated).",
            )
        temp_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:degrees|°|c\b)?", low)
        if ("temperature" in low or "thermostat" in low) and temp_match:
            target_c = float(temp_match.group(1))
            return IntentPlan(
                intent="device_thermostat",
                confidence=0.93,
                target_agent="device_agent",
                action="set_temperature",
                params={"target_c": target_c},
                requires_confirmation=False,
                permission_scope="device_control",
                explanation=f"Sets target thermostat temperature to {target_c}°C.",
            )
        turn_on = any(w in low for w in ("turn on", "switch on", "enable"))
        turn_off = any(w in low for w in ("turn off", "switch off", "disable"))
        if turn_on or turn_off:
            desired = "on" if turn_on else "off"
            target_room = "living room" if "living" in low else ("bedroom" if "bedroom" in low else "all")
            target_cat = "plug" if "plug" in low else "light"
            return IntentPlan(
                intent="device_power",
                confidence=0.92,
                target_agent="device_agent",
                action="toggle_devices",
                params={"power": desired, "room": target_room, "category": target_cat},
                requires_confirmation=("all" in low and target_cat == "plug"),
                permission_scope="device_control",
                explanation=f"Sets {target_room} {target_cat}(s) to {desired}.",
            )

    # 4. Gmail operations
    if any(w in low for w in ("email", "emails", "gmail", "inbox", "unread")):
        return IntentPlan(
            intent="gmail_summary",
            confidence=0.91,
            target_agent="email_agent",
            action="summarize_unread_emails",
            route_module="gmail",
            permission_scope="gmail_read",
            explanation="Queries Gmail connector for unread messages (or displays OAuth setup state).",
        )

    # 5. Calendar operations
    if any(w in low for w in ("schedule", "meeting", "meetings", "calendar")):
        if any(w in low for w in ("schedule", "create", "book", "add")):
            return IntentPlan(
                intent="calendar_create",
                confidence=0.90,
                target_agent="calendar_agent",
                action="schedule_event",
                params={"raw_request": cleaned},
                requires_confirmation=True,
                route_module="calendar",
                permission_scope="calendar_write",
                explanation="Prepares a calendar event from your request (requires approval before write).",
            )
        return IntentPlan(
            intent="calendar_read",
            confidence=0.92,
            target_agent="calendar_agent",
            action="list_upcoming_events",
            route_module="calendar",
            permission_scope="calendar_read",
            explanation="Retrieves upcoming Google Calendar events.",
        )

    # 6. Daily briefing / activity summary
    if any(w in low for w in ("morning briefing", "daily briefing", "today's activities", "summarize today")):
        return IntentPlan(
            intent="daily_briefing",
            confidence=0.93,
            target_agent="personal_assistant",
            action="generate_daily_briefing",
            permission_scope="read",
            explanation="Generates a briefing combining system telemetry, security events, schedule, and memory.",
        )

    # 7. Launch specialized AI agent
    if "research agent" in low:
        return IntentPlan(
            intent="agent_launch",
            confidence=0.94,
            target_agent="research_agent",
            action="open_agent",
            params={"agent_slug": "research_agent"},
            route_module="agents",
            permission_scope="agent_run",
            explanation="Dispatches Research Agent.",
        )

    # 8. Open / navigate module
    if any(w in low for w in ("open ", "go to ", "show ", "navigate to ")):
        for slug, (_title, keywords) in MODULE_KEYWORDS.items():
            if any(k in low for k in keywords):
                return IntentPlan(
                    intent="navigate",
                    confidence=0.90,
                    target_agent="personal_assistant",
                    action="navigate",
                    params={"module": slug},
                    route_module=slug,
                    permission_scope="ui_control",
                    explanation=f"Navigates HUD to {slug}.",
                )

    # 9. Fallback: conversational AI orchestration
    return IntentPlan(
        intent="ai_conversation",
        confidence=0.78,
        target_agent="personal_assistant",
        action="chat",
        params={"prompt": cleaned},
        permission_scope="ai_chat",
        explanation="Routes query through AETHER Intelligence orchestrator.",
    )
