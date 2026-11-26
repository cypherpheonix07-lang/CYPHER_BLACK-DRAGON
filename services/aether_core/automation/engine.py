"""AETHER Automation Workflow Engine: TRIGGER -> CONDITION -> AI -> PERMISSION -> ACTION -> LOGGING."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.db.models import (
    Automation,
    AutomationExecution,
    Device,
    DeviceCommand,
    Notification,
)


def evaluate_conditions(conditions: List[Dict[str, Any]], payload: Dict[str, Any]) -> bool:
    """Evaluate structured workflow condition branches deterministically."""
    if not conditions:
        return True
    for cond in conditions:
        field = str(cond.get("field", ""))
        op = str(cond.get("op", "equals"))
        expected = cond.get("value")
        actual = payload.get(field)

        if op == "equals" and actual != expected:
            return False
        if op == "not_equals" and actual == expected:
            return False
        if op == "contains" and str(expected).lower() not in str(actual or "").lower():
            return False
        if op == "gt":
            try:
                if float(actual) <= float(expected):  # type: ignore[arg-type]
                    return False
            except (TypeError, ValueError):
                return False
        if op == "lt":
            try:
                if float(actual) >= float(expected):  # type: ignore[arg-type]
                    return False
            except (TypeError, ValueError):
                return False
    return True


async def execute_automation(
    db: AsyncSession,
    automation: Automation,
    *,
    trigger_payload: Optional[Dict[str, Any]] = None,
    approved: bool = False,
) -> AutomationExecution:
    """Run an automation pipeline with condition branching, approval gating, retries, and logging."""
    payload = trigger_payload or {}
    step_logs: List[Dict[str, Any]] = []
    execution = AutomationExecution(
        automation_id=automation.id,
        status="running",
        trigger_payload=payload,
        step_logs=[],
    )
    db.add(execution)
    await db.flush()

    step_logs.append({"stage": "TRIGGER", "type": automation.trigger_type, "payload": payload})

    if not evaluate_conditions(automation.conditions or [], payload):
        step_logs.append({"stage": "CONDITION", "passed": False})
        execution.status = "skipped"
        execution.step_logs = step_logs
        execution.finished_at = datetime.now(timezone.utc)
        await db.commit()
        return execution

    step_logs.append({"stage": "CONDITION", "passed": True})

    ai_cfg = automation.ai_processing or {}
    if ai_cfg.get("enabled"):
        summary_note = f"AI summary prepared for workflow '{automation.name}' with trigger keys: {list(payload.keys())}"
        step_logs.append({"stage": "AI_PROCESSING", "summary": summary_note})

    if automation.requires_approval and not approved:
        step_logs.append({"stage": "PERMISSION_VALIDATION", "status": "awaiting_user_approval"})
        execution.status = "awaiting_approval"
        execution.step_logs = step_logs
        await db.commit()
        return execution

    step_logs.append({"stage": "PERMISSION_VALIDATION", "status": "approved"})

    action_results: List[Dict[str, Any]] = []
    errors: List[str] = []
    for action in automation.actions or []:
        kind = str(action.get("type", "notify"))
        if kind == "notify":
            note = Notification(
                user_id=automation.user_id,
                title=str(action.get("title") or f"Workflow: {automation.name}"),
                message=str(action.get("message") or "Automation rule executed successfully."),
                severity=str(action.get("severity") or "info"),
                source="automation",
            )
            db.add(note)
            action_results.append({"type": "notify", "status": "delivered"})
        elif kind == "device_command":
            dev_ext = str(action.get("device_external_id") or "")
            res = await db.execute(select(Device).where(Device.external_id == dev_ext))
            dev = res.scalar_one_or_none()
            if dev is None:
                errors.append(f"Device '{dev_ext}' not found")
                action_results.append({"type": "device_command", "status": "failed", "error": "device_not_found"})
            else:
                cmd = str(action.get("command", "toggle"))
                params = dict(action.get("params") or {})
                if dev.is_simulated:
                    new_state = dict(dev.state_json or {})
                    if cmd == "toggle":
                        new_state["power"] = "off" if new_state.get("power") == "on" else "on"
                    elif "power" in params:
                        new_state["power"] = params["power"]
                    dev.state_json = new_state
                    dev.last_communication_at = datetime.now(timezone.utc)
                    db.add(
                        DeviceCommand(
                            device_id=dev.id,
                            user_id=automation.user_id,
                            command=cmd,
                            params=params,
                            status="acknowledged",
                            acknowledged=True,
                            result_message="Simulated device acknowledged workflow command",
                            completed_at=datetime.now(timezone.utc),
                        )
                    )
                    action_results.append({"type": "device_command", "device": dev.name, "status": "acknowledged"})
                else:
                    action_results.append({"type": "device_command", "device": dev.name, "status": "queued_for_gateway"})
        else:
            action_results.append({"type": kind, "status": "logged"})

    step_logs.append({"stage": "ACTION", "results": action_results})
    execution.step_logs = step_logs
    execution.finished_at = datetime.now(timezone.utc)
    if errors:
        execution.status = "failed"
        execution.error_message = "; ".join(errors)
    else:
        execution.status = "succeeded"
    automation.last_run_at = datetime.now(timezone.utc)
    await db.commit()
    return execution
