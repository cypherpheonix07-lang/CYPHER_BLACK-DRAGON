import { Database } from "lucide-react";
import type { DatabaseCapabilityInfo } from "../../types/aether";

interface DatabaseBackendBadgeProps {
  database?: DatabaseCapabilityInfo | null;
}

export function DatabaseBackendBadge({ database }: DatabaseBackendBadgeProps) {
  if (!database) return null;

  const isSupabasePg =
    database.backend === "postgres" &&
    (database.supabase_configured || Boolean(database.supabase_project_host));

  const label = database.fallback_active
    ? "SQLITE FALLBACK"
    : isSupabasePg
      ? "SUPABASE PG"
      : database.backend === "postgres"
        ? "POSTGRES"
        : "SQLITE LOCAL";

  const showReachability =
    database.supabase_configured ||
    (database.supabase_url_reachable !== undefined && database.supabase_url_reachable !== null);

  const reachabilityLabel =
    database.supabase_url_reachable === true
      ? "REACHABLE"
      : database.supabase_url_reachable === false
        ? "UNREACHABLE"
        : "OFFLINE";

  const toneClass = database.fallback_active
    ? "aether-os-alert-warn"
    : database.supabase_configured && database.supabase_url_reachable === false
      ? "aether-os-alert-crit"
      : database.supabase_configured && database.supabase_url_reachable === null
        ? "aether-os-alert-warn"
        : "aether-os-alert-ok";

  const titleParts = [`Database: ${label}`];
  if (database.pool_mode) titleParts.push(`Pool: ${database.pool_mode}`);
  if (database.supabase_project_host) titleParts.push(`Host: ${database.supabase_project_host}`);
  if (database.fallback_reason) titleParts.push(`Fallback: ${database.fallback_reason}`);

  return (
    <div
      data-testid="database-backend-badge"
      className={`aether-mono inline-flex items-center gap-2 px-2 py-0.5 text-[10px] ${toneClass}`}
      title={titleParts.join(" · ")}
    >
      <Database className="h-3 w-3" />
      <span>{label}</span>
      {showReachability && (
        <>
          <span>·</span>
          <span>{reachabilityLabel}</span>
        </>
      )}
    </div>
  );
}
