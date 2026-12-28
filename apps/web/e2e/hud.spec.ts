import { test, expect, type Page } from "@playwright/test";

const VIEWPORTS = [
  { width: 1920, height: 1080, label: "1920-desktop" },
  { width: 1440, height: 900, label: "1440-laptop" },
  { width: 1024, height: 768, label: "1024-tablet" },
  { width: 390, height: 844, label: "390-mobile" },
];

async function installCognitiveOsMocks(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem("aether_access_token", "e2e-playwright-token");
    window.sessionStorage.setItem("aether_welcome_seen_v1", "1");
  });

  await page.route("**/api/v1/**", async (route) => {
    const url = route.request().url();
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });

    if (url.includes("/api/v1/auth/me")) {
      return json({
        user: {
          id: "u-e2e",
          email: "operator@aether.local",
          username: "operator",
          role: "admin",
          display_name: "Operator",
          callsign: "CIPHER",
          perspective_3d: true,
          reduced_motion: false,
          performance_mode: false,
        },
        session: {
          id: "s-e2e",
          is_locked: false,
          lock_reason: null,
          sentinel: {
            state: "SECURE",
            confidence: 0.99,
            last_verified_at: new Date().toISOString(),
            remaining_grace_seconds: null,
            owner_enrolled: false,
            active_lock: false,
          },
        },
      });
    }

    if (url.includes("/api/v1/system/capabilities")) {
      return json({
        environment: "development",
        platform: "Windows",
        realtime_ws: true,
        local_fallback_enabled: true,
      });
    }

    if (url.includes("/api/v1/providers/health")) {
      return json({ providers: [] });
    }

    if (url.includes("/api/v1/ai/overview")) {
      return json({
        active_sessions: 1,
        fleet: {
          total_agents: 5,
          specialists_count: 5,
          pending_approvals: 1,
          running_tasks: 2,
          closed_24h: 4,
          total_tasks: 7,
          success_rate_pct: 95,
        },
        spend: { today_usd: 1.25, total_usd: 4.5, today_by_provider: { gemini: 1.25 } },
        waiting_on_you: [
          {
            id: "t1",
            agent_slug: "coding_agent",
            title: "Modify gateway",
            input_prompt: "Run patch",
            created_at: new Date().toISOString(),
          },
        ],
        schedule_preview: [],
        recent_activity: [],
        gateway: {
          measured: true,
          totals: { requests: 5, errors: 0, fallbacks: 0, tokens_in: 400, tokens_out: 200 },
        },
      });
    }

    if (url.includes("/api/v1/ai/agents")) {
      return json({
        agents: [
          { id: "1", slug: "personal_assistant", name: "Personal Assistant Agent", specialist_role: "CORE", description: "Lead", allowed_tools: ["memory_search"], preferred_model: "gemini-3-flash-preview", requires_approval_for_mutations: false, is_enabled: true, status: "standby" },
          { id: "2", slug: "research_agent", name: "Research Agent", specialist_role: "RESEARCH", description: "RAG", allowed_tools: ["file_read"], preferred_model: "gpt-5.2", requires_approval_for_mutations: false, is_enabled: true, status: "standby" },
          { id: "3", slug: "coding_agent", name: "Coding Agent", specialist_role: "ENGINEERING", description: "Code", allowed_tools: ["workspace_search"], preferred_model: "claude-sonnet-4-5", requires_approval_for_mutations: true, is_enabled: true, status: "standby" },
          { id: "4", slug: "system_agent", name: "System Agent", specialist_role: "SYSTEM", description: "Host", allowed_tools: ["telemetry_read"], preferred_model: "aether-offline-v1", requires_approval_for_mutations: true, is_enabled: true, status: "standby" },
          { id: "5", slug: "security_agent", name: "Security Agent", specialist_role: "SECURITY", description: "Guard", allowed_tools: ["sentinel_status"], preferred_model: "gpt-5.2", requires_approval_for_mutations: true, is_enabled: true, status: "standby" },
        ],
        tasks: [
          {
            id: "t1",
            agent_slug: "coding_agent",
            title: "Modify gateway",
            status: "awaiting_approval",
            input_prompt: "Run patch",
            requires_approval: true,
            approved_by_user: null,
            result_summary: null,
            created_at: new Date().toISOString(),
          },
        ],
        executions: [],
        automation_executions: [],
        by_agent: [],
      });
    }

    if (url.includes("/api/v1/ai/executions")) {
      return json({ executions: [] });
    }

    if (url.includes("/api/v1/ai/approvals/summary")) {
      return json({
        pending: [
          {
            id: "t1",
            agent_slug: "coding_agent",
            title: "Modify gateway",
            input_prompt: "Run patch",
            plan_steps: [{ step: "Diff check" }],
            created_at: new Date().toISOString(),
          },
        ],
        counts: { pending: 1, approved_today: 2, denied_today: 0, auto_approved: 3, avg_wait_minutes: 1.2 },
        decisions_by_hour: Array.from({ length: 24 }, (_, h) => ({ hour: h, count: h === 10 ? 2 : 0 })),
        rules: [{ id: "r1", label: "Read-only search", scope: "read_only", enabled: true }],
      });
    }

    if (url.includes("/api/v1/ai/usage/summary")) {
      return json({
        totals: { today_usd: 1.25, last_7_days_usd: 2.5, this_month_usd: 4.5, projected_month_usd: 13.5, total_tokens: 900, responses_count: 5 },
        daily_14d: Array.from({ length: 14 }, (_, i) => ({
          date: `2026-12-${String(i + 1).padStart(2, "0")}`,
          by_provider: { gemini: i === 13 ? 1.25 : 0.1 },
          total_usd: i === 13 ? 1.25 : 0.1,
        })),
        by_agent: [{ agent_slug: "coding_agent", tokens_in: 400, tokens_out: 200, cost_usd: 0.35, responses: 2, per_response_usd: 0.175 }],
        budget: { monthly_limit_usd: 120, alert_threshold_pct: 80, spent_month_usd: 4.5 },
        external_quota_limits: { status: "unavailable", reason: "External provider 5h/weekly quota windows are not exposed." },
        gateway: { measured: true, totals: { requests: 5, errors: 0, fallbacks: 0, tokens_in: 400, tokens_out: 200 } },
      });
    }

    if (url.includes("/api/v1/automations")) {
      return json({ automations: [], executions: [] });
    }

    if (url.includes("/api/v1/ai/conversations")) {
      return json({ conversations: [] });
    }

    if (url.includes("/api/v1/ai/providers")) {
      return json({ providers: [], models: [] });
    }

    if (url.includes("/api/v1/memory")) {
      return json({ memories: [], results: [] });
    }

    return json({ ok: true });
  });
}

