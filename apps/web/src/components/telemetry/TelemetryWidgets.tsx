import { useEffect, useState } from "react";
import { Globe, RefreshCw, Shield } from "lucide-react";
import type { ProviderHealthSnapshot } from "../../types/aether";
import type { RealtimeEnvelope } from "../../types/events";
import { HUDFrame } from "../hud/HUDFrame";
import { StatusIndicator } from "../hud/HudPrimitives";

export function SystemClock({
  use24h = false,
  showSeconds = true,
  timezone,
}: {
  use24h?: boolean;
  showSeconds?: boolean;
  timezone?: string;
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "Local";
  const timeStr = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: showSeconds ? "2-digit" : undefined,
    hour12: !use24h,
  });
  const dateStr = now.toLocaleDateString([], { year: "numeric", month: "short", day: "2-digit" });
  const weekday = now.toLocaleDateString([], { weekday: "long" });

  return (
    <div className="rounded-[2px] border border-[#263944] bg-[#101820]/90 px-3 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-hud text-2xl font-bold tracking-wider text-[#EAF7FC] tabular-nums">
          {timeStr}
        </span>
        <span className="font-mono-tech text-[9.5px] tracking-wider text-[#00D9F5] uppercase">
          {weekday}
        </span>
      </div>
      <div className="font-mono-tech mt-0.5 flex items-center justify-between text-[10px] text-[#8BA4B3]">
        <span>{dateStr}</span>
        <span className="truncate text-[#506471]">{tz}</span>
      </div>
    </div>
  );
}

export function RadialGauge({
  label,
  value,
  unit = "%",
  size = 112,
  secondaryValue,
  secondaryLabel,
  subText,
}: {
  label: string;
  value: number | null;
  unit?: string;
  size?: number;
  secondaryValue?: number | null;
  secondaryLabel?: string;
  subText?: string;
}) {
  const available = typeof value === "number" && Number.isFinite(value);
  const clamped = available ? Math.min(100, Math.max(0, value)) : 0;
  const r = 42;
  const c = 2 * Math.PI * r;
  const arcLen = c * 0.75; // 270 deg sweep
  const filled = (clamped / 100) * arcLen;
  const angle = (clamped / 100) * 270 - 135;
  const rad = ((angle - 90) * Math.PI) / 180;
  const hotColor = clamped >= 85 ? "#FF515B" : clamped >= 68 ? "#F3B34C" : "#00D9F5";

  return (
    <div className="flex flex-col items-center rounded-[2px] border border-[#263944] bg-[#101820]/90 p-2">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg viewBox="0 0 110 110" className="h-full w-full">
          <defs>
            <linearGradient id={`rg-${label}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#168BFF" />
              <stop offset="100%" stopColor={hotColor} />
            </linearGradient>
          </defs>
          <circle cx="55" cy="55" r="49" fill="#090F16" stroke="#263944" strokeWidth="1" />
          {/* 270-degree calibrated background arc */}
          <circle
            cx="55"
            cy="55"
            r={r}
            fill="none"
            stroke="#151F29"
            strokeWidth="7"
            strokeDasharray={`${arcLen} ${c}`}
            strokeLinecap="round"
            transform="rotate(135 55 55)"
          />
          {available && (
            <circle
              cx="55"
              cy="55"
              r={r}
              fill="none"
              stroke={`url(#rg-${label})`}
              strokeWidth="7"
              strokeDasharray={`${filled} ${c}`}
              strokeLinecap="round"
              transform="rotate(135 55 55)"
            />
          )}
          {/* Inner needle */}
          {available && (
            <line
              x1="55"
              y1="55"
              x2={55 + Math.cos(rad) * 28}
              y2={55 + Math.sin(rad) * 28}
              stroke="#EAF7FC"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          )}
          <circle cx="55" cy="55" r="3.5" fill={available ? hotColor : "#506471"} />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end pb-2.5 text-center">
          <span className={`font-hud text-xs font-bold ${available ? "text-[#EAF7FC]" : "text-[#506471]"}`}>
            {available ? `${Math.round(clamped)}${unit}` : "N/A"}
          </span>
          <span className="font-mono-tech text-[8px] tracking-wider text-[#8BA4B3] uppercase">{label}</span>
        </div>
      </div>
      {subText && (
        <span className="font-mono-tech mt-1 truncate text-[9px] text-[#8BA4B3]">{subText}</span>
      )}
      {typeof secondaryValue === "number" && secondaryLabel && (
        <span className="font-mono-tech text-[9px] text-[#168BFF]">
          {secondaryLabel}: {Math.round(secondaryValue)}%
        </span>
      )}
    </div>
  );
}

