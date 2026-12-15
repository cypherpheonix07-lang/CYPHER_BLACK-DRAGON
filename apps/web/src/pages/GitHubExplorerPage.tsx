import React, { useCallback, useEffect, useState } from "react";
import {
  BookmarkPlus,
  ExternalLink,
  Folder,
  GitBranch,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
} from "lucide-react";
import { HUDFrame } from "../components/hud/HUDFrame";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusIndicator,
} from "../components/hud/HudPrimitives";
import { apiRequest } from "../services/api";
import {
  mapClassificationToStatusIndicator,
  testIntegrationProvider,
  type IntegrationProviderProbe,
} from "../services/integrationServer";

interface RepoSearchItem {
  id: number;
  full_name: string;
  owner: string;
  name: string;
  description: string;
  html_url: string;
  language: string;
  stars: number;
  forks: number;
  license_spdx: string;
  topics: string[];
  updated_at: string;
}

interface RepoInspection {
  full_name: string;
  description: string;
  html_url: string;
  language: string;
  stars: number;
  forks: number;
  license_spdx: string;
  default_branch: string;
  topics: string[];
  readme_preview: string;
  tree: Array<{ name: string; type: string; size?: number }>;
  workflows: string[];
  dependencies: Record<string, string[]>;
  recent_commits: Array<{ sha: string; message: string; date: string }>;
  assessment: {
    license_spdx: string;
    license_compatible: boolean;
    has_ci_workflows: boolean;
    has_test_suite_hint: boolean;
    maintenance_status: string;
    security_posture_note: string;
    compatibility_note: string;
  };
}

