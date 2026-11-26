"""Unified device gateway with Home Assistant REST, MQTT publish/ack, and labeled simulated sandbox."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from services.aether_core.config import Settings
from services.aether_core.db.models import Device, DeviceCommand, DeviceEvent, Integration


async def sync_home_assistant(
    db: AsyncSession,
    *,
    ha_url: str,
    ha_token: str,
) -> Dict[str, Any]:
    """Discover real Home Assistant entities via REST /api/states."""
    if not ha_url or not ha_token:
        raise ValueError("Home Assistant URL and long-lived access token are required.")

    headers = {"Authorization": f"Bearer {ha_token}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.get(f"{ha_url.rstrip('/')}/api/states", headers=headers)
        resp.raise_for_status()
        states: List[Dict[str, Any]] = resp.json()

    imported = 0
    for st in states[:100]:
        ent_id = str(st.get("entity_id", ""))
        domain = ent_id.split(".")[0] if "." in ent_id else ""
        if domain not in ("light", "switch", "climate", "sensor", "media_player", "fan"):
            continue
        cat_map = {"climate": "thermostat", "media_player": "media", "fan": "switch"}
        cat = cat_map.get(domain, domain)
        friendly = (st.get("attributes") or {}).get("friendly_name") or ent_id
        ext_id = f"ha:{ent_id}"
        res = await db.execute(select(Device).where(Device.external_id == ext_id))
        dev = res.scalar_one_or_none()
        payload = {"state": st.get("state"), "attributes": st.get("attributes", {})}
        if dev is None:
            dev = Device(
                external_id=ext_id,
                name=friendly,
                category=cat,
                room="Home Assistant",
                adapter_type="home_assistant",
                is_simulated=False,
                is_online=st.get("state") != "unavailable",
                state_json=payload,
                capabilities=["toggle", "turn_on", "turn_off", "set_temperature"] if cat == "thermostat" else ["toggle", "turn_on", "turn_off"],
                requires_confirmation=(cat == "switch"),
            )
            db.add(dev)
        else:
            dev.state_json = payload
            dev.is_online = st.get("state") != "unavailable"
            dev.last_communication_at = datetime.now(timezone.utc)
        imported += 1

    i_res = await db.execute(select(Integration).where(Integration.slug == "home_assistant"))
    integ = i_res.scalar_one_or_none()
    if integ:
        integ.status = "connected"
        integ.health_message = f"Synchronized {imported} entities from Home Assistant"
        integ.last_sync_at = datetime.now(timezone.utc)
    await db.commit()
    return {"connected": True, "imported": imported}


async def _dispatch_home_assistant(
    device: Device,
    command: str,
    params: Dict[str, Any],
    settings: Settings,
) -> tuple[bool, str, Dict[str, Any]]:
    if not settings.home_assistant_url or not settings.home_assistant_token:
        return False, "Home Assistant credentials not configured", device.state_json
    entity_id = device.external_id.replace("ha:", "", 1)
    domain = entity_id.split(".")[0]
    service = "toggle"
    body: Dict[str, Any] = {"entity_id": entity_id}
    if command in ("turn_on", "turn_off", "toggle"):
        service = command
    elif command == "set_temperature" and "target_c" in params:
        service = "set_temperature"
        body["temperature"] = params["target_c"]

    headers = {"Authorization": f"Bearer {settings.home_assistant_token}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.post(
            f"{settings.home_assistant_url.rstrip('/')}/api/services/{domain}/{service}",
            headers=headers,
            json=body,
        )
        if resp.status_code not in (200, 201):
            return False, f"HA service error HTTP {resp.status_code}", device.state_json
        verify = await client.get(f"{settings.home_assistant_url.rstrip('/')}/api/states/{entity_id}", headers=headers)
        if verify.status_code == 200:
            vjson = verify.json()
            return True, f"Verified HA state: {vjson.get('state')}", {"state": vjson.get("state"), "attributes": vjson.get("attributes", {})}
        return False, "Command sent but state verification failed", device.state_json


async def _dispatch_mqtt(
    device: Device,
    command: str,
    params: Dict[str, Any],
    settings: Settings,
) -> tuple[bool, str, Dict[str, Any]]:
    if not settings.mqtt_broker_host:
        return False, "MQTT broker host not configured", device.state_json
    import json
    import paho.mqtt.client as mqtt

    topic = f"aether/devices/{device.external_id}/set"
    payload = json.dumps({"command": command, "params": params})

    def _pub() -> tuple[bool, str]:
        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
        if settings.mqtt_username:
            client.username_pw_set(settings.mqtt_username, settings.mqtt_password)
        client.connect(settings.mqtt_broker_host, settings.mqtt_broker_port, keepalive=10)
        client.loop_start()
        info = client.publish(topic, payload, qos=1)
        info.wait_for_publish(timeout=5.0)
        client.loop_stop()
        client.disconnect()
        if info.is_published():
            return True, f"MQTT QoS-1 published and acknowledged on {topic}"
        return False, "MQTT publish acknowledgement timed out"

    ok, msg = await asyncio.to_thread(_pub)
    new_state = dict(device.state_json or {})
    if ok:
        new_state["last_mqtt_command"] = command
        new_state.update(params)
    return ok, msg, new_state


def _dispatch_simulated(device: Device, command: str, params: Dict[str, Any]) -> tuple[bool, str, Dict[str, Any]]:
    new_state = dict(device.state_json or {})
    if command == "toggle":
        cur = new_state.get("power", "off")
        new_state["power"] = "off" if cur == "on" else "on"
        if device.category == "light":
            device.energy_watts = 24.0 if new_state["power"] == "on" else 0.0
    elif command in ("turn_on", "turn_off"):
        new_state["power"] = "on" if command == "turn_on" else "off"
        if device.category == "light":
            device.energy_watts = 24.0 if new_state["power"] == "on" else 0.0
    elif command == "set_brightness" and "brightness" in params:
        val = max(0, min(100, int(params["brightness"])))
        new_state["brightness"] = val
        new_state["power"] = "on" if val > 0 else "off"
    elif command == "set_temperature" and "target_c" in params:
        new_state["target_c"] = round(float(params["target_c"]), 1)
    elif command == "activate_night_mode":
        new_state["night_mode"] = not bool(new_state.get("night_mode", False)) if "enabled" not in params else bool(params["enabled"])
    else:
        new_state.update(params)
    return True, f"Simulated acknowledgement: {command}", new_state


async def execute_device_command(
    db: AsyncSession,
    *,
    device: Device,
    user_id: str,
    command: str,
    params: Optional[Dict[str, Any]],
    confirmed: bool,
    settings: Settings,
) -> DeviceCommand:
    """Validate confirmation, dispatch to real or simulated adapter, verify ack, and persist logs."""
    cmd_params = params or {}
    if device.requires_confirmation and not confirmed:
        cmd_rec = DeviceCommand(
            device_id=device.id,
            user_id=user_id,
            command=command,
            params=cmd_params,
            status="awaiting_confirmation",
            acknowledged=False,
            result_message="Explicit user confirmation required for this device command.",
        )
        db.add(cmd_rec)
        await db.commit()
        return cmd_rec

    cmd_rec = DeviceCommand(
        device_id=device.id,
        user_id=user_id,
        command=command,
        params=cmd_params,
        status="dispatched",
        acknowledged=False,
    )
    db.add(cmd_rec)
    await db.flush()

    if device.adapter_type == "simulated" or device.is_simulated:
        ok, msg, new_state = _dispatch_simulated(device, command, cmd_params)
    elif device.adapter_type == "home_assistant":
        ok, msg, new_state = await _dispatch_home_assistant(device, command, cmd_params, settings)
    elif device.adapter_type == "mqtt":
        ok, msg, new_state = await _dispatch_mqtt(device, command, cmd_params, settings)
    else:
        ok, msg, new_state = False, f"Unsupported adapter type: {device.adapter_type}", device.state_json

    now = datetime.now(timezone.utc)
    cmd_rec.acknowledged = ok
    cmd_rec.status = "acknowledged" if ok else "failed"
    cmd_rec.result_message = msg
    cmd_rec.completed_at = now
    if ok:
        device.state_json = new_state
        device.last_communication_at = now
    db.add(
        DeviceEvent(
            device_id=device.id,
            event_type=f"command_{cmd_rec.status}",
            payload={"command": command, "params": cmd_params, "message": msg, "simulated": device.is_simulated},
        )
    )
    await db.commit()
    return cmd_rec
