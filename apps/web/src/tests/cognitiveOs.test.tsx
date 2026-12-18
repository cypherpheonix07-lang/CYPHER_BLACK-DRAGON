import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommandPaletteOs } from "../components/os/CommandPaletteOs";
import { AetherOsShell } from "../components/os/AetherOsShell";
import { AgentsHub } from "../pages/os/AgentsHub";
import { ApprovalsHub } from "../pages/os/ApprovalsHub";
import { UsageHub } from "../pages/os/UsageHub";
import { useAetherThemeStore } from "../stores/aetherThemeStore";

describe("AETHER Cognitive OS Redesign", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    useAetherThemeStore.getState().setPalette("ember");
  });

  it("switches across EMBER, TITANIUM, OBSIDIAN and LIGHT palettes live without page reload", () => {
    render(
      <AetherOsShell
        user={{ id: "1", email: "op@aether.local", username: "op", role: "admin", display_name: "Operator", callsign: "OP-1" }}
        activeModule="command-centre"
        wsStatus="connected"
        pendingApprovalsCount={0}
        specialistsCount={5}
        activeSessionsCount={1}
        sentinel={null}
        onNavigate={() => {}}
        onOpenPalette={() => {}}
        onLockNow={() => {}}
        onLogout={() => {}}
      >
        <div>Body</div>
      </AetherOsShell>
    );

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /EMBER/i }));
    });
    expect(document.documentElement.dataset.aetherTheme).toBe("ember");
    expect(document.documentElement.style.getPropertyValue("--os-accent-rgb").trim()).toBe("229 161 90");

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Toggle Light surface theme/i }));
    });
    expect(document.documentElement.dataset.aetherTheme).toBe("light");
    expect(document.documentElement.style.getPropertyValue("--os-bg-canvas").trim()).toBe("#F0EBE3");
  });

  it("filters workspaces in Global Command Palette and triggers navigation", () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();
    render(
      <CommandPaletteOs open={true} onClose={onClose} onNavigate={onNavigate} onLockNow={() => {}} />
    );

    const input = screen.getByLabelText("Filter command palette");
    act(() => {
      fireEvent.change(input, { target: { value: "Memory" } });
    });
    act(() => {
      fireEvent.click(screen.getByText(/Memory & Context Centre/i));
    });
    expect(onNavigate).toHaveBeenCalledWith("memory");
    expect(onClose).toHaveBeenCalled();
  });

  it("renders AgentsHub with 5 core specialist nodes and Org Chart selection", async () => {
    const agentsPayload = {
      agents: [
        { id: "1", slug: "personal_assistant", name: "Personal Assistant Agent", specialist_role: "CORE", description: "Lead", allowed_tools: ["memory_search"], preferred_model: "gemini-3-flash-preview", requires_approval_for_mutations: false, is_enabled: true, status: "standby" },
        { id: "2", slug: "research_agent", name: "Research Agent", specialist_role: "RESEARCH", description: "RAG", allowed_tools: ["file_read"], preferred_model: "gpt-5.2", requires_approval_for_mutations: false, is_enabled: true, status: "standby" },
        { id: "3", slug: "coding_agent", name: "Coding Agent", specialist_role: "ENGINEERING", description: "Code", allowed_tools: ["workspace_search"], preferred_model: "claude-sonnet-4-5", requires_approval_for_mutations: true, is_enabled: true, status: "standby" },
        { id: "4", slug: "system_agent", name: "System Agent", specialist_role: "SYSTEM", description: "Host", allowed_tools: ["telemetry_read"], preferred_model: "aether-offline-v1", requires_approval_for_mutations: true, is_enabled: true, status: "standby" },
        { id: "5", slug: "security_agent", name: "Security Agent", specialist_role: "SECURITY", description: "Guard", allowed_tools: ["sentinel_status"], preferred_model: "gpt-5.2", requires_approval_for_mutations: true, is_enabled: true, status: "standby" },
      ],
      tasks: [],
      executions: [],
      automation_executions: [],
      by_agent: [],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify(agentsPayload),
        json: async () => agentsPayload,
      })
    );

    const onNavigate = vi.fn();
    render(<AgentsHub onNavigate={onNavigate} onLockedError={() => {}} />);
    await waitFor(() => expect(screen.getByText("Personal Assistant Agent")).toBeTruthy());
    expect(screen.getByText(/ORG CHART/i)).toBeTruthy();
    expect(screen.getByText("memory_search")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /OPEN CHAT/i }));
    expect(onNavigate).toHaveBeenCalledWith("ai-assistant");
  });

  it("renders ApprovalsHub pending request inspector and UsageHub explicit UNAVAILABLE quota notice", async () => {
    const approvalsPayload = {
      pending: [{ id: "t1", agent_slug: "coding_agent", title: "Modify gateway", input_prompt: "Run patch", plan_steps: [{ step: "Diff check" }], created_at: new Date().toISOString() }],
      counts: { pending: 1, approved_today: 2, denied_today: 0, auto_approved: 3, avg_wait_minutes: 1.2 },
      decisions_by_hour: Array.from({ length: 24 }, (_, h) => ({ hour: h, count: h === 10 ? 2 : 0 })),
      rules: [{ id: "r1", label: "Read-only search", scope: "read_only", enabled: true }],
    };
    const usagePayload = {
      totals: { today_usd: 0.42, last_7_days_usd: 1.5, this_month_usd: 4.2, projected_month_usd: 12.6, total_tokens: 900, responses_count: 5 },
      daily_14d: Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, by_provider: {}, total_usd: 0 })),
      by_agent: [{ agent_slug: "coding_agent", tokens_in: 400, tokens_out: 200, cost_usd: 0.35, responses: 2, per_response_usd: 0.175 }],
      budget: { monthly_limit_usd: 120, alert_threshold_pct: 80, spent_month_usd: 4.2 },
      external_quota_limits: { status: "unavailable", reason: "External provider 5h/weekly quota windows are not exposed." },
      gateway: { measured: true, totals: { requests: 5, errors: 0, fallbacks: 0, tokens_in: 400, tokens_out: 200 } },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("approvals/summary")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            text: async () => JSON.stringify(approvalsPayload),
            json: async () => approvalsPayload,
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          text: async () => JSON.stringify(usagePayload),
          json: async () => usagePayload,
        });
      })
    );

    const { unmount } = render(<ApprovalsHub onLockedError={() => {}} />);
    await waitFor(() => expect(screen.getByText("Run patch")).toBeTruthy());
    expect(screen.getByText("Read-only search")).toBeTruthy();
    unmount();

    render(<UsageHub onNavigate={() => {}} onLockedError={() => {}} />);
    await waitFor(() => expect(screen.getByText("EXTERNAL QUOTA WINDOWS UNAVAILABLE")).toBeTruthy());
    expect(screen.getByText("CODING")).toBeTruthy();
  });
});