export function GitHubExplorerPage({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const [query, setQuery] = useState("fastapi openai gemini");
  const [language, setLanguage] = useState("");
  const [topic, setTopic] = useState("");
  const [minStars, setMinStars] = useState(50);
  const [sort, setSort] = useState<"stars" | "updated" | "best-match">("stars");
  const [items, setItems] = useState<RepoSearchItem[]>([]);
  const [selected, setSelected] = useState<RepoInspection | null>(null);
  const [rateRemaining, setRateRemaining] = useState<number | null>(null);
  const [searching, setSearching] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteMsg, setNoteMsg] = useState<string | null>(null);
  const [ghAuthProbe, setGhAuthProbe] =
    useState<IntegrationProviderProbe | null>(null);
  const [probingGh, setProbingGh] = useState(false);

  const probeGithub8000 = useCallback(async () => {
    setProbingGh(true);
    try {
      const res = await testIntegrationProvider("github");
      setGhAuthProbe(res);
    } catch {
      setGhAuthProbe(null);
    } finally {
      setProbingGh(false);
    }
  }, []);

  const runSearch = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      setSearching(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          q: query.trim() || "fastapi openai",
          sort,
          min_stars: String(minStars),
          per_page: "12",
        });
        if (language.trim()) params.set("language", language.trim());
        if (topic.trim()) params.set("topic", topic.trim());

        const res = await apiRequest<{
          items: RepoSearchItem[];
          rate_limit_remaining: number | null;
        }>(
          `/api/v1/github/repositories/search?${params.toString()}`,
          {},
          onLockedError,
        );
        setItems(res.items);
        setRateRemaining(res.rate_limit_remaining);
      } catch (err) {
        setError(err instanceof Error ? err.message : "GitHub search failed");
      } finally {
        setSearching(false);
      }
    },
    [query, language, topic, minStars, sort, onLockedError],
  );

  useEffect(() => {
    queueMicrotask(() => {
      runSearch().catch(() => {});
      probeGithub8000().catch(() => {});
    });
  }, [runSearch, probeGithub8000]);

  const inspectRepo = async (owner: string, repo: string) => {
    setInspecting(true);
    setNoteMsg(null);
    try {
      const detail = await apiRequest<RepoInspection>(
        `/api/v1/github/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
        {},
        onLockedError,
      );
      setSelected(detail);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed loading repository details",
      );
    } finally {
      setInspecting(false);
    }
  };

  const bookmarkSelected = async () => {
    if (!selected) return;
    await apiRequest(
      "/api/v1/github/bookmarks",
      {
        method: "POST",
        body: JSON.stringify({
          full_name: selected.full_name,
          html_url: selected.html_url,
          description: selected.description,
          language: selected.language,
          stars: selected.stars,
          forks: selected.forks,
          license_spdx: selected.license_spdx,
          topics: selected.topics,
          assessment: selected.assessment,
        }),
      },
      onLockedError,
    );
    setNoteMsg(`Saved ${selected.full_name} to Repository Engineering Lab.`);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HUDFrame
        title="GITHUB REPOSITORY EXPLORER"
        subtitle="Real GitHub REST API search & read-only metadata inspection (external code never auto-executed)"
        badge={
          rateRemaining !== null ? `GH QUOTA: ${rateRemaining}` : "GITHUB API"
        }
        rightSlot={
          <div className="flex items-center gap-2">
            {ghAuthProbe && (
              <StatusIndicator
                state={mapClassificationToStatusIndicator(ghAuthProbe.result)}
                labelOverride={
                  ghAuthProbe.username
                    ? `${ghAuthProbe.result} (@${ghAuthProbe.username})`
                    : ghAuthProbe.result
                }
              />
            )}
            <button
              type="button"
              disabled={probingGh}
              onClick={probeGithub8000}
              className="aether-mono aether-os-btn-primary inline-flex items-center gap-1 px-2 py-1 text-[9.5px]"
            >
              <RefreshCw
                className={`h-2.5 w-2.5 ${probingGh ? "animate-spin" : ""}`}
              />
              :8000 AUTH
            </button>
          </div>
        }
      >
        <form
          onSubmit={runSearch}
          className="grid grid-cols-1 gap-2 sm:grid-cols-6"
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search repositories (e.g. 'litellm', 'python-genai', 'threejs')"
            className="aether-mono aether-os-input px-3 py-2 text-xs sm:col-span-2"
          />
          <input
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            placeholder="Language (Python, TypeScript)"
            className="aether-mono aether-os-input px-2.5 py-2 text-xs"
          />
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic (ai, fastapi)"
            className="aether-mono aether-os-input px-2.5 py-2 text-xs"
          />
          <select
            value={`${sort}:${minStars}`}
            onChange={(e) => {
              const [s, ms] = e.target.value.split(":");
              setSort(s as typeof sort);
              setMinStars(Number(ms));
            }}
            className="aether-mono aether-os-input px-2 py-2 text-xs"
          >
            <option value="stars:50">Sort: Stars (≥50)</option>
            <option value="stars:1000">Sort: Stars (≥1000)</option>
            <option value="updated:50">Sort: Updated</option>
            <option value="best-match:0">Sort: Relevance</option>
          </select>
          <button
            type="submit"
            disabled={searching}
            className="aether-mono aether-os-btn-solid inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold"
          >
            <Search className="h-3.5 w-3.5" /> SEARCH
          </button>
        </form>
      </HUDFrame>

      {error && <ErrorState message={error} onRetry={() => runSearch()} />}
      {noteMsg && (
        <div className="aether-mono aether-os-alert-ok px-3 py-2 text-xs">
          {noteMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-5">
          {searching ? (
            <LoadingState message="Querying GitHub Search API..." />
          ) : items.length === 0 ? (
            <EmptyState
              title="No Matching Repositories"
              description="Try broadening your language or minimum star filters."
            />
          ) : (
            items.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => inspectRepo(r.owner, r.name)}
                className="aether-os-focus w-full border p-3 text-left transition"
                style={
                  selected?.full_name === r.full_name
                    ? {
                        borderColor: "rgb(var(--os-accent-rgb))",
                        backgroundColor: "rgb(var(--os-accent-rgb) / 0.1)",
                      }
                    : {
                        borderColor: "rgb(var(--os-border-rgb) / 0.22)",
                        backgroundColor: "var(--os-bg-surface)",
                      }
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="aether-mono truncate text-xs font-semibold"
                    style={{ color: "rgb(var(--os-accent-rgb))" }}
                  >
                    {r.full_name}
                  </span>
                  <span
                    className="aether-mono flex shrink-0 items-center gap-1 text-[10px]"
                    style={{ color: "rgb(var(--os-warn-rgb))" }}
                  >
                    <Star className="h-3 w-3" /> {r.stars.toLocaleString()}
                  </span>
                </div>
                <p
                  className="mt-1 line-clamp-2 text-[11px]"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  {r.description || "No description provided."}
                </p>
                <div
                  className="aether-mono mt-2 flex flex-wrap gap-2 text-[9.5px]"
                  style={{ color: "var(--os-text-muted)" }}
                >
                  <span>{r.language}</span>
                  <span>·</span>
                  <span>{r.license_spdx}</span>
                  <span>·</span>
                  <span>
                    Updated {new Date(r.updated_at).toLocaleDateString()}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7">
          {inspecting ? (
            <LoadingState message="Inspecting repository tree, workflows & license safely..." />
          ) : !selected ? (
            <EmptyState
              title="Select a Repository to Inspect"
              description="Click any search result on the left to inspect its README, license, directory structure, CI/CD workflows, and dependency manifest safely."
            />
          ) : (
            <HUDFrame
              title={selected.full_name}
              badge={selected.license_spdx}
              rightSlot={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={bookmarkSelected}
                    className="aether-mono aether-os-btn-primary inline-flex items-center gap-1 px-2.5 py-1 text-[10px]"
                  >
                    <BookmarkPlus className="h-3 w-3" /> SAVE REF
                  </button>
                  <a
                    href={selected.html_url}
                    target="_blank"
                    rel="noreferrer"
                    className="aether-mono aether-os-btn-ghost inline-flex items-center gap-1 px-2 py-1 text-[10px]"
                  >
                    <ExternalLink className="h-3 w-3" /> GITHUB
                  </a>
                </div>
              }
            >
              <div className="space-y-3 text-xs">
                <div className="aether-os-inset p-2.5 text-[11px]">
                  <div
                    className="aether-mono mb-1 flex items-center gap-1.5"
                    style={{ color: "rgb(var(--os-ok-rgb))" }}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> SAFETY &
                    COMPATIBILITY ASSESSMENT
                  </div>
                  <p style={{ color: "var(--os-text-secondary)" }}>
                    {selected.assessment.compatibility_note}
                  </p>
                  <p
                    className="aether-mono mt-1 text-[10px]"
                    style={{ color: "rgb(var(--os-warn-rgb))" }}
                  >
                    {selected.assessment.security_posture_note}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="aether-os-inset p-2">
                    <div
                      className="aether-mono mb-1 text-[10px]"
                      style={{ color: "rgb(var(--os-accent-rgb))" }}
                    >
                      <GitBranch className="mr-1 inline h-3 w-3" /> CI/CD
                      WORKFLOWS ({selected.workflows.length})
                    </div>
                    <div
                      className="aether-mono text-[10px]"
                      style={{ color: "var(--os-text-secondary)" }}
                    >
                      {selected.workflows.length > 0
                        ? selected.workflows.join(", ")
                        : "No .github/workflows detected"}
                    </div>
                  </div>
                  <div className="aether-os-inset p-2">
                    <div
                      className="aether-mono mb-1 text-[10px]"
                      style={{ color: "rgb(var(--os-accent-rgb))" }}
                    >
                      <Folder className="mr-1 inline h-3 w-3" /> ROOT FILES (
                      {selected.tree.length})
                    </div>
                    <div
                      className="aether-mono truncate text-[10px]"
                      style={{ color: "var(--os-text-secondary)" }}
                    >
                      {selected.tree
                        .slice(0, 8)
                        .map((t) => t.name)
                        .join(", ")}
                    </div>
                  </div>
                </div>

                {Object.keys(selected.dependencies).length > 0 && (
                  <div className="aether-os-inset p-2.5">
                    <div
                      className="aether-mono mb-1 text-[10px]"
                      style={{ color: "rgb(var(--os-accent-rgb))" }}
                    >
                      MANIFEST DEPENDENCIES
                    </div>
                    {Object.entries(selected.dependencies).map(
                      ([fname, deps]) => (
                        <div
                          key={fname}
                          className="aether-mono text-[10px]"
                          style={{ color: "var(--os-text-secondary)" }}
                        >
                          <strong style={{ color: "var(--os-text-primary)" }}>
                            {fname}:
                          </strong>{" "}
                          {deps.slice(0, 12).join(", ")}
                        </div>
                      ),
                    )}
                  </div>
                )}

                <div>
                  <div
                    className="aether-mono mb-1 text-[10px]"
                    style={{ color: "var(--os-text-secondary)" }}
                  >
                    README EXCERPT
                  </div>
                  <pre className="aether-mono aether-os-inset max-h-56 overflow-auto whitespace-pre-wrap p-2.5 text-[10.5px]">
                    {selected.readme_preview || "README unavailable."}
                  </pre>
                </div>
              </div>
            </HUDFrame>
          )}
        </div>
      </div>
    </div>
  );
}
