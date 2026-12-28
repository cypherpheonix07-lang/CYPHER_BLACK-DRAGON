-- Generated deterministically by scripts/generate_supabase_sql.py
-- Source: services/aether_core/db/models.py (33 ORM tables)
-- Alembic revision parity: 7c3e9a1f4b28
-- Security model: AETHER uses local Argon2id/JWT auth and connects directly as
-- Postgres. Every public table has RLS enabled with ZERO policies and explicit
-- REVOKE ALL from PUBLIC, anon, and authenticated (fail-closed Data API lockout).

BEGIN;

-- ============================================================================
-- 1. Core AETHER Tables (33 tables in FK dependency order)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ai_agents (
	id VARCHAR(36) NOT NULL, 
	slug VARCHAR(64) NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	description TEXT NOT NULL, 
	system_prompt TEXT NOT NULL, 
	allowed_tools JSON NOT NULL, 
	preferred_model VARCHAR(120), 
	requires_approval_for_mutations BOOLEAN NOT NULL, 
	is_enabled BOOLEAN NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (slug)
);

CREATE TABLE IF NOT EXISTS public.ai_models (
	id VARCHAR(36) NOT NULL, 
	provider_slug VARCHAR(40) NOT NULL, 
	model_identifier VARCHAR(120) NOT NULL, 
	display_name VARCHAR(120) NOT NULL, 
	task_specialty VARCHAR(64) NOT NULL, 
	context_window INTEGER NOT NULL, 
	input_cost_per_1m FLOAT NOT NULL, 
	output_cost_per_1m FLOAT NOT NULL, 
	is_default BOOLEAN NOT NULL, 
	is_enabled BOOLEAN NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (model_identifier)
);
CREATE INDEX IF NOT EXISTS ix_ai_models_provider_slug ON public.ai_models (provider_slug);

CREATE TABLE IF NOT EXISTS public.ai_providers (
	id VARCHAR(36) NOT NULL, 
	slug VARCHAR(40) NOT NULL, 
	display_name VARCHAR(80) NOT NULL, 
	is_enabled BOOLEAN NOT NULL, 
	is_local BOOLEAN NOT NULL, 
	encrypted_api_key TEXT, 
	base_url VARCHAR(255), 
	priority INTEGER NOT NULL, 
	health_status VARCHAR(32) NOT NULL, 
	last_latency_ms FLOAT, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (slug)
);

CREATE TABLE IF NOT EXISTS public.application_settings (
	key VARCHAR(80) NOT NULL, 
	value_json JSON NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (key)
);

CREATE TABLE IF NOT EXISTS public.devices (
	id VARCHAR(36) NOT NULL, 
	external_id VARCHAR(120) NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	category VARCHAR(40) NOT NULL, 
	room VARCHAR(64) NOT NULL, 
	adapter_type VARCHAR(32) NOT NULL, 
	is_simulated BOOLEAN NOT NULL, 
	is_online BOOLEAN NOT NULL, 
	state_json JSON NOT NULL, 
	capabilities JSON NOT NULL, 
	requires_confirmation BOOLEAN NOT NULL, 
	energy_watts FLOAT NOT NULL, 
	last_communication_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (external_id)
);

CREATE TABLE IF NOT EXISTS public.gesture_profiles (
	id VARCHAR(36) NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	label VARCHAR(64) NOT NULL, 
	action VARCHAR(80) NOT NULL, 
	is_default BOOLEAN NOT NULL, 
	is_enabled BOOLEAN NOT NULL, 
	requires_confirmation BOOLEAN NOT NULL, 
	sensitivity FLOAT NOT NULL, 
	model_version INTEGER NOT NULL, 
	accuracy_score FLOAT, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (name)
);

CREATE TABLE IF NOT EXISTS public.integrations (
	id VARCHAR(36) NOT NULL, 
	slug VARCHAR(48) NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	category VARCHAR(40) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	required_scopes JSON NOT NULL, 
	available_actions JSON NOT NULL, 
	config_json JSON NOT NULL, 
	health_message VARCHAR(255) NOT NULL, 
	last_sync_at TIMESTAMP WITH TIME ZONE, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (slug)
);

