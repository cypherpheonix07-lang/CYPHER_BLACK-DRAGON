# CI/CD Workflows Guide

All workflows in `.github/workflows/` follow least-privilege security controls:
- Top-level `permissions: contents: read`
- Immutable 40-character SHA action pinning verified automatically by `scripts/verify_ci_checks.py --ci`
- Concurrency cancellation and job timeouts

## Workflows
1. `.github/workflows/ci.yml`: Runs hygiene/secret scan, `ruff`, `mypy`, `pytest tests -v`, `tsc --noEmit`, `vitest run`, `vite build`, and `--check-dist`.
2. `.github/workflows/api-integration-tests.yml`: Runs mocked OpenAI/Gemini/GitHub provider integration tests on PRs; guards live secret probes behind non-PR push/manual `workflow_dispatch` events.
3. `.github/workflows/security-scan.yml`: Runs tracked-file secret scans, `dangerouslySetInnerHTML` checks, SSRF/encryption boundary tests.
4. `.github/workflows/dependency-audit.yml`: Verifies Python `pip check` and `npm audit --omit=dev --audit-level=high`.
