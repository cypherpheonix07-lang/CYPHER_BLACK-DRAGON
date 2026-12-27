# AETHER Integration Register

> **Historical baseline (`2026-11-26`):** Matches archived [AETHER_INTEGRATION_REGISTER.md](../archive/root-reports/AETHER_INTEGRATION_REGISTER.md) with adapter-level verification notes. See [API_PROVIDER_VERIFICATION.md](API_PROVIDER_VERIFICATION.md) for later live probe results.
Every external provider or hardware sensor reports live status (`IMPLEMENTED`, `LOCAL_OFFLINE`, `SIMULATED`, `REQUIRES_CREDENTIALS`, or `HARDWARE_UNAVAILABLE`) via `/api/v1/integrations/status` and `/api/v1/system/capabilities`.
