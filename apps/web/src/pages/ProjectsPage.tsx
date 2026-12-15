import React, { useCallback, useEffect, useState } from "react";
import { FolderKanban, GitBranch, Plus, Search, Trash2 } from "lucide-react";
import { HUDFrame } from "../components/hud/HUDFrame";
import { EmptyState, LoadingState, MetricWidget } from "../components/hud/HudPrimitives";
import { apiRequest } from "../services/api";

interface ProjectItem {
  id: string;
  name: string;
  description: string;
  status: string;
  progress_pct: number;
  build_status: string;
  repo_full_name: string | null;
  notes: string;
  updated_at: string;
}

export function ProjectsPage({ onLockedError }: { onLockedError: (r: string) => void }) {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [repoName, setRepoName] = useState("");
  const [progress, setProgress] = useState(25);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const q = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
      const res = await apiRequest<{ projects: ProjectItem[] }>(`/api/v1/projects${q}`, {}, onLockedError);
      setProjects(res.projects);
    } finally {
      setLoading(false);
    }
  }, [search, onLockedError]);

  useEffect(() => {
    load().catch(() => setLoading(false));
  }, [load]);

  const createProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await apiRequest(
      "/api/v1/projects",
      {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          status: "active",
          progress_pct: progress,
          build_status: "passing",
          repo_full_name: repoName.trim() || null,
        }),
      },
      onLockedError
    );
    setName("");
    setDescription("");
    setRepoName("");
    await load();
  };

  const bumpProgress = async (p: ProjectItem, delta: number) => {
    const next = Math.min(100, Math.max(0, p.progress_pct + delta));
    await apiRequest(
      `/api/v1/projects/${p.id}`,
      { method: "PATCH", body: JSON.stringify({ progress_pct: next }) },
      onLockedError
    );
    await load();
  };

  const toggleStatus = async (p: ProjectItem) => {
    const next = p.status === "active" ? "paused" : "active";
    await apiRequest(
      `/api/v1/projects/${p.id}`,
      { method: "PATCH", body: JSON.stringify({ status: next }) },
      onLockedError
    );
    await load();
  };

  const removeProject = async (p: ProjectItem) => {
    if (!window.confirm(`Delete project "${p.name}"?`)) return;
    await apiRequest(`/api/v1/projects/${p.id}`, { method: "DELETE" }, onLockedError);
    await load();
  };

  const visible = projects.filter((p) => statusFilter === "all" || p.status === statusFilter);
  const activeCount = projects.filter((p) => p.status === "active").length;
  const avgPct = projects.length
    ? Math.round(projects.reduce((acc, p) => acc + p.progress_pct, 0) / projects.length)
    : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <MetricWidget label="TRACKED PROJECTS" value={projects.length} />
        <MetricWidget label="ACTIVE BUILDS" value={activeCount} accent="success" />
        <MetricWidget label="AVG COMPLETION" value={`${avgPct}%`} accent="blue" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <HUDFrame title="NEW PROJECT WORKSPACE" badge="SQL PERSISTED">
            <form onSubmit={createProject} className="space-y-2.5 text-xs">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Project name (e.g. AETHER Core v2)"
                className="aether-mono aether-os-input w-full px-3 py-2"
              />
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Scope & objectives..."
                className="aether-mono aether-os-input w-full px-3 py-2"
              />
              <input
                value={repoName}
                onChange={(e) => setRepoName(e.target.value)}
                placeholder="Linked GitHub repo (owner/repo)"
                className="aether-mono aether-os-input w-full px-3 py-2"
              />
              <label className="aether-mono block text-[10px]" style={{ color: "var(--os-text-secondary)" }}>
                INITIAL PROGRESS: {progress}%
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  className="mt-1 w-full"
                  style={{ accentColor: "rgb(var(--os-accent-rgb))" }}
                />
              </label>
              <button
                type="submit"
                className="aether-mono aether-os-btn-solid flex w-full items-center justify-center gap-1.5 py-2 font-bold"
              >
                <Plus className="h-3.5 w-3.5" /> CREATE PROJECT
              </button>
            </form>
          </HUDFrame>
        </div>

        <div className="space-y-3 lg:col-span-8">
          <HUDFrame
            title="WORKSPACE PROJECTS"
            rightSlot={
              <div className="flex flex-wrap gap-1.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2 left-2 h-3 w-3" style={{ color: "var(--os-text-muted)" }} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter..."
                    className="aether-mono aether-os-input py-1 pr-2 pl-6 text-[10.5px]"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="aether-mono aether-os-input px-2 py-1 text-[10px]"
                >
                  <option value="all">ALL</option>
                  <option value="active">ACTIVE</option>
                  <option value="paused">PAUSED</option>
                </select>
              </div>
            }
          >
            {loading ? (
              <LoadingState message="Loading project workspaces..." />
            ) : visible.length === 0 ? (
              <EmptyState title="No Projects Created" description="Create your first project workspace on the left to track progress and linked repositories." />
            ) : (
              <div className="space-y-2.5">
                {visible.map((p) => (
                  <div key={p.id} className="aether-os-inset p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FolderKanban className="h-4 w-4" style={{ color: "rgb(var(--os-accent-rgb))" }} />
                        <span className="aether-mono font-semibold" style={{ color: "var(--os-text-primary)" }}>{p.name}</span>
                        <span
                          className="aether-mono border px-1.5 py-0.5 text-[9px] uppercase"
                          style={
                            p.status === "active"
                              ? { borderColor: "rgb(var(--os-ok-rgb) / 0.45)", backgroundColor: "rgb(var(--os-ok-rgb) / 0.12)", color: "rgb(var(--os-ok-rgb))" }
                              : { borderColor: "rgb(var(--os-warn-rgb) / 0.45)", backgroundColor: "rgb(var(--os-warn-rgb) / 0.12)", color: "rgb(var(--os-warn-rgb))" }
                          }
                        >
                          {p.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => bumpProgress(p, 10)}
                          className="aether-mono aether-os-btn-primary px-2 py-0.5 text-[10px]"
                        >
                          +10%
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(p)}
                          className="aether-mono aether-os-btn-ghost px-2 py-0.5 text-[10px]"
                        >
                          {p.status === "active" ? "PAUSE" : "RESUME"}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete project ${p.name}`}
                          onClick={() => removeProject(p)}
                          className="aether-os-btn-crit p-1"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    {p.description && <p className="mt-1 text-[11px]" style={{ color: "var(--os-text-secondary)" }}>{p.description}</p>}
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: "rgb(var(--os-border-rgb) / 0.16)" }}>
                      <div
                        className="h-full"
                        style={{
                          width: `${p.progress_pct}%`,
                          background: "linear-gradient(90deg, rgb(var(--os-accent-sec-rgb)), rgb(var(--os-accent-rgb)))",
                        }}
                      />
                    </div>
                    <div className="aether-mono mt-1.5 flex flex-wrap justify-between text-[10px]" style={{ color: "var(--os-text-muted)" }}>
                      <span>{p.progress_pct}% COMPLETE</span>
                      {p.repo_full_name && (
                        <span style={{ color: "rgb(var(--os-accent-rgb))" }}>
                          <GitBranch className="mr-1 inline h-3 w-3" />
                          {p.repo_full_name}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </HUDFrame>
        </div>
      </div>
    </div>
  );
}
