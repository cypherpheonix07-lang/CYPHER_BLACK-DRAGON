import { useEffect, useState } from "react";
import { Radio, WifiOff } from "lucide-react";
import type { WsConnectionStatus } from "../../services/realtime/connectionManager";

interface DataFreshnessBadgeProps {
  source: string;
  lastUpdatedAt: number | null;
  connectionStatus: WsConnectionStatus;
  error?: string | null;
}

export function DataFreshnessBadge({
  source,
  lastUpdatedAt,
  connectionStatus,
  error,
}: DataFreshnessBadgeProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(t);
  }, []);

  const ageSec = lastUpdatedAt ? Math.max(0, Math.floor((now - lastUpdatedAt) / 1000)) : null;
  const isStale = connectionStatus !== "connected" || (ageSec !== null && ageSec > 10);

  const toneClass =
    connectionStatus === "connected" && !isStale
      ? "aether-os-alert-ok"
      : connectionStatus === "reconnecting" || isStale
        ? "aether-os-alert-warn"
        : "aether-os-alert-crit";

  return (
    <div
      className={`aether-mono inline-flex items-center gap-2 px-2 py-0.5 text-[10px] ${toneClass}`}
      title={error || `Source: ${source}`}
    >
      {connectionStatus === "connected" ? <Radio className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
      <span>{source.toUpperCase()}</span>
      <span>·</span>
      <span>
        {connectionStatus === "connected"
          ? ageSec !== null
            ? `${ageSec}s AGO`
            : "LIVE"
          : `${connectionStatus.toUpperCase()} (CACHED)`}
      </span>
    </div>
  );
}
