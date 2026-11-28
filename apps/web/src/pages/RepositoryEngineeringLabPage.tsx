import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, Trash2 } from "lucide-react";
import { HUDFrame } from "../components/hud/HUDFrame";
import { EmptyState, LoadingState } from "../components/hud/HudPrimitives";
import { apiRequest } from "../services/api";

interface BookmarkItem {
  id: string;
  full_name: string;
  html_url: string;
  description: string;
  language: string;
  stars: number;
  forks: number;
  license_spdx: string;
  topics: string[];
  notes: string;
  assessment: Record<string, unknown>;
}

const WORKSPACE_EVALUATIONS = [
  { repo: "mrdoob/three.js", category: "3D & WebGL", license: "MIT", status: "Adopted (Lazy three-engine chunk)", notes: "Powers opt-in Immersive 3D Mode cleanly without bloating Standard Mode." },
  { repo: "pmndrs/react-three-fiber", category: "3D Reconciler", license: "MIT", status: "Adopted", notes: "React 19 compatible reconciler used in ThreeCanvas scenes." },
  { repo: "pmndrs/drei", category: "3D Helpers", license: "MIT", status: "Adopted (Selective)", notes: "Only OrbitControls imported to prevent bundle bloat." },
  { repo: "motiondivision/motion", category: "UI Animation", license: "MIT", status: "Adopted (framer-motion)", notes: "Replaced need for GSAP while preserving MIT licensing & reducedMotion gates." },
  { repo: "openai/openai-python", category: "AI Provider SDK", license: "Apache-2.0", status: "Adopted", notes: "Powers official key validation, model discovery & completions." },
  { repo: "googleapis/python-genai", category: "Gemini SDK", license: "Apache-2.0", status: "Adopted", notes: "Unified Google Gen AI client replacing legacy generativeai SDK." },
];

export function RepositoryEngineeringLabPage({ onLockedError }: { onLockedError: (r: string) => void }) {
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedA, setSelectedA] = useState<string>(WORKSPACE_EVALUATIONS[0].repo);
  const [selectedB, setSelectedB] = useState<string>(WORKSPACE_EVALUATIONS[4].repo);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ bookmarks: BookmarkItem[] }>("/api/v1/github/bookmarks", {}, onLockedError);
      setBookmarks(res.bookmarks);
    } finally {
      setLoading(false);
    }
  }, [onLockedError]);

  useEffect(() => {
    load().catch(() => setLoading(false));
  }, [load]);

  const removeBookmark = async (id: string, name: string) => {
    if (!window.confirm(`Remove saved engineering reference ${name}?`)) return;
    await apiRequest(`/api/v1/github/bookmarks/${id}`, { method: "DELETE" }, onLockedError);
    await load();
  };

  const itemA = WORKSPACE_EVALUATIONS.find((x) => x.repo === selectedA) || WORKSPACE_EVALUATIONS[0];
  const itemB = WORKSPACE_EVALUATIONS.find((x) => x.repo === selectedB) || WORKSPACE_EVALUATIONS[1];

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HUDFrame
        title="REPOSITORY ENGINEERING REFERENCE LAB"
        subtitle="Inspect licenses, dependencies & security posture before code adoption (never auto-executes external repositories)"
        badge="SAFE INSPECTION"
      >
        <div className="overflow-x-auto">
          <table className="font-mono-tech w-full text-left text-xs">
            <thead className="border-b border-[#263944] text-[10px] text-[#8BA4B3]">
              <tr>
                <th className="py-2 pr-3">REPOSITORY</th>
                <th className="pr-3">DOMAIN</th>
                <th className="pr-3">LICENSE</th>
                <th className="pr-3">STATUS</th>
                <th>ENGINEERING ASSESSMENT</th>
              </tr>
            </thead>
            <tbody>
              {WORKSPACE_EVALUATIONS.map((row) => (
                <tr key={row.repo} className="border-b border-[#263944]/40 text-[#EAF7FC]">
                  <td className="py-2 pr-3 font-semibold text-[#00D9F5]">{row.repo}</td>
                  <td className="pr-3">{row.category}</td>
                  <td className="pr-3 text-[#23D99A]">{row.license}</td>
                  <td className="pr-3">{row.status}</td>
                  <td className="text-[#8BA4B3]">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </HUDFrame>

      {/* Side-by-Side Architecture Comparison */}
      <HUDFrame title="REFERENCE REPOSITORY COMPARISON">
        <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select
            value={selectedA}
            onChange={(e) => setSelectedA(e.target.value)}
            className="font-mono-tech rounded-[2px] border border-[#263944] bg-[#05080D] px-3 py-2 text-xs text-white"
          >
            {WORKSPACE_EVALUATIONS.map((r) => (
              <option key={r.repo} value={r.repo}>{r.repo}</option>
            ))}
          </select>
          <select
            value={selectedB}
            onChange={(e) => setSelectedB(e.target.value)}
            className="font-mono-tech rounded-[2px] border border-[#263944] bg-[#05080D] px-3 py-2 text-xs text-white"
          >
            {WORKSPACE_EVALUATIONS.map((r) => (
              <option key={r.repo} value={r.repo}>{r.repo}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[itemA, itemB].map((it) => (
            <div key={it.repo} className="rounded-[2px] border border-[#263944] bg-[#090F16] p-3 text-xs">
              <div className="font-hud text-sm text-[#00D9F5]">{it.repo}</div>
              <div className="font-mono-tech mt-1 text-[10px] text-[#23D99A]">LICENSE: {it.license} · {it.status}</div>
              <p className="mt-2 text-[#8BA4B3]">{it.notes}</p>
            </div>
          ))}
        </div>
      </HUDFrame>

      {/* Operator-Bookmarked GitHub Repositories */}
      <HUDFrame title="BOOKMARKED EXTERNAL REPOSITORIES" badge={`${bookmarks.length}`}>
        {loading ? (
          <LoadingState message="Loading saved repository references..." />
        ) : bookmarks.length === 0 ? (
          <EmptyState
            title="No Saved GitHub Bookmarks"
            description="Search repositories inside GitHub Explorer and click 'SAVE REF' to evaluate them here."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {bookmarks.map((b) => (
              <div key={b.id} className="rounded-[2px] border border-[#263944] bg-[#090F16] p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-hud font-semibold text-[#00D9F5]">{b.full_name}</span>
                  <button
                    type="button"
                    aria-label={`Delete bookmark ${b.full_name}`}
                    onClick={() => removeBookmark(b.id, b.full_name)}
                    className="text-[#FF515B] hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 text-[#8BA4B3]">{b.description}</p>
                <div className="font-mono-tech mt-2 flex items-center gap-2 text-[10px] text-[#23D99A]">
                  <ShieldCheck className="h-3 w-3" /> {b.language} · {b.license_spdx} · ★ {b.stars}
                </div>
              </div>
            ))}
          </div>
        )}
      </HUDFrame>
    </div>
  );
}
