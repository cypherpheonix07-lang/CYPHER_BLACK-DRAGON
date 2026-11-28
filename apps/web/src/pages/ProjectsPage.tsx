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
                className="font-mono-tech w-full rounded-[2px] border border-[#263944] bg-[#05080D] px-3 py-2 text-white"
              />
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Scope & objectives..."
                className="font-mono-tech w-full rounded-[2px] border border-[#263944] bg-[#05080D] px-3 py-2 text-white"
              />
              <input
                value={repoName}
                onChange={(e) => setRepoName(e.target.value)}
                placeholder="Linked GitHub repo (owner/repo)"
                className="font-mono-tech w-full rounded-[2px] border border-[#263944] bg-[#05080D] px-3 py-2 text-white"
              />
              <label className="font-mono-tech block text-[10px] text-[#8BA4B3]">
                INITIAL PROGRESS: {progress}%
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  className="mt-1 w-full"
                />
              </label>
              <button
                type="submit"
                className="font-hud flex w-full items-center justify-center gap-1.5 rounded-[2px] border border-[#00D9F5]/70 bg-[#168BFF]/25 py-2 font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5 text-[#00D9F5]" /> CREATE PROJECT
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
                  <Search className="pointer-events-none absolute top-2 left-2 h-3 w-3 text-[#506471]" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter..."
                    className="font-mono-tech rounded-[2px] border border-[#263944] bg-[#05080D] py-1 pr-2 pl-6 text-[10.5px] text-white"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="font-mono-tech rounded-[2px] border border-[#263944] bg-[#05080D] px-2 py-1 text-[10px] text-white"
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
                  <div key={p.id} className="rounded-[2px] border border-[#263944] bg-[#090F16] p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FolderKanban className="h-4 w-4 text-[#00D9F5]" />
                        <span className="font-hud font-semibold text-white">{p.name}</span>
                        <span
                          className={`font-mono-tech rounded-[2px] px-1.5 py-0.5 text-[9px] uppercase ${
                            p.status === "active"
                              ? "bg-[#23D99A]/15 text-[#23D99A]"
                              : "bg-[#F3B34C]/15 text-[#F3B34C]"
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => bumpProgress(p, 10)}
                          className="font-mono-tech rounded-[2px] border border-[#00D9F5]/45 px-2 py-0.5 text-[10px] text-[#00D9F5]"
                        >
                          +10%
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(p)}
                          className="font-mono-tech rounded-[2px] border border-[#263944] px-2 py-0.5 text-[10px] text-[#8BA4B3]"
                        >
                          {p.status === "active" ? "PAUSE" : "RESUME"}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete project ${p.name}`}
                          onClick={() => removeProject(p)}
                          className="rounded-[2px] border border-[#FF515B]/45 p-1 text-[#FF515B]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    {p.description && <p className="mt-1 text-[11px] text-[#8BA4B3]">{p.description}</p>}
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#05080D]">
                      <div
                        className="h-full"
                        style={{ width: `${p.progress_pct}%`, background: "linear-gradient(90deg, #168BFF, #00D9F5)" }}
                      />
                    </div>
                    <div className="font-mono-tech mt-1.5 flex flex-wrap justify-between text-[10px] text-[#506471]">
                      <span>{p.progress_pct}% COMPLETE</span>
                      {p.repo_full_name && (
                        <span className="text-[#00D9F5]">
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
