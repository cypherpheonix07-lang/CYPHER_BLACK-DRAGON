# GitHub Repository Explorer Setup Guide

## 1. Optional Token Configuration
GitHub Search & Repository Inspection (`https://api.github.com`) work immediately for public repositories without credentials (rate-limited at 60 requests/hour by GitHub).
To increase hourly limits or verify user identity cleanly, add an optional read-only Personal Access Token to `.env` or connect via **Digital Integrations → GitHub**:

```env
GITHUB_TOKEN=github_pat_...
```

## 2. Read-Only Safety Guarantee
The GitHub backend only fetches JSON REST metadata (`/search/repositories`, `/repos/{owner}/{repo}`, `/readme`, `/contents/.github/workflows`, `/commits`). AETHER **never** clones, installs, or executes untrusted external code.