test.describe("AETHER Cognitive OS E2E", () => {
  for (const vp of VIEWPORTS) {
    test(`welcome sequence & command centre renders cleanly without auth screen or overflow at ${vp.label}`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/");
      await expect(page.getByText(/WELCOME HOME, COMMANDER/i)).toBeVisible({ timeout: 10000 });
      const skipBtn = page.getByRole("button", { name: /SKIP INTRO/i });
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click({ timeout: 3000 }).catch(() => {});
      }

      await expect(page.getByText(/AETHER OS/i).first()).toBeVisible({ timeout: 10000 });
      await expect(page.getByRole("button", { name: /Replay welcome sequence/i }).first()).toBeVisible();

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(overflow).toBe(false);
      expect(pageErrors).toEqual([]);
    });

    test(`authenticated Cognitive OS workspace renders without overflow at ${vp.label}`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await installCognitiveOsMocks(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/");

      await expect(page.getByRole("button", { name: /AETHER OS/i })).toBeVisible({ timeout: 10000 });
      await expect(page.getByRole("button", { name: /^AGENTS/i }).first()).toBeVisible();

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(overflow).toBe(false);
      expect(pageErrors).toEqual([]);
    });
  }

  test("supports Dark/Light surface toggle and reduced motion on welcome experience", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto("/");

    const skip = page.getByRole("button", { name: /SKIP INTRO/i });
    if (await skip.isVisible().catch(() => false)) {
      await skip.click({ timeout: 3000 }).catch(() => {});
    }

    const toggle = page.getByLabel("Toggle Light surface theme");
    await expect(toggle).toBeVisible({ timeout: 10000 });
    await toggle.click();
    const theme = await page.evaluate(() => document.documentElement.dataset.aetherTheme);
    expect(theme).toBe("light");

    await toggle.click();
    const darkTheme = await page.evaluate(() => document.documentElement.dataset.aetherTheme);
    expect(darkTheme).toBe("holo");
  });

  test("navigates primary 6 hubs, Command Palette, Dark/Light theme, and Agents chat handoff", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await installCognitiveOsMocks(page);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto("/");

    // Navigate through AGENTS -> APPROVALS -> TASKS -> SCHEDULES -> USAGE -> OVERVIEW
    await page.getByRole("button", { name: /^AGENTS/i }).first().click();
    await expect(page.getByRole("heading", { name: "Personal Assistant Agent" })).toBeVisible();
    await expect(page.getByText(/ORG CHART/i)).toBeVisible();

    await page.getByRole("button", { name: /^APPROVALS/i }).first().click();
    await expect(page.getByText("Run patch")).toBeVisible();

    await page.getByRole("button", { name: /^TASKS/i }).first().click();
    await expect(page.getByText("Modify gateway")).toBeVisible();

    await page.getByRole("button", { name: /^SCHEDULES/i }).first().click();
    await expect(page.getByRole("button", { name: /^USAGE/i }).first()).toBeVisible();

    await page.getByRole("button", { name: /^USAGE/i }).first().click();
    await expect(page.getByText("EXTERNAL QUOTA WINDOWS UNAVAILABLE")).toBeVisible();

    // Open Command Palette with Ctrl+K and switch to Dark/Light
    await page.keyboard.press("Control+k");
    await expect(page.getByText(/Memory & Context Centre/i)).toBeVisible();
    await page.getByText(/Memory & Context Centre/i).click();

    await page.getByRole("button", { name: /Toggle Light surface theme/i }).click();
    expect(await page.evaluate(() => document.documentElement.dataset.aetherTheme)).toBe("light");

    await page.getByRole("button", { name: /^EMBER$/i }).click();
    expect(await page.evaluate(() => document.documentElement.dataset.aetherTheme)).toBe("ember");

    // Navigate to AGENTS and verify OPEN CHAT hands off to AI Assistant
    await page.getByRole("button", { name: /^AGENTS/i }).first().click();
    await page.getByRole("button", { name: /OPEN CHAT/i }).click();
    await expect(page.getByText("CONVERSATION LOGS")).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("supports injected gesture point+pinch on T0 panel and enforces T2 focus-only boundary", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await installCognitiveOsMocks(page);
    await page.goto("/");

    const panel = page.locator('[data-gesture-target="panel-commands"]');
    await expect(panel).toBeVisible();

    const toggleBtn = panel.getByRole("button").first();
    await expect(toggleBtn).toHaveAttribute("aria-expanded", "false");

    // Inject validated T0 PINCH start -> must open/toggle panel
    await page.evaluate(() => {
      window.dispatchEvent(
        new CustomEvent("aether:inject-gesture", {
          detail: {
            type: "gesture.detected",
            gesture: "PINCH",
            phase: "start",
            confidence: 0.94,
            handedness: "Right",
            position: { x: 0.15, y: 0.45 },
            targetId: "panel-commands",
            timestamp: performance.now(),
          },
        }),
      );
    });
    await expect(toggleBtn).toHaveAttribute("aria-expanded", "true");

    // Wait for async overview mock to render the approval card before injecting T2 pinch
    const approvalCard = page.locator('[data-gesture-target="approval-t1"]');
    await expect(approvalCard).toBeVisible();
    await expect(approvalCard).toHaveAttribute("data-gesture-tier", "T2");

    // Inject validated T2 PINCH on approval card -> focus-only (amber outline), approval remains pending
    await page.evaluate(() => {
      window.dispatchEvent(
        new CustomEvent("aether:inject-gesture", {
          detail: {
            type: "gesture.detected",
            gesture: "PINCH",
            phase: "start",
            confidence: 0.96,
            handedness: "Right",
            position: { x: 0.5, y: 0.7 },
            targetId: "approval-t1",
            timestamp: performance.now(),
          },
        }),
      );
    });
    await expect(approvalCard).toHaveAttribute("data-t2-focused", "1");
    await expect(approvalCard.getByText("Modify gateway")).toBeVisible();

    // Camera privacy chip is visible and does not collapse
    await expect(page.getByTestId("camera-live-chip")).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("handles camera permission denied, unavailable, and granted fake stream with PiP toggle & stop controls", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await installCognitiveOsMocks(page);
    await page.goto("/");

    // 1. Denied permission -> never leaves CAMERA LIVE on
    await page.evaluate(() => {
      const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      (window as unknown as { __origGetUserMedia__?: typeof orig }).__origGetUserMedia__ = orig;
      navigator.mediaDevices.getUserMedia = async () => {
        const err = new Error("Permission denied");
        err.name = "NotAllowedError";
        throw err;
      };
    });
    await page.getByRole("button", { name: /START GESTURE/i }).click();
    // Privacy modal MUST appear first — Cancel keeps camera off
    await expect(page.getByTestId("camera-consent-modal")).toBeVisible();
    await page.getByTestId("camera-consent-cancel").click();
    await expect(page.getByTestId("camera-consent-modal")).toBeHidden();
    await expect(page.getByTestId("camera-live-chip")).not.toContainText("CAMERA LIVE");

    // Re-open, check "Don't show again this session" + Allow -> triggers denied browser path
    await page.getByRole("button", { name: /START GESTURE/i }).click();
    await expect(page.getByTestId("camera-consent-modal")).toBeVisible();
    await page.getByTestId("camera-consent-dont-show").check();
    await page.getByTestId("camera-consent-allow").click();
    await expect(page.getByText("PERMISSION REQUIRED").first()).toBeVisible();
    await expect(page.getByTestId("camera-live-chip")).not.toContainText("CAMERA LIVE");

    // 2. Restore fake stream -> granted -> modal skipped for this session -> CAMERA LIVE + PiP hide/show + STOP CAMERA
    await page.evaluate(() => {
      const orig = (window as unknown as { __origGetUserMedia__?: typeof navigator.mediaDevices.getUserMedia }).__origGetUserMedia__;
      if (orig) navigator.mediaDevices.getUserMedia = orig;
    });
    await page.getByRole("button", { name: /START GESTURE/i }).click();
    await expect(page.getByTestId("camera-live-chip")).toContainText("CAMERA LIVE", { timeout: 15_000 });
    await expect(page.getByTestId("camera-live-chip")).toHaveAttribute("data-camera-live", "1");
    await expect(page.getByTestId("camera-preview-pip")).toBeVisible();

    // Hide camera preview while keeping gesture tracking active
    await page.getByRole("button", { name: /Hide camera preview/i }).click();
    await expect(page.getByTestId("camera-preview-pip")).toHaveAttribute("data-visible", "0");
    await expect(page.getByTestId("camera-live-chip")).toContainText("CAMERA LIVE");

    // Show preview again, then stop immediately via Ctrl+Shift+G
    await page.getByRole("button", { name: /Show camera preview/i }).click();
    await expect(page.getByTestId("camera-preview-pip")).toHaveAttribute("data-visible", "1");
    await page.keyboard.press("Control+Shift+g");
    await expect(page.getByTestId("camera-live-chip")).not.toContainText("CAMERA LIVE");
    await expect(page.getByTestId("camera-live-chip")).toHaveAttribute("data-camera-live", "0");

    // 3. Unavailable camera API
    await page.evaluate(() => {
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: undefined,
      });
    });
    await page.getByRole("button", { name: /START GESTURE/i }).click();
    await expect(page.getByText("UNAVAILABLE").first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("executes text command bar dispatch, toggles LOCAL/CLOUD & FLIP L/R, and handles OPEN_PALM interrupt", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await installCognitiveOsMocks(page);
    await page.route("**/api/v1/ai/tasks", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          conversation_id: "c-e2e",
          content: "E2E cognitive dispatch confirmed.",
          provider: "local",
          model: "mock-model",
          agent_slug: "personal_assistant",
          task_id: "t-e2e",
          requires_approval: false,
        }),
      });
    });
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/");

    // Toggle FLIP L/R and LOCAL/CLOUD mode
    const flipBtn = page.getByRole("button", { name: /FLIP L\/R:/i });
    await expect(flipBtn).toContainText("OFF");
    await flipBtn.click();
    await expect(flipBtn).toContainText("ON");

    const modeBtn = page.getByRole("button", { name: /MODE:/i });
    await expect(modeBtn).toContainText("LOCAL");
    await modeBtn.click();
    await expect(modeBtn).toContainText("CLOUD");

    // Submit text command via unified bottom command bar
    const input = page.locator("#aether-directive-input");
    await input.fill("Status check");
    await page.getByRole("button", { name: /Execute command/i }).click();
    await expect(page.getByText("E2E cognitive dispatch confirmed.")).toBeVisible();

    // Inject OPEN_PALM interrupt — must succeed without page errors
    await page.evaluate(() => {
      window.dispatchEvent(
        new CustomEvent("aether:inject-gesture", {
          detail: {
            type: "gesture.detected",
            gesture: "OPEN_PALM",
            phase: "end",
            confidence: 0.91,
            handedness: "Right",
            position: { x: 0.5, y: 0.5 },
            targetId: null,
            timestamp: performance.now(),
          },
        }),
      );
    });

    expect(pageErrors).toEqual([]);
  });

  test("toggles immersive mode with Escape exit (no auto-camera), engage assistant, and capture preset", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await installCognitiveOsMocks(page);
    await page.goto("/");

    // Capture preset toggles between balanced (320×240 · 1H) and two-hand (640×480 · 2H)
    const presetBtn = page.getByTestId("capture-preset-btn");
    await expect(presetBtn).toContainText("BALANCED");
    await presetBtn.click();
    await expect(presetBtn).toContainText("TWO-HAND");

    // Explicit Engage Assistant button toggles aria-pressed cleanly
    const engageBtn = page.getByTestId("engage-assistant-btn");
    await expect(engageBtn).toHaveAttribute("aria-pressed", "false");
    await engageBtn.click();
    await expect(engageBtn).toHaveAttribute("aria-pressed", "true");
    await expect(engageBtn).toContainText("ASSISTANT ENGAGED");

    // Enter Immersive Mode -> camera MUST stay OFF; Escape exits cleanly
    const immBtn = page.getByTestId("immersive-toggle-btn");
    await immBtn.click();
    await expect(page.locator(".aether-os-root")).toHaveAttribute("data-immersive", "1");
    await expect(page.getByTestId("camera-live-chip")).not.toContainText("CAMERA LIVE");

    await page.keyboard.press("Escape");
    await expect(page.locator(".aether-os-root")).toHaveAttribute("data-immersive", "0");

    expect(pageErrors).toEqual([]);
  });
});
