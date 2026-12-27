import { apiRequest } from "./api";

export interface OverviewResponse {
  generated_at: string;
  active_sessions: number;
  fleet: {
    total_agents: number;
    specialists_count: number;
    pending_approvals: number;
    running_tasks: number;
    closed_24h: number;
    total_tasks: number;
    success_rate_pct: number | null;
  };
  spend: {
    today_usd: number;
    total_usd: number;
    today_by_provider: Record<string, number>;
  };
  waiting_on_you: Array<{
    id: string;
    agent_slug: string;
    title: string;
    created_at: string;
    plan_steps: Array<Record<string, unknown>>;
  }>;
  schedule_preview: Array<{
    id: string;
    name: string;
    trigger_type: string;
    is_enabled: boolean;
    last_run_at: string | null;
  }>;
  recent_activity: Array<{
    id: string;
    actor: string;
    action: string;
    resource: string;
    outcome: string;
    created_at: string;
  }>;
  gateway: {
    measured: boolean;
    totals: {
      requests: number;
      errors: number;
      fallbacks: number;
      tokens_in: number;
      tokens_out: number;
    };
    providers?: Record<string, { requests: number; errors: number; avg_latency_ms: number }>;
  };
}

export interface AgentListResponse {
  agents: Array<{
    id: string;
    slug: string;
    name: string;
    specialist_role: string;
    description: string;
    allowed_tools: string[];
    preferred_model: string | null;
    requires_approval_for_mutations: boolean;
    is_enabled: boolean;
    status: string;
  }>;
  tasks: Array<{
    id: string;
    agent_slug: string;
    title: string;
    status: string;
    requires_approval: boolean;
    approved_by_user: boolean | null;
    plan_steps: Array<Record<string, unknown>>;
    result_summary: string | null;
    created_at: string;
  }>;
}

export interface ExecutionsResponse {
  executions: Array<{
    id: string;
    task_id: string;
    agent_slug: string;
    tool_name: string | null;
    status: string;
    latency_ms: number;
    output_payload: Record<string, unknown>;
    created_at: string;
  }>;
  automation_executions: Array<{
    id: string;
    automation_id: string;
    status: string;
    step_logs: Array<Record<string, unknown>>;
    error_message: string | null;
    started_at: string;
    finished_at: string | null;
  }>;
}

export interface ApprovalRule {
  id: string;
  label: string;
  scope: string;
  enabled: boolean;
}

export interface ApprovalsSummaryResponse {
  pending: Array<{
    id: string;
    agent_slug: string;
    title: string;
    input_prompt: string;
    plan_steps: Array<Record<string, unknown>>;
    created_at: string;
  }>;
  counts: {
    pending: number;
    approved_today: number;
    denied_today: number;
    auto_approved: number;
    avg_wait_minutes: number | null;
  };
  decisions_by_hour: Array<{ hour: number; count: number }>;
  rules: ApprovalRule[];
}

export interface UsageSummaryResponse {
  totals: {
    today_usd: number;
    last_7_days_usd: number;
    this_month_usd: number;
    projected_month_usd: number;
    total_tokens: number;
    responses_count: number;
  };
  daily_14d: Array<{
    date: string;
    by_provider: Record<string, number>;
    total_usd: number;
  }>;
  by_agent: Array<{
    agent_slug: string;
    tokens_in: number;
    tokens_out: number;
    cost_usd: number;
    responses: number;
    per_response_usd: number;
  }>;
  budget: {
    monthly_limit_usd: number;
    alert_threshold_pct: number;
    spent_month_usd: number;
  };
  external_quota_limits: {
    status: string;
    reason: string;
  };
  gateway: OverviewResponse["gateway"];
}

export const cognitiveOsApi = {
  getOverview: (onLocked?: (r: string) => void) =>
    apiRequest<OverviewResponse>("/api/v1/ai/overview", {}, onLocked),

  getAgentsAndTasks: (onLocked?: (r: string) => void) =>
    apiRequest<AgentListResponse>("/api/v1/ai/agents", {}, onLocked),

  getExecutions: (agentSlug?: string, onLocked?: (r: string) => void) => {
    const qs = agentSlug ? `?agent_slug=${encodeURIComponent(agentSlug)}` : "";
    return apiRequest<ExecutionsResponse>(`/api/v1/ai/executions${qs}`, {}, onLocked);
  },

  getApprovalsSummary: (onLocked?: (r: string) => void) =>
    apiRequest<ApprovalsSummaryResponse>("/api/v1/ai/approvals/summary", {}, onLocked),

  decideApproval: (taskId: string, approved: boolean, onLocked?: (r: string) => void) =>
    apiRequest<{ task_id: string; status: string; approved: boolean }>(
      `/api/v1/ai/approvals/${taskId}`,
      { method: "POST", body: JSON.stringify({ approved }) },
      onLocked
    ),

  saveApprovalRules: (rules: ApprovalRule[], onLocked?: (r: string) => void) =>
    apiRequest<{ rules: ApprovalRule[] }>(
      "/api/v1/ai/approvals/rules",
      { method: "PUT", body: JSON.stringify({ rules }) },
      onLocked
    ),

  getUsageSummary: (onLocked?: (r: string) => void) =>
    apiRequest<UsageSummaryResponse>("/api/v1/ai/usage/summary", {}, onLocked),

  updateBudget: (monthlyLimitUsd: number, alertThresholdPct: number, onLocked?: (r: string) => void) =>
    apiRequest<{ monthly_limit_usd: number; alert_threshold_pct: number }>(
      "/api/v1/settings/budget",
      {
        method: "PUT",
        body: JSON.stringify({ monthly_limit_usd: monthlyLimitUsd, alert_threshold_pct: alertThresholdPct }),
      },
      onLocked
    ),

  dispatchTask: (
    payload: { prompt: string; agent_slug?: string | null; model_identifier?: string },
    onLocked?: (r: string) => void,
    signal?: AbortSignal
  ) =>
    apiRequest<{
      conversation_id: string;
      content: string;
      provider: string;
      model: string;
      agent_slug: string;
      task_id: string;
      requires_approval: boolean;
    }>("/api/v1/ai/tasks", { method: "POST", body: JSON.stringify(payload), signal }, onLocked),
};