export function ConnectionCard({
  provider,
  onValidate,
  onInspect,
  busy = false,
}: {
  provider: ProviderHealthSnapshot;
  onValidate?: () => void;
  onInspect?: () => void;
  busy?: boolean;
}) {
  return (
    <div className="rounded-[2px] border border-[#263944] bg-[#101820]/90 p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-hud text-[11px] font-semibold text-[#EAF7FC]">{provider.display_name}</span>
        <StatusIndicator state={provider.state} />
      </div>
      <div className="font-mono-tech mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9.5px] text-[#8BA4B3]">
        <span>KEY: {provider.configured ? provider.key_source.toUpperCase() : "NONE"}</span>
        {provider.last_latency_ms !== null && provider.last_latency_ms !== undefined && (
          <span className="text-[#00D9F5]">{provider.last_latency_ms}ms</span>
        )}
        {provider.discovered_models_count ? (
          <span>{provider.discovered_models_count} models</span>
        ) : null}
      </div>
      <p className="font-mono-tech mt-1 truncate text-[9.5px] text-[#506471]" title={provider.last_message}>
        {provider.last_message}
      </p>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="font-mono-tech text-[9px] text-[#506471]">
          {provider.last_verified_at
            ? `Verified ${new Date(provider.last_verified_at).toLocaleTimeString()}`
            : "Unverified session"}
        </span>
        <div className="flex gap-1">
          {onValidate && (
            <button
              type="button"
              disabled={busy}
              onClick={onValidate}
              className="font-mono-tech inline-flex items-center gap-1 rounded-[2px] border border-[#00D9F5]/45 bg-[#168BFF]/15 px-2 py-0.5 text-[9px] text-[#00D9F5] hover:bg-[#00D9F5]/20 disabled:opacity-50"
            >
              <RefreshCw className={`h-2.5 w-2.5 ${busy ? "animate-spin" : ""}`} />
              VALIDATE
            </button>
          )}
          {onInspect && (
            <button
              type="button"
              onClick={onInspect}
              className="font-mono-tech rounded-[2px] border border-[#263944] px-2 py-0.5 text-[9px] text-[#8BA4B3] hover:border-[#00D9F5] hover:text-white"
            >
              LAB
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function TelemetryPanel({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <HUDFrame title={title} badge={badge}>
      {children}
    </HUDFrame>
  );
}

export function ActivityStream({ events }: { events: RealtimeEnvelope[] }) {
  return (
    <div className="max-h-40 space-y-1 overflow-y-auto">
      {events.length === 0 ? (
        <div className="font-mono-tech flex items-center gap-1.5 text-[10px] text-[#506471]">
          <Shield className="h-3 w-3 text-[#00D9F5]" />
          <span>Awaiting live WebSocket event frames...</span>
        </div>
      ) : (
        events.slice(0, 8).map((ev) => (
          <div
            key={ev.event_id}
            className="font-mono-tech flex items-center justify-between gap-2 rounded-[2px] border border-[#263944]/70 bg-[#05080D]/80 px-2 py-1 text-[10px]"
          >
            <span className="flex items-center gap-1.5 truncate text-[#EAF7FC]">
              <Globe className="h-2.5 w-2.5 shrink-0 text-[#00D9F5]" />
              <span className="truncate">{ev.event}</span>
            </span>
            <span className="shrink-0 text-[#506471]">{new Date(ev.timestamp).toLocaleTimeString()}</span>
          </div>
        ))
      )}
    </div>
  );
}
