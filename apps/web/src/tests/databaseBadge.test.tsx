import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DatabaseBackendBadge } from "../components/status/DatabaseBackendBadge";
import { SettingsAdminView } from "../modules/OperationsModules";
import type { DatabaseCapabilityInfo, SystemCapabilities } from "../types/aether";

describe("DatabaseBackendBadge", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders nothing when database info is undefined or null", () => {
    const { container, rerender } = render(<DatabaseBackendBadge />);
    expect(container.firstChild).toBeNull();
    rerender(<DatabaseBackendBadge database={null} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders SQLITE LOCAL cleanly when Supabase is not configured", () => {
    const info: DatabaseCapabilityInfo = {
      backend: "sqlite",
      pool_mode: "file",
      fallback_active: false,
      fallback_reason: null,
      supabase_configured: false,
      supabase_url_reachable: null,
      supabase_project_host: null,
    };
    render(<DatabaseBackendBadge database={info} />);
    const badge = screen.getByTestId("database-backend-badge");
    expect(badge.textContent).toContain("SQLITE LOCAL");
    expect(badge.textContent).not.toContain("REACHABLE");
    expect(badge.className).toContain("aether-os-alert-ok");
    expect(badge.getAttribute("title")).toContain("Database: SQLITE LOCAL");
  });

  it("renders SUPABASE PG with REACHABLE, UNREACHABLE, and OFFLINE states", () => {
    const base: DatabaseCapabilityInfo = {
      backend: "postgres",
      pool_mode: "transaction_pooler",
      fallback_active: false,
      fallback_reason: null,
      supabase_configured: true,
      supabase_url_reachable: true,
      supabase_project_host: "demo.supabase.co",
    };
    const { rerender } = render(<DatabaseBackendBadge database={base} />);
    let badge = screen.getByTestId("database-backend-badge");
    expect(badge.textContent).toContain("SUPABASE PG");
    expect(badge.textContent).toContain("REACHABLE");
    expect(badge.className).toContain("aether-os-alert-ok");
    expect(badge.getAttribute("title")).toContain("Host: demo.supabase.co");
    expect(badge.getAttribute("title")).toContain("Pool: transaction_pooler");

    rerender(<DatabaseBackendBadge database={{ ...base, supabase_url_reachable: false }} />);
    badge = screen.getByTestId("database-backend-badge");
    expect(badge.textContent).toContain("SUPABASE PG");
    expect(badge.textContent).toContain("UNREACHABLE");
    expect(badge.className).toContain("aether-os-alert-crit");

    rerender(<DatabaseBackendBadge database={{ ...base, supabase_url_reachable: null }} />);
    badge = screen.getByTestId("database-backend-badge");
    expect(badge.textContent).toContain("SUPABASE PG");
    expect(badge.textContent).toContain("OFFLINE");
    expect(badge.className).toContain("aether-os-alert-warn");
  });

  it("renders POSTGRES for non-Supabase PostgreSQL backends", () => {
    const info: DatabaseCapabilityInfo = {
      backend: "postgres",
      pool_mode: "direct",
      fallback_active: false,
      fallback_reason: null,
      supabase_configured: false,
      supabase_url_reachable: null,
      supabase_project_host: null,
    };
    render(<DatabaseBackendBadge database={info} />);
    const badge = screen.getByTestId("database-backend-badge");
    expect(badge.textContent).toContain("POSTGRES");
    expect(badge.textContent).not.toContain("SUPABASE");
    expect(badge.className).toContain("aether-os-alert-ok");
  });

  it("renders SQLITE FALLBACK warning state with fallback_reason in tooltip", () => {
    const info: DatabaseCapabilityInfo = {
      backend: "sqlite",
      pool_mode: "file",
      fallback_active: true,
      fallback_reason: "Postgres connection timed out",
      supabase_configured: true,
      supabase_url_reachable: false,
      supabase_project_host: "demo.supabase.co",
    };
    render(<DatabaseBackendBadge database={info} />);
    const badge = screen.getByTestId("database-backend-badge");
    expect(badge.textContent).toContain("SQLITE FALLBACK");
    expect(badge.textContent).toContain("UNREACHABLE");
    expect(badge.className).toContain("aether-os-alert-warn");
    expect(badge.getAttribute("title")).toContain("Fallback: Postgres connection timed out");
  });

  it("mounts inside SettingsAdminView with passed capabilities and handles omitted database", async () => {
    const user = {
      id: "u1",
      email: "op@aether.local",
      username: "op",
      role: "admin",
      display_name: "Operator",
      callsign: "OP-1",
    };
    const caps: SystemCapabilities = {
      platform: "Windows",
      providers: { supabase_configured: true },
      audio: { python_mic_available: false, local_tts_available: false, offline_stt_note: "" },
      simulated_devices_enabled: true,
      sentinel_default_grace_seconds: 8,
      database: {
        backend: "postgres",
        fallback_active: false,
        supabase_configured: true,
        supabase_url_reachable: true,
        supabase_project_host: "demo.supabase.co",
      },
    };
    const { rerender } = render(
      <SettingsAdminView
        user={user}
        capabilities={caps}
        perspective3D={true}
        reducedMotion={false}
        performanceMode={false}
        onUpdateUiSettings={async () => {}}
        onLockedError={() => {}}
      />,
    );
    expect(screen.getByTestId("database-backend-badge").textContent).toContain("SUPABASE PG");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ...caps, database: undefined }),
        json: async () => ({ ...caps, database: undefined }),
      }),
    );
    rerender(
      <SettingsAdminView
        user={user}
        perspective3D={true}
        reducedMotion={false}
        performanceMode={false}
        onUpdateUiSettings={async () => {}}
        onLockedError={() => {}}
      />,
    );
    await waitFor(() => expect(screen.queryByTestId("database-backend-badge")).toBeNull());
  });
});
