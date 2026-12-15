export type AetherEventName =
  | "system.status.updated"
  | "system.telemetry.updated"
  | "assistant.state.changed"
  | "assistant.response.chunk"
  | "assistant.response.completed"
  | "assistant.tool.started"
  | "assistant.tool.completed"
  | "assistant.tool.failed"
  | "security.presence.updated"
  | "security.face.verified"
  | "security.face.unknown"
  | "security.lock.grace_started"
  | "security.lock.activated"
  | "security.alert.created"
  | "voice.state.changed"
  | "voice.transcript.updated"
  | "gesture.detected"
  | "gesture.training.progress"
  | "gesture.training.completed"
  | "device.connection.updated"
  | "device.state.changed"
  | "device.command.acknowledged"
  | "integration.gmail.status"
  | "integration.calendar.status"
  | "calendar.event.created"
  | "calendar.event.updated"
  | "automation.execution.started"
  | "automation.execution.completed"
  | "automation.execution.failed"
  | "provider.health.updated"
  | "provider.test.started"
  | "provider.test.completed"
  | "github.search.completed"
  | "notification.created"
  | "worker.health.updated"
  | "user_message_received"
  | "intent_classified"
  | "task_created"
  | "agent_selected"
  | "agent_started"
  | "agent_progress"
  | "approval_required"
  | "tool_completed"
  | "agent_completed"
  | "response_generated"
  | "task_cancelled";

export const VALID_EVENT_NAMES = new Set<string>([
  "system.status.updated",
  "system.telemetry.updated",
  "assistant.state.changed",
  "assistant.response.chunk",
  "assistant.response.completed",
  "assistant.tool.started",
  "assistant.tool.completed",
  "assistant.tool.failed",
  "security.presence.updated",
  "security.face.verified",
  "security.face.unknown",
  "security.lock.grace_started",
  "security.lock.activated",
  "security.alert.created",
  "voice.state.changed",
  "voice.transcript.updated",
  "gesture.detected",
  "gesture.training.progress",
  "gesture.training.completed",
  "device.connection.updated",
  "device.state.changed",
  "device.command.acknowledged",
  "integration.gmail.status",
  "integration.calendar.status",
  "calendar.event.created",
  "calendar.event.updated",
  "automation.execution.started",
  "automation.execution.completed",
  "automation.execution.failed",
  "provider.health.updated",
  "provider.test.started",
  "provider.test.completed",
  "github.search.completed",
  "notification.created",
  "worker.health.updated",
  "user_message_received",
  "intent_classified",
  "task_created",
  "agent_selected",
  "agent_started",
  "agent_progress",
  "approval_required",
  "tool_completed",
  "agent_completed",
  "response_generated",
  "task_cancelled",
]);

export interface RealtimeEnvelope {
  event_id: string;
  event: AetherEventName;
  timestamp: number;
  source: string;
  payload: Record<string, unknown>;
}

export type ActionLifecyclePhase =
  | "IDLE"
  | "REQUESTED"
  | "AUTHORIZED"
  | "EXECUTING"
  | "ACKNOWLEDGED"
  | "VERIFIED"
  | "REJECTED"
  | "PERMISSION_REQUIRED"
  | "TIMED_OUT"
  | "FAILED"
  | "CANCELLED";

export type AssistantExecutionPhase =
  | "IDLE"
  | "LISTENING"
  | "UNDERSTANDING"
  | "PLANNING"
  | "EXECUTING"
  | "VERIFYING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export function parseIncomingWsMessage(raw: string): RealtimeEnvelope[] {
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid WebSocket JSON payload");
  }

  // Canonical typed event envelope
  if (typeof parsed.event === "string" && VALID_EVENT_NAMES.has(parsed.event)) {
    return [
      {
        event_id: typeof parsed.event_id === "string" ? parsed.event_id : `${parsed.event}:${Date.now()}`,
        event: parsed.event as AetherEventName,
        timestamp: typeof parsed.timestamp === "number" ? parsed.timestamp : Date.now(),
        source: typeof parsed.source === "string" ? parsed.source : "aether-ws",
        payload: (parsed.payload as Record<string, unknown>) || {},
      },
    ];
  }

  // Normalize backend channel frames and ws_hub.broadcast_user envelopes
  const type = typeof parsed.type === "string" ? parsed.type : "";
  const payload = (parsed.payload as Record<string, unknown>) || {};
  const now = Date.now();
  const events: RealtimeEnvelope[] = [];

  if (type && VALID_EVENT_NAMES.has(type)) {
    events.push({
      event_id: `${type}:${now}:${Math.random().toString(36).slice(2, 6)}`,
      event: type as AetherEventName,
      timestamp: now,
      source: "aether-hub",
      payload,
    });
    return events;
  }

  if (type === "telemetry_tick" || type === "system_tick" || type === "security_tick") {
    if (payload.telemetry) {
      events.push({
        event_id: `tel:${now}`,
        event: "system.telemetry.updated",
        timestamp: now,
        source: "psutil-stream",
        payload: { telemetry: payload.telemetry, resources: payload.resources },
      });
    }
    if (payload.sentinel) {
      const sent = payload.sentinel as { state?: string; remaining_grace_seconds?: number };
      events.push({
        event_id: `sec:${now}:${sent.state || "UNKNOWN"}`,
        event: sent.state === "GRACE_PERIOD" ? "security.lock.grace_started" : "security.presence.updated",
        timestamp: now,
        source: "sentinel-stream",
        payload: { sentinel: payload.sentinel, session_locked: payload.session_locked },
      });
      if (payload.session_locked) {
        events.push({
          event_id: `lock:${now}`,
          event: "security.lock.activated",
          timestamp: now,
          source: "sentinel-stream",
          payload: { sentinel: payload.sentinel },
        });
      }
    }
  }
  return events;
}