CREATE TABLE IF NOT EXISTS public.users (
	id VARCHAR(36) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	username VARCHAR(80) NOT NULL, 
	role VARCHAR(32) NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	is_primary BOOLEAN NOT NULL, 
	recovery_code_hash VARCHAR(255), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (username)
);
CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON public.users (email);

CREATE TABLE IF NOT EXISTS public.webauthn_challenges (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36), 
	flow_type VARCHAR(24) NOT NULL, 
	challenge_b64 VARCHAR(255) NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.agent_tasks (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	agent_slug VARCHAR(64) NOT NULL, 
	title VARCHAR(200) NOT NULL, 
	input_prompt TEXT NOT NULL, 
	plan_steps JSON NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	requires_approval BOOLEAN NOT NULL, 
	approved_by_user BOOLEAN, 
	result_summary TEXT, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	completed_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_agent_tasks_status ON public.agent_tasks (status);
CREATE INDEX IF NOT EXISTS ix_agent_tasks_user_id ON public.agent_tasks (user_id);

CREATE TABLE IF NOT EXISTS public.audit_logs (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36), 
	actor VARCHAR(64) NOT NULL, 
	action VARCHAR(80) NOT NULL, 
	resource VARCHAR(120) NOT NULL, 
	outcome VARCHAR(24) NOT NULL, 
	details JSON NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_audit_logs_action ON public.audit_logs (action);
CREATE INDEX IF NOT EXISTS ix_audit_logs_created_at ON public.audit_logs (created_at);
CREATE INDEX IF NOT EXISTS ix_audit_logs_user_id ON public.audit_logs (user_id);

CREATE TABLE IF NOT EXISTS public.authentication_credentials (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	cred_type VARCHAR(32) NOT NULL, 
	secret_hash TEXT, 
	webauthn_credential_id VARCHAR(512), 
	webauthn_public_key TEXT, 
	webauthn_sign_count INTEGER NOT NULL, 
	transports JSON, 
	label VARCHAR(120) NOT NULL, 
	is_enabled BOOLEAN NOT NULL, 
	last_used_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE, 
	UNIQUE (webauthn_credential_id)
);
CREATE INDEX IF NOT EXISTS ix_authentication_credentials_user_id ON public.authentication_credentials (user_id);

CREATE TABLE IF NOT EXISTS public.automations (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	description TEXT NOT NULL, 
	is_enabled BOOLEAN NOT NULL, 
	trigger_type VARCHAR(40) NOT NULL, 
	trigger_config JSON NOT NULL, 
	conditions JSON NOT NULL, 
	ai_processing JSON NOT NULL, 
	actions JSON NOT NULL, 
	requires_approval BOOLEAN NOT NULL, 
	max_retries INTEGER NOT NULL, 
	last_run_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_automations_user_id ON public.automations (user_id);

CREATE TABLE IF NOT EXISTS public.conversations (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	title VARCHAR(200) NOT NULL, 
	agent_slug VARCHAR(64) NOT NULL, 
	model_id VARCHAR(120), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_conversations_user_id ON public.conversations (user_id);

CREATE TABLE IF NOT EXISTS public.device_commands (
	id VARCHAR(36) NOT NULL, 
	device_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36), 
	command VARCHAR(64) NOT NULL, 
	params JSON NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	acknowledged BOOLEAN NOT NULL, 
	result_message VARCHAR(255), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	completed_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(device_id) REFERENCES public.devices (id) ON DELETE CASCADE, 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_device_commands_device_id ON public.device_commands (device_id);

CREATE TABLE IF NOT EXISTS public.device_events (
	id VARCHAR(36) NOT NULL, 
	device_id VARCHAR(36) NOT NULL, 
	event_type VARCHAR(64) NOT NULL, 
	payload JSON NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(device_id) REFERENCES public.devices (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_device_events_created_at ON public.device_events (created_at);
CREATE INDEX IF NOT EXISTS ix_device_events_device_id ON public.device_events (device_id);

CREATE TABLE IF NOT EXISTS public.face_templates (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	label VARCHAR(80) NOT NULL, 
	encrypted_embedding TEXT NOT NULL, 
	algorithm VARCHAR(64) NOT NULL, 
	quality_score FLOAT NOT NULL, 
	sample_count INTEGER NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_face_templates_user_id ON public.face_templates (user_id);

CREATE TABLE IF NOT EXISTS public.gesture_samples (
	id VARCHAR(36) NOT NULL, 
	profile_id VARCHAR(36) NOT NULL, 
	label VARCHAR(64) NOT NULL, 
	landmarks_json JSON NOT NULL, 
	features_json JSON NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(profile_id) REFERENCES public.gesture_profiles (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_gesture_samples_profile_id ON public.gesture_samples (profile_id);

CREATE TABLE IF NOT EXISTS public.github_repo_bookmarks (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	full_name VARCHAR(180) NOT NULL, 
	html_url VARCHAR(255) NOT NULL, 
	description TEXT NOT NULL, 
	language VARCHAR(64) NOT NULL, 
	stars INTEGER NOT NULL, 
	forks INTEGER NOT NULL, 
	license_spdx VARCHAR(64) NOT NULL, 
	topics_json JSON NOT NULL, 
	notes TEXT NOT NULL, 
	assessment_json JSON NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_github_repo_bookmarks_user_id ON public.github_repo_bookmarks (user_id);

CREATE TABLE IF NOT EXISTS public.memory_entries (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	memory_type VARCHAR(24) NOT NULL, 
	category VARCHAR(40) NOT NULL, 
	title VARCHAR(180) NOT NULL, 
	content TEXT NOT NULL, 
	tags JSON NOT NULL, 
	embedding JSON NOT NULL, 
	user_approved BOOLEAN NOT NULL, 
	retention_days INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_memory_entries_user_id ON public.memory_entries (user_id);
CREATE INDEX IF NOT EXISTS ix_memory_user_type ON public.memory_entries (user_id, memory_type);

CREATE TABLE IF NOT EXISTS public.notifications (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36), 
	title VARCHAR(160) NOT NULL, 
	message TEXT NOT NULL, 
	severity VARCHAR(16) NOT NULL, 
	source VARCHAR(48) NOT NULL, 
	is_read BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_notifications_created_at ON public.notifications (created_at);
CREATE INDEX IF NOT EXISTS ix_notifications_user_id ON public.notifications (user_id);

CREATE TABLE IF NOT EXISTS public.oauth_credentials (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	provider VARCHAR(40) NOT NULL, 
	account_email VARCHAR(255), 
	encrypted_access_token TEXT NOT NULL, 
	encrypted_refresh_token TEXT, 
	scopes JSON NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE, 
	verified_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_oauth_user_provider UNIQUE (user_id, provider), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_oauth_credentials_user_id ON public.oauth_credentials (user_id);

CREATE TABLE IF NOT EXISTS public.project_workspace_items (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	name VARCHAR(140) NOT NULL, 
	description TEXT NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	progress_pct INTEGER NOT NULL, 
	build_status VARCHAR(32) NOT NULL, 
	repo_full_name VARCHAR(180), 
	notes TEXT NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_project_workspace_items_user_id ON public.project_workspace_items (user_id);

CREATE TABLE IF NOT EXISTS public.provider_test_runs (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36), 
	provider_slug VARCHAR(40) NOT NULL, 
	model_identifier VARCHAR(120), 
	test_kind VARCHAR(32) NOT NULL, 
	prompt_preview VARCHAR(240) NOT NULL, 
	status VARCHAR(24) NOT NULL, 
	provider_state VARCHAR(32) NOT NULL, 
	error_category VARCHAR(32) NOT NULL, 
	http_status INTEGER, 
	latency_ms FLOAT NOT NULL, 
	tokens_in INTEGER NOT NULL, 
	tokens_out INTEGER NOT NULL, 
	response_preview TEXT NOT NULL, 
	error_message TEXT, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_provider_test_runs_created_at ON public.provider_test_runs (created_at);
CREATE INDEX IF NOT EXISTS ix_provider_test_runs_provider_slug ON public.provider_test_runs (provider_slug);
CREATE INDEX IF NOT EXISTS ix_provider_test_runs_user_id ON public.provider_test_runs (user_id);

CREATE TABLE IF NOT EXISTS public.security_events (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36), 
	session_id VARCHAR(36), 
	event_type VARCHAR(64) NOT NULL, 
	severity VARCHAR(16) NOT NULL, 
	summary VARCHAR(255) NOT NULL, 
	details JSON NOT NULL, 
	ip_address VARCHAR(64), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_security_events_created_at ON public.security_events (created_at);
CREATE INDEX IF NOT EXISTS ix_security_events_event_type ON public.security_events (event_type);
CREATE INDEX IF NOT EXISTS ix_security_events_user_id ON public.security_events (user_id);

CREATE TABLE IF NOT EXISTS public.sessions (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	device_label VARCHAR(120) NOT NULL, 
	ip_address VARCHAR(64) NOT NULL, 
	auth_method VARCHAR(32) NOT NULL, 
	face_verified BOOLEAN NOT NULL, 
	is_locked BOOLEAN NOT NULL, 
	lock_reason VARCHAR(255), 
	locked_at TIMESTAMP WITH TIME ZONE, 
	sentinel_state VARCHAR(32) NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	revoked_at TIMESTAMP WITH TIME ZONE, 
	last_activity_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_sessions_is_locked ON public.sessions (is_locked);
CREATE INDEX IF NOT EXISTS ix_sessions_user_id ON public.sessions (user_id);

CREATE TABLE IF NOT EXISTS public.trusted_devices (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	device_name VARCHAR(120) NOT NULL, 
	device_kind VARCHAR(32) NOT NULL, 
	fingerprint_hash VARCHAR(128) NOT NULL, 
	pairing_token_hash VARCHAR(128), 
	is_trusted BOOLEAN NOT NULL, 
	last_ip VARCHAR(64), 
	last_seen_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_trusted_devices_user_id ON public.trusted_devices (user_id);

CREATE TABLE IF NOT EXISTS public.user_notes (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	title VARCHAR(160) NOT NULL, 
	content TEXT NOT NULL, 
	pinned BOOLEAN NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_user_notes_user_id ON public.user_notes (user_id);

CREATE TABLE IF NOT EXISTS public.user_profiles (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	display_name VARCHAR(120) NOT NULL, 
	callsign VARCHAR(40) NOT NULL, 
	timezone_name VARCHAR(64) NOT NULL, 
	hud_theme VARCHAR(32) NOT NULL, 
	perspective_3d BOOLEAN NOT NULL, 
	reduced_motion BOOLEAN NOT NULL, 
	performance_mode BOOLEAN NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (user_id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.voice_preferences (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	mode VARCHAR(32) NOT NULL, 
	language VARCHAR(24) NOT NULL, 
	tts_enabled BOOLEAN NOT NULL, 
	tts_voice VARCHAR(120) NOT NULL, 
	speech_rate FLOAT NOT NULL, 
	wake_word VARCHAR(48) NOT NULL, 
	require_confirm_sensitive BOOLEAN NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (user_id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.agent_executions (
	id VARCHAR(36) NOT NULL, 
	task_id VARCHAR(36) NOT NULL, 
	agent_slug VARCHAR(64) NOT NULL, 
	tool_name VARCHAR(80), 
	status VARCHAR(32) NOT NULL, 
	latency_ms FLOAT NOT NULL, 
	output_payload JSON NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(task_id) REFERENCES public.agent_tasks (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_agent_executions_task_id ON public.agent_executions (task_id);

CREATE TABLE IF NOT EXISTS public.automation_executions (
	id VARCHAR(36) NOT NULL, 
	automation_id VARCHAR(36) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	trigger_payload JSON NOT NULL, 
	step_logs JSON NOT NULL, 
	error_message TEXT, 
	started_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	finished_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(automation_id) REFERENCES public.automations (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_automation_executions_automation_id ON public.automation_executions (automation_id);

CREATE TABLE IF NOT EXISTS public.messages (
	id VARCHAR(36) NOT NULL, 
	conversation_id VARCHAR(36) NOT NULL, 
	role VARCHAR(24) NOT NULL, 
	content TEXT NOT NULL, 
	provider VARCHAR(40), 
	model_name VARCHAR(120), 
	agent_slug VARCHAR(64), 
	tokens_in INTEGER NOT NULL, 
	tokens_out INTEGER NOT NULL, 
	estimated_cost_usd FLOAT NOT NULL, 
	latency_ms FLOAT NOT NULL, 
	meta JSON NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(conversation_id) REFERENCES public.conversations (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_messages_conversation_id ON public.messages (conversation_id);
CREATE INDEX IF NOT EXISTS ix_messages_created_at ON public.messages (created_at);

-- ============================================================================
-- 2. Alembic Version Tracking (seeded idempotently to 7c3e9a1f4b28)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.alembic_version (
	version_num VARCHAR(32) NOT NULL,
	CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);

INSERT INTO public.alembic_version (version_num)
SELECT '7c3e9a1f4b28'
WHERE NOT EXISTS (SELECT 1 FROM public.alembic_version);

-- ============================================================================
-- 3. Fail-Closed Row Level Security & Data API Role Lockout
--    (33 ORM tables + alembic_version)
-- ============================================================================

ALTER TABLE public.agent_executions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.agent_executions FROM PUBLIC, anon, authenticated;
ALTER TABLE public.agent_tasks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.agent_tasks FROM PUBLIC, anon, authenticated;
ALTER TABLE public.ai_agents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_agents FROM PUBLIC, anon, authenticated;
ALTER TABLE public.ai_models ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_models FROM PUBLIC, anon, authenticated;
ALTER TABLE public.ai_providers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_providers FROM PUBLIC, anon, authenticated;
ALTER TABLE public.application_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.application_settings FROM PUBLIC, anon, authenticated;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;
ALTER TABLE public.authentication_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.authentication_credentials FROM PUBLIC, anon, authenticated;
ALTER TABLE public.automation_executions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.automation_executions FROM PUBLIC, anon, authenticated;
ALTER TABLE public.automations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.automations FROM PUBLIC, anon, authenticated;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.conversations FROM PUBLIC, anon, authenticated;
ALTER TABLE public.device_commands ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.device_commands FROM PUBLIC, anon, authenticated;
ALTER TABLE public.device_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.device_events FROM PUBLIC, anon, authenticated;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.devices FROM PUBLIC, anon, authenticated;
ALTER TABLE public.face_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.face_templates FROM PUBLIC, anon, authenticated;
ALTER TABLE public.gesture_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.gesture_profiles FROM PUBLIC, anon, authenticated;
ALTER TABLE public.gesture_samples ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.gesture_samples FROM PUBLIC, anon, authenticated;
ALTER TABLE public.github_repo_bookmarks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.github_repo_bookmarks FROM PUBLIC, anon, authenticated;
ALTER TABLE public.integrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.integrations FROM PUBLIC, anon, authenticated;
ALTER TABLE public.memory_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.memory_entries FROM PUBLIC, anon, authenticated;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.messages FROM PUBLIC, anon, authenticated;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.notifications FROM PUBLIC, anon, authenticated;
ALTER TABLE public.oauth_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.oauth_credentials FROM PUBLIC, anon, authenticated;
ALTER TABLE public.project_workspace_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.project_workspace_items FROM PUBLIC, anon, authenticated;
ALTER TABLE public.provider_test_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.provider_test_runs FROM PUBLIC, anon, authenticated;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.security_events FROM PUBLIC, anon, authenticated;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sessions FROM PUBLIC, anon, authenticated;
ALTER TABLE public.trusted_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.trusted_devices FROM PUBLIC, anon, authenticated;
ALTER TABLE public.user_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_notes FROM PUBLIC, anon, authenticated;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_profiles FROM PUBLIC, anon, authenticated;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
ALTER TABLE public.voice_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.voice_preferences FROM PUBLIC, anon, authenticated;
ALTER TABLE public.webauthn_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.webauthn_challenges FROM PUBLIC, anon, authenticated;
ALTER TABLE public.alembic_version ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.alembic_version FROM PUBLIC, anon, authenticated;

COMMIT;
