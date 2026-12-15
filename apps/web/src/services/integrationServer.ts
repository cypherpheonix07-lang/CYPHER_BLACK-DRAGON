const metaEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;

export const INTEGRATION_SERVER_BASE_URL =
  metaEnv?.VITE_INTEGRATION_SERVER_URL?.trim() || "http://127.0.0.1:8000";

export type IntegrationClassification =
  | "AUTHENTICATED"
  | "NOT_CONFIGURED"
  | "INVALID_OR_REVOKED_CREDENTIAL"
  | "PERMISSION_DENIED"
  | "RATE_LIMIT_OR_QUOTA_EXCEEDED"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "ENDPOINT_OR_MODEL_NOT_FOUND"
  | "UPSTREAM_ERROR";

export interface IntegrationHealthResponse {
  status: string;
  service: string;
  app_env: string;
  timestamp: number;
}

export interface IntegrationConfigStatusResponse {
  app_env: string;
  openai_configured: boolean;
  gemini_configured: boolean;
  github_configured: boolean;
  openai_test_model: string;
  gemini_test_model: string;
}

export interface IntegrationProviderProbe {
  provider: "openai" | "gemini" | "github";
  result: IntegrationClassification;
  configured: boolean;
  http_status: number | null;
  latency_ms: number;
  message: string;
  configured_model?: string;
  configured_model_available?: boolean;
  models_count?: number;
  sample_models?: string[];
  username?: string | null;
  rate_limit_remaining?: number | null;
}

export interface IntegrationTestAllResponse {
  results: {
    openai: IntegrationProviderProbe;
    gemini: IntegrationProviderProbe;
    github: IntegrationProviderProbe;
  };
  summary: {
    total: number;
    authenticated: number;
    timestamp: number;
  };
}

export interface IntegrationGenerateResponse {
  provider: "openai" | "gemini";
  model: string;
  result: IntegrationClassification;
  http_status: number | null;
  latency_ms: number;
  output_text: string;
  usage: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  message: string;
}

async function integrationFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(`${INTEGRATION_SERVER_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!resp.ok) {
    throw new Error(`Integration server HTTP ${resp.status}`);
  }
  return (await resp.json()) as T;
}

export function fetchIntegrationHealth(): Promise<IntegrationHealthResponse> {
  return integrationFetch<IntegrationHealthResponse>("/health");
}

export function fetchIntegrationConfigStatus(): Promise<IntegrationConfigStatusResponse> {
  return integrationFetch<IntegrationConfigStatusResponse>("/config/status");
}

export function testIntegrationProvider(
  provider: "openai" | "gemini" | "github"
): Promise<IntegrationProviderProbe> {
  return integrationFetch<IntegrationProviderProbe>(`/test/${provider}`);
}

export function testAllIntegrationProviders(): Promise<IntegrationTestAllResponse> {
  return integrationFetch<IntegrationTestAllResponse>("/test/all");
}

export function runIntegrationGenerate(
  provider: "openai" | "gemini",
  prompt: string,
  model?: string
): Promise<IntegrationGenerateResponse> {
  return integrationFetch<IntegrationGenerateResponse>(`/test/${provider}/generate`, {
    method: "POST",
    body: JSON.stringify({ prompt, model: model || null }),
  });
}

export function mapClassificationToStatusIndicator(result: IntegrationClassification): string {
  switch (result) {
    case "AUTHENTICATED":
      return "connected";
    case "NOT_CONFIGURED":
      return "not_configured";
    case "INVALID_OR_REVOKED_CREDENTIAL":
    case "PERMISSION_DENIED":
      return "authentication_failed";
    case "RATE_LIMIT_OR_QUOTA_EXCEEDED":
      return "rate_limited";
    default:
      return "disconnected";
  }
}
