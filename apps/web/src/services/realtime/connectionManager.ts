import { parseIncomingWsMessage, type AetherEventName, type RealtimeEnvelope } from "../../types/events";

export type WsConnectionStatus = "disconnected" | "connecting" | "connected" | "reconnecting" | "error";

type EventListener = (env: RealtimeEnvelope) => void;
type StatusListener = (status: WsConnectionStatus, info: { lastUpdatedAt: number | null; error: string | null }) => void;

export class RealtimeConnectionManager {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private channel: string = "stream";
  private status: WsConnectionStatus = "disconnected";
  private lastUpdatedAt: number | null = null;
  private lastError: string | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private timeoutTimer: ReturnType<typeof setTimeout> | null = null;
  private seenIds: string[] = [];
  private listeners = new Map<AetherEventName | "*", Set<EventListener>>();
  private statusListeners = new Set<StatusListener>();
  private resyncCallbacks = new Set<() => void>();
  private intentionallyClosed = false;

  connect(token: string, channel: string = "stream"): void {
    if (this.ws && this.token === token && this.channel === channel && this.status === "connected") {
      return;
    }
    this.disconnect(false);
    this.token = token;
    this.channel = channel;
    this.intentionallyClosed = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (!this.token || typeof WebSocket === "undefined") return;
    this.setStatus(this.reconnectAttempts > 0 ? "reconnecting" : "connecting", null);

    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const url = `${proto}://${window.location.host}/ws/${this.channel}?token=${encodeURIComponent(this.token)}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    this.clearTimeoutWatch();
    this.timeoutTimer = setTimeout(() => {
      if (this.status !== "connected") {
        this.lastError = "WebSocket handshake timed out";
        ws.close();
      }
    }, 10000);

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.clearTimeoutWatch();
      const wasReconnect = this.reconnectAttempts > 0;
      this.reconnectAttempts = 0;
      this.setStatus("connected", null);
      this.startHeartbeat();
      if (wasReconnect) {
        this.resyncCallbacks.forEach((cb) => cb());
      }
    };

    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      try {
        const raw = String(ev.data || "");
        const rawObj = JSON.parse(raw) as { type?: string };
        if (rawObj.type === "pong") {
          this.lastUpdatedAt = Date.now();
          return;
        }
        const envelopes = parseIncomingWsMessage(raw);
        for (const env of envelopes) {
          if (this.seenIds.includes(env.event_id)) continue;
          this.seenIds.push(env.event_id);
          if (this.seenIds.length > 200) this.seenIds.shift();
          this.lastUpdatedAt = env.timestamp;
          this.emit(env);
        }
        this.notifyStatus();
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : "Invalid realtime frame";
        this.notifyStatus();
      }
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      this.setStatus("error", "WebSocket transport error — cached view active");
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.stopHeartbeat();
      this.clearTimeoutWatch();
      if (this.intentionallyClosed) {
        this.setStatus("disconnected", null);
        return;
      }
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    const delayMs = Math.min(20000, 1000 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.setStatus("reconnecting", `Reconnecting in ${Math.round(delayMs / 1000)}s...`);
    this.reconnectTimer = setTimeout(() => this.openSocket(), delayMs);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send("ping");
      }
    }, 15000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearTimeoutWatch(): void {
    if (this.timeoutTimer) {
      clearTimeout(this.timeoutTimer);
      this.timeoutTimer = null;
    }
  }

  disconnect(resetToken = true): void {
    this.intentionallyClosed = true;
    this.stopHeartbeat();
    this.clearTimeoutWatch();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (resetToken) this.token = null;
    this.setStatus("disconnected", null);
  }

  subscribe(event: AetherEventName | "*", fn: EventListener): () => void {
    const set = this.listeners.get(event) || new Set();
    set.add(fn);
    this.listeners.set(event, set);
    return () => {
      set.delete(fn);
    };
  }

  onStatus(fn: StatusListener): () => void {
    this.statusListeners.add(fn);
    fn(this.status, { lastUpdatedAt: this.lastUpdatedAt, error: this.lastError });
    return () => {
      this.statusListeners.delete(fn);
    };
  }

  onResync(fn: () => void): () => void {
    this.resyncCallbacks.add(fn);
    return () => {
      this.resyncCallbacks.delete(fn);
    };
  }

  private emit(env: RealtimeEnvelope): void {
    this.listeners.get(env.event)?.forEach((fn) => fn(env));
    this.listeners.get("*")?.forEach((fn) => fn(env));
  }

  private setStatus(status: WsConnectionStatus, error: string | null): void {
    this.status = status;
    this.lastError = error;
    this.notifyStatus();
  }

  private notifyStatus(): void {
    this.statusListeners.forEach((fn) =>
      fn(this.status, { lastUpdatedAt: this.lastUpdatedAt, error: this.lastError })
    );
  }
}

export const realtimeManager = new RealtimeConnectionManager();
