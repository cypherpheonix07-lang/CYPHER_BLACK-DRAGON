export type ModuleId =
  | "command-centre"
  | "ai-assistant"
  | "ai-models"
  | "agents"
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
  | "files"
  | "browser"
  | "activity"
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
}
