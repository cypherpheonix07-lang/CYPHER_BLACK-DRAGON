"""GitHub REST API integration: connectivity probe, repository search, and safe read-only inspection."""

from __future__ import annotations

import base64
import json
import re
import time
import tomllib
from typing import Any, Dict, List, Optional

import httpx

from backend.aether.integrations.ai_providers.api_key_validator import sanitize_error_message
from backend.aether.integrations.ai_providers.base import ErrorCategory, ProviderState
from backend.aether.integrations.ai_providers.error_classifier import classify_provider_error

_SLUG_RE = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")
_PERMISSIVE_LICENSES = {"MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "Unlicense"}


def _gh_headers(token: Optional[str]) -> Dict[str, str]:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "AETHER-Repo-Inspector/1.0",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token and token.strip():
        headers["Authorization"] = f"Bearer {token.strip()}"
    return headers


async def probe_github_connectivity(token: Optional[str] = None) -> Dict[str, Any]:
    """Verify GitHub API reachability and optional PAT authentication without mutations."""
    t0 = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            target = "https://api.github.com/user" if (token and token.strip()) else "https://api.github.com/rate_limit"
            resp = await client.get(target, headers=_gh_headers(token))
            lat = round((time.perf_counter() - t0) * 1000, 1)
            remaining = resp.headers.get("X-RateLimit-Remaining")
            if resp.status_code == 200:
                data = resp.json()
                account = data.get("login") if token else "public_unauthenticated"
                return {
                    "state": ProviderState.CONNECTED.value,
                    "authenticated": bool(token and token.strip()),
                    "account": account,
                    "http_status": 200,
                    "latency_ms": lat,
                    "rate_limit_remaining": int(remaining) if remaining and remaining.isdigit() else None,
                    "message": f"GitHub API reachable ({account}).",
                }
            if resp.status_code == 401:
                return {
                    "state": ProviderState.AUTHENTICATION_FAILED.value,
                    "authenticated": False,
                    "http_status": 401,
                    "latency_ms": lat,
                    "error_category": ErrorCategory.AUTHENTICATION_FAILED.value,
                    "message": "GitHub personal access token rejected (HTTP 401).",
                }
            if resp.status_code in (403, 429):
                return {
                    "state": ProviderState.RATE_LIMITED.value,
                    "authenticated": False,
                    "http_status": resp.status_code,
                    "latency_ms": lat,
                    "error_category": ErrorCategory.RATE_LIMITED.value,
                    "message": f"GitHub API rate limit encountered (HTTP {resp.status_code}).",
                }
            return {
                "state": ProviderState.DISCONNECTED.value,
                "http_status": resp.status_code,
                "latency_ms": lat,
                "message": f"GitHub API returned HTTP {resp.status_code}.",
            }
    except Exception as exc:
        lat = round((time.perf_counter() - t0) * 1000, 1)
        state, cat, status_code, msg = classify_provider_error(exc, "GitHub", explicit_secret=token)
        return {
            "state": state.value,
            "error_category": cat.value,
            "http_status": status_code,
            "latency_ms": lat,
            "message": msg,
        }


async def search_github_repositories(
    *,
    query: str,
    language: Optional[str] = None,
    topic: Optional[str] = None,
    min_stars: int = 0,
    sort: str = "stars",
    per_page: int = 15,
    token: Optional[str] = None,
) -> Dict[str, Any]:
    """Query genuine GitHub Search Repositories API without fabricating metadata."""
    q_parts = [query.strip() or "fastapi openai gemini"]
    if language and language.strip():
        q_parts.append(f"language:{language.strip()}")
    if topic and topic.strip():
        q_parts.append(f"topic:{topic.strip()}")
    if min_stars > 0:
        q_parts.append(f"stars:>={min_stars}")
    full_query = " ".join(q_parts)

    sort_param = sort if sort in ("stars", "updated", "forks") else "best-match"
    params: Dict[str, Any] = {"q": full_query, "per_page": min(max(per_page, 1), 30)}
    if sort_param != "best-match":
        params["sort"] = sort_param
        params["order"] = "desc"

    t0 = time.perf_counter()
    async with httpx.AsyncClient(timeout=12.0) as client:
        resp = await client.get(
            "https://api.github.com/search/repositories",
            params=params,
            headers=_gh_headers(token),
        )
        lat = round((time.perf_counter() - t0) * 1000, 1)
        if resp.status_code >= 400:
            raise httpx.HTTPStatusError(
                sanitize_error_message(f"GitHub search HTTP {resp.status_code}", token),
                request=resp.request,
                response=resp,
            )
        payload = resp.json()
        remaining = resp.headers.get("X-RateLimit-Remaining")
        items = [
            {
                "id": item.get("id"),
                "full_name": item.get("full_name"),
                "owner": (item.get("owner") or {}).get("login"),
                "name": item.get("name"),
                "description": item.get("description") or "",
                "html_url": item.get("html_url"),
                "language": item.get("language") or "Unknown",
                "stars": int(item.get("stargazers_count") or 0),
                "forks": int(item.get("forks_count") or 0),
                "open_issues": int(item.get("open_issues_count") or 0),
                "license_spdx": ((item.get("license") or {}).get("spdx_id")) or "Unknown",
                "topics": item.get("topics") or [],
                "updated_at": item.get("updated_at"),
                "pushed_at": item.get("pushed_at"),
                "archived": bool(item.get("archived")),
            }
            for item in payload.get("items", [])
        ]
        return {
            "query": full_query,
            "total_count": int(payload.get("total_count") or 0),
            "latency_ms": lat,
            "rate_limit_remaining": int(remaining) if remaining and remaining.isdigit() else None,
            "items": items,
        }


def _parse_manifest_dependencies(filename: str, text: str) -> List[str]:
    try:
        if filename == "package.json":
            data = json.loads(text)
            deps = list((data.get("dependencies") or {}).keys())
            dev_deps = list((data.get("devDependencies") or {}).keys())
            return deps[:20] + [f"{d} (dev)" for d in dev_deps[:10]]
        if filename == "pyproject.toml":
            data = tomllib.loads(text)
            deps = (data.get("project") or {}).get("dependencies") or []
            return [str(d) for d in deps[:25]]
        if filename == "requirements.txt":
            lines = [ln.strip() for ln in text.splitlines() if ln.strip() and not ln.strip().startswith("#")]
            return lines[:25]
    except Exception:
        return []
    return []


async def inspect_github_repository(
    *,
    owner: str,
    repo: str,
    token: Optional[str] = None,
) -> Dict[str, Any]:
    """Fetch read-only repository metadata, tree, workflows, README, dependencies & engineering assessment."""
    if not _SLUG_RE.match(owner) or not _SLUG_RE.match(repo):
        raise ValueError("Invalid repository owner or name identifier.")

    base = f"https://api.github.com/repos/{owner}/{repo}"
    headers = _gh_headers(token)
    t0 = time.perf_counter()

    async with httpx.AsyncClient(timeout=12.0) as client:
        repo_resp = await client.get(base, headers=headers)
        if repo_resp.status_code >= 400:
            raise httpx.HTTPStatusError(
                sanitize_error_message(f"GitHub repo HTTP {repo_resp.status_code}", token),
                request=repo_resp.request,
                response=repo_resp,
            )
        meta = repo_resp.json()

        readme_text = ""
        tree_entries: List[Dict[str, Any]] = []
        workflows: List[str] = []
        dependencies: Dict[str, List[str]] = {}
        recent_commits: List[Dict[str, Any]] = []

        # Concurrent safe read-only probes
        readme_r = await client.get(f"{base}/readme", headers=headers)
        if readme_r.status_code == 200:
            content_b64 = readme_r.json().get("content", "")
            if content_b64:
                readme_text = base64.b64decode(content_b64).decode("utf-8", errors="ignore")[:8000]

        tree_r = await client.get(f"{base}/contents", headers=headers)
        if tree_r.status_code == 200 and isinstance(tree_r.json(), list):
            for entry in tree_r.json()[:40]:
                name = str(entry.get("name") or "")
                tree_entries.append({"name": name, "type": entry.get("type"), "size": entry.get("size")})
                if name in ("package.json", "pyproject.toml", "requirements.txt") and entry.get("type") == "file":
                    f_r = await client.get(f"{base}/contents/{name}", headers=headers)
                    if f_r.status_code == 200:
                        fc = f_r.json().get("content", "")
                        if fc:
                            decoded = base64.b64decode(fc).decode("utf-8", errors="ignore")
                            dependencies[name] = _parse_manifest_dependencies(name, decoded)

        wf_r = await client.get(f"{base}/contents/.github/workflows", headers=headers)
        if wf_r.status_code == 200 and isinstance(wf_r.json(), list):
            workflows = [str(w.get("name")) for w in wf_r.json() if w.get("name")]

        commits_r = await client.get(f"{base}/commits", params={"per_page": 5}, headers=headers)
        if commits_r.status_code == 200 and isinstance(commits_r.json(), list):
            for c in commits_r.json():
                commit_obj = c.get("commit") or {}
                recent_commits.append(
                    {
                        "sha": str(c.get("sha") or "")[:8],
                        "message": str(commit_obj.get("message") or "").splitlines()[0][:100],
                        "date": (commit_obj.get("committer") or {}).get("date"),
                    }
                )

    lat = round((time.perf_counter() - t0) * 1000, 1)
    license_spdx = ((meta.get("license") or {}).get("spdx_id")) or "Unknown"
    stars = int(meta.get("stargazers_count") or 0)
    archived = bool(meta.get("archived"))

    has_tests_dir = any(e["name"].lower() in ("tests", "test", "__tests__") for e in tree_entries)
    permissive = license_spdx in _PERMISSIVE_LICENSES
    assessment = {
        "license_spdx": license_spdx,
        "license_compatible": permissive,
        "has_ci_workflows": len(workflows) > 0,
        "has_test_suite_hint": has_tests_dir or any("pytest" in d or "vitest" in d for dl in dependencies.values() for d in dl),
        "archived": archived,
        "maintenance_status": "archived" if archived else ("active" if recent_commits else "unknown"),
        "security_posture_note": "Read-only inspection complete. External code is never executed automatically; verify dependency pins & workflows before adoption.",
        "compatibility_note": (
            f"Primary language {meta.get('language') or 'Unknown'}; license {license_spdx} "
            f"({'permissive' if permissive else 'verify licensing terms'}). "
            f"Stars: {stars}."
        ),
    }

    return {
        "full_name": meta.get("full_name"),
        "description": meta.get("description") or "",
        "html_url": meta.get("html_url"),
        "language": meta.get("language") or "Unknown",
        "stars": stars,
        "forks": int(meta.get("forks_count") or 0),
        "open_issues": int(meta.get("open_issues_count") or 0),
        "default_branch": meta.get("default_branch") or "main",
        "topics": meta.get("topics") or [],
        "license_spdx": license_spdx,
        "pushed_at": meta.get("pushed_at"),
        "updated_at": meta.get("updated_at"),
        "latency_ms": lat,
        "readme_preview": readme_text,
        "tree": tree_entries,
        "workflows": workflows,
        "dependencies": dependencies,
        "recent_commits": recent_commits,
        "assessment": assessment,
    }
