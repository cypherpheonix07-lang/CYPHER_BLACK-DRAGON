import type { ModuleId } from "../types/aether";

export const VALID_MODULES: ReadonlySet<ModuleId> = new Set<ModuleId>([
  "hud",
  "command-centre",
  "approvals",
  "tasks",
  "schedules",
  "usage",
  "ai-assistant",
  "ai-models",
  "api-testing-lab",
  "agents",
  "github-explorer",
  "repo-engineering-lab",
  "projects",
  "voice",
  "gestures",
  "face-recognition",
  "security",
  "devices",
  "smart-home",
  "gmail",
  "calendar",
  "integrations",
  "automation",
  "memory",
  "knowledge",
  "research",
  "files",
  "browser",
  "activity",
  "live-console",
  "analytics",
  "settings",
]);

export function parseModuleFromHash(hashValue?: string): ModuleId {
  const raw = (hashValue ?? (typeof window !== "undefined" ? window.location.hash : "")).replace(/^#\/?/, "").trim();
  if (VALID_MODULES.has(raw as ModuleId)) {
    return raw as ModuleId;
  }
  return "command-centre";
}

export function syncHashToModule(mod: ModuleId): void {
  if (typeof window === "undefined") return;
  const target = `#/${mod}`;
  if (window.location.hash !== target) {
    window.history.replaceState(null, "", target);
  }
}
