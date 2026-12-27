// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getSupabaseClient,
  getSupabaseConfig,
  isSupabaseConfigured,
  resetSupabaseClientForTests,
} from "../services/supabase";

describe("Supabase optional frontend client", () => {
  beforeEach(() => {
    resetSupabaseClientForTests();
    vi.stubEnv("VITE_SUPABASE_URL", "");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "");
  });

  afterEach(() => {
    resetSupabaseClientForTests();
    vi.unstubAllEnvs();
  });

  it("returns null and false when env vars are missing", () => {
    expect(getSupabaseConfig()).toBeNull();
    expect(isSupabaseConfigured()).toBe(false);
    expect(getSupabaseClient()).toBeNull();
  });

  it("rejects Supabase secret keys (sb_secret_)", () => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_secret_should_never_be_in_browser");

    expect(getSupabaseConfig()).toBeNull();
    expect(isSupabaseConfigured()).toBe(false);
    expect(getSupabaseClient()).toBeNull();
  });

  it("rejects insecure non-loopback http URLs", () => {
    vi.stubEnv("VITE_SUPABASE_URL", "http://example.supabase.co");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_key");

    expect(getSupabaseConfig()).toBeNull();
    expect(getSupabaseClient()).toBeNull();
  });

  it("accepts https project URL with publishable key and memoizes the singleton", () => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_key");

    expect(isSupabaseConfigured()).toBe(true);
    const first = getSupabaseClient();
    const second = getSupabaseClient();
    expect(first).not.toBeNull();
    expect(second).toBe(first);
  });

  it("allows loopback http URL for local Supabase CLI development", () => {
    vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_local_key");

    expect(getSupabaseConfig()).toEqual({
      url: "http://127.0.0.1:54321",
      publishableKey: "sb_publishable_local_key",
    });
    expect(getSupabaseClient()).not.toBeNull();
  });
});
