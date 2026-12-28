export type ModuleId =
  | "hud"
  | "command-centre"
  | "approvals"
  | "tasks"
  | "schedules"
  | "usage"
  | "ai-assistant"
  | "ai-models"
  | "api-testing-lab"
  | "agents"
  | "github-explorer"
  | "repo-engineering-lab"
  | "projects"
  | "voice"
  | "gestures"
  | "face-recognition"
  | "security"
  | "devices"
  | "smart-home"
  | "gmail"
  | "calendar"
  | "integrations"
  | "automation"
  | "memory"
  | "knowledge"
  | "research"
  | "files"
  | "browser"
  | "activity"
  | "live-console"
  | "analytics"
  | "settings";

export type CoreVisualState =
  | "OFFLINE"
  | "IDLE"
  | "LISTENING"
  | "PROCESSING"
  | "RESPONDING"
  | "EXECUTING"
  | "WARNING"
  | "LOCKED";

export type ProviderConnectionState =
  | "connected"
  | "checking"
  | "disconnected"
  | "authentication_failed"
  | "rate_limited"
  | "quota_exhausted"
  | "not_configured"
  | "unknown";

export interface ProviderHealthSnapshot {
  slug: string;
  display_name: string;
  state: ProviderConnectionState;
  configured: boolean;
  key_source: string;
  masked_key?: string | null;
  last_verified_at?: string | null;
  last_latency_ms?: number | null;
  last_http_status?: number | null;
  last_error_category?: string;
  last_message: string;
  discovered_models_count?: number;
  extra?: Record<string, unknown>;
}

export interface ProviderTestRunRecord {
  id: string;
  provider_slug: string;
  model_identifier: string | null;
  test_kind: string;
  prompt_preview: string;
  status: string;
  provider_state: string;
  error_category: string;
  http_status: number | null;
  latency_ms: number;
  tokens_in: number;
  tokens_out: number;
  response_preview: string;
  error_message: string | null;
  created_at: string;
}

export interface UserProfileInfo {
  id: string;
  email: string;
  username: string;
  role: string;
  display_name: string;
  callsign: string;
  hud_theme?: string;
  perspective_3d?: boolean;
  reduced_motion?: boolean;
  performance_mode?: boolean;
}

export interface SentinelState {
  session_id: string;
  state: string;
  monitoring_enabled: boolean;
  grace_seconds: number;
  remaining_grace_seconds: number;
  last_similarity: number | null;
  last_reason: string;
  sensor_healthy: boolean;
}

export interface LiveTelemetry {
  timestamp: number;
  hostname: string;
  os: string;
  arch: string;
  uptime_seconds: number;
  cpu: {
    percent: number;
    per_core: number[];
    core_count: number;
    freq_mhz: number | null;
    temp_c: number | null;
  };
  memory: {
    percent: number;
    used_gb: number;
    total_gb: number;
    available_gb: number;
  };
  network: {
    download_kbps: number;
    upload_kbps: number;
    bytes_recv_mb: number;
    bytes_sent_mb: number;
  };
  disks: Array<{
    device: string;
    mountpoint: string;
    fstype: string;
    status: string;
    total_gb: number;
    used_gb: number;
    free_gb: number;
    percent: number;
  }>;
  removable_drives: Array<{
    device: string;
    mountpoint: string;
    status: string;
    total_gb: number;
    percent: number;
  }>;
  battery: {
    percent: number;
    power_plugged: boolean;
    secsleft: number | null;
  } | null;
  top_processes: Array<{ pid: number; name: string; memory_mb: number }>;
}

export interface DatabaseCapabilityInfo {
  backend: "sqlite" | "postgres" | string;
  pool_mode?: string | null;
  fallback_active: boolean;
  fallback_reason?: string | null;
  supabase_configured: boolean;
  supabase_storage_enabled?: boolean;
  supabase_secret_set?: boolean;
  supabase_url_reachable?: boolean | null;
  supabase_project_host?: string | null;
}

export interface SystemCapabilities {
  platform: string;
  providers: Record<string, boolean>;
  audio: {
    python_mic_available: boolean;
    local_tts_available: boolean;
    offline_stt_note: string;
  };
  simulated_devices_enabled: boolean;
  sentinel_default_grace_seconds: number;
  database?: DatabaseCapabilityInfo;
}
