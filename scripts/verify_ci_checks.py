"""Deterministic repository hygiene, secret-leak, workflow SHA, and bundle checks for CI and local dev."""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from pathlib import Path
from typing import List

ROOT = Path(__file__).resolve().parents[1]

SECRET_PATTERNS: List[tuple[str, re.Pattern[str]]] = [
    ("OpenAI Project Key", re.compile(r"sk-proj-[A-Za-z0-9_\-]{20,}")),
    ("OpenAI Secret Key", re.compile(r"sk-[A-Za-z0-9]{20,}T3BlbkFJ[A-Za-z0-9]{10,}")),
    ("Anthropic API Key", re.compile(r"sk-ant-api[0-9]{2}-[A-Za-z0-9_\-]{20,}")),
    ("Google API Key", re.compile(r"AIza[0-9A-Za-z_\-]{30,}")),
    ("GitHub PAT", re.compile(r"(ghp|gho|github_pat)_[0-9A-Za-z_]{20,}")),
    ("Private Key Header", re.compile(r"-----BEGIN (RSA|EC|OPENSSH|PGP) PRIVATE KEY-----")),
]

FORBIDDEN_TRACKED_FILES = {".env", ".env.local", "credentials.json", "token.json"}
UNSAFE_HTML_PATTERN = re.compile(r"dangerouslySetInnerHTML")
USES_PATTERN = re.compile(r"uses:\s*([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)@([A-Za-z0-9_.-]+)")
SHA_40_PATTERN = re.compile(r"^[0-9a-f]{40}$")


def _tracked_files() -> List[Path]:
    res = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    return [ROOT / p for p in res.stdout.splitlines() if p.strip() and not p.startswith(".review/")]


def check_ci_hygiene() -> List[str]:
    errors: List[str] = []
    tracked = _tracked_files()

    for path in tracked:
        rel = path.relative_to(ROOT).as_posix()
        if path.name in FORBIDDEN_TRACKED_FILES or path.suffix in (".pem", ".key"):
            errors.append(f"Forbidden sensitive file tracked in git: {rel}")
        if not path.exists() or path.suffix in (".png", ".jpg", ".jpeg", ".ico", ".db", ".sqlite", ".tar", ".gz"):
            continue
        if rel == "scripts/verify_ci_checks.py":
            continue
        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue

        for label, pat in SECRET_PATTERNS:
            if pat.search(text):
                errors.append(f"Potential secret ({label}) detected in tracked file: {rel}")

        if rel.startswith("apps/web/src/") and UNSAFE_HTML_PATTERN.search(text):
            errors.append(f"Unsafe dangerouslySetInnerHTML found in {rel}")

    workflows_dir = ROOT / ".github" / "workflows"
    if not workflows_dir.exists():
        errors.append("Missing .github/workflows directory")
    else:
        for wf in sorted(workflows_dir.glob("*.yml")):
            wf_text = wf.read_text(encoding="utf-8")
            for action, ref in USES_PATTERN.findall(wf_text):
                if not SHA_40_PATTERN.match(ref):
                    errors.append(f"Workflow {wf.name} uses unpinned action {action}@{ref} (expected 40-char SHA)")
            if "permissions:" not in wf_text:
                errors.append(f"Workflow {wf.name} is missing explicit permissions block")

    return errors


def check_dist_bundle() -> List[str]:
    errors: List[str] = []
    dist_dir = ROOT / "apps" / "web" / "dist"
    index_html = dist_dir / "index.html"
    if not index_html.exists():
        return ["Missing apps/web/dist/index.html — run frontend build first"]

    html = index_html.read_text(encoding="utf-8")
    asset_refs = re.findall(r'(?:src|href)="/?(assets/[^"]+)"', html)
    if not asset_refs:
        errors.append("No compiled JS/CSS asset references found in dist/index.html")
    for rel_asset in asset_refs:
        if not (dist_dir / rel_asset).exists():
            errors.append(f"Referenced dist asset missing on disk: {rel_asset}")

    assets_dir = dist_dir / "assets"
    if assets_dir.exists():
        raw_js = " ".join(p.read_text(encoding="utf-8", errors="ignore") for p in assets_dir.glob("*.js"))
        for label, pat in SECRET_PATTERNS:
            if pat.search(raw_js):
                errors.append(f"Secret ({label}) leaked into compiled frontend JS bundle!")

    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify AETHER CI hygiene, secrets, and built assets.")
    parser.add_argument("--ci", action="store_true", help="Run tracked-file secret, safety, and workflow checks")
    parser.add_argument("--check-dist", action="store_true", help="Verify built apps/web/dist assets")
    args = parser.parse_args()

    run_ci = args.ci or not args.check_dist
    errors: List[str] = []
    if run_ci:
        errors.extend(check_ci_hygiene())
    if args.check_dist:
        errors.extend(check_dist_bundle())

    if errors:
        for err in errors:
            print(f"[FAIL] {err}", file=sys.stderr)
        return 1

    print("[OK] CI hygiene, workflow pinning, secret scan, and bundle checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
