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

  return (
    <div
      className={`font-mono-tech inline-flex items-center gap-2 rounded border px-2 py-0.5 text-[10px] ${
        connectionStatus === "connected" && !isStale
          ? "border-[#22C55E]/40 bg-[#22C55E]/10 text-[#86EFAC]"
          : connectionStatus === "reconnecting" || isStale
            ? "border-[#FFB020]/50 bg-[#FF5500]/15 text-[#FFB020]"
            : "border-[#FF2A2A]/50 bg-[#FF2A2A]/15 text-[#FF8A8A]"
      }`}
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
