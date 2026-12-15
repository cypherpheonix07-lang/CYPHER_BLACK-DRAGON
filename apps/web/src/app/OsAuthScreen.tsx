import { useEffect } from "react";
import { ShieldCheck, Sun, Moon } from "lucide-react";
import { AuthPortal } from "../components/AuthPortal";
import { applyPaletteToDocument, useAetherThemeStore } from "../stores/aetherThemeStore";

export function OsAuthScreen({ onAuthenticated }: { onAuthenticated: () => void }) {
  const { palette, toggleLightMode } = useAetherThemeStore();

  useEffect(() => {
    applyPaletteToDocument(palette);
  }, [palette]);

  return (
    <div className="aether-os-root aether-os-grid-bg relative flex min-h-screen flex-col justify-between p-4 sm:p-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between border-b pb-3" style={{ borderColor: "rgb(var(--os-border-rgb) / 0.22)" }}>
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5" style={{ color: "rgb(var(--os-accent-rgb))" }} />
          <div>
            <div className="aether-mono text-xs font-bold tracking-[0.2em]">AETHER // COGNITIVE OS</div>
            <div className="aether-mono text-[10px]" style={{ color: "var(--os-text-muted)" }}>
              LOCAL-FIRST MULTI-AGENT OPERATING ENVIRONMENT
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleLightMode}
          aria-label="Toggle Light or Dark surface theme"
          className="aether-mono aether-os-focus inline-flex items-center gap-1.5 border px-2.5 py-1 text-[10px]"
          style={{ borderColor: "rgb(var(--os-border-rgb) / 0.3)", color: "var(--os-text-secondary)" }}
        >
          {palette === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          {palette === "light" ? "DARK" : "LIGHT"}
        </button>
      </header>

      <main className="mx-auto my-6 w-full max-w-5xl">
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {[
            { title: "COGNITIVE STATE ENGINE", desc: "Real context memory, tasks, and operator awareness." },
            { title: "MODEL ARBITRATION", desc: "OpenAI, Gemini, Anthropic, Ollama & deterministic offline gateway." },
            { title: "REALITY & VERIFICATION", desc: "Approval-gated tool execution and audited outcome verification." },
          ].map((pillar) => (
            <div key={pillar.title} className="aether-os-panel p-3">
              <div className="aether-mono text-[10px] font-bold tracking-wider" style={{ color: "rgb(var(--os-accent-rgb))" }}>
                {pillar.title}
              </div>
              <p className="mt-1 text-xs" style={{ color: "var(--os-text-secondary)" }}>
                {pillar.desc}
              </p>
            </div>
          ))}
        </div>

        <AuthPortal mode="login" onAuthenticated={onAuthenticated} />
      </main>

      <footer className="aether-mono mx-auto flex w-full max-w-5xl justify-between text-[10px]" style={{ color: "var(--os-text-muted)" }}>
        <span>ARGON2ID · WEBAUTHN · 8S SENTINEL GRACE</span>
        <span>LOCAL FASTAPI GATEWAY</span>
      </footer>
    </div>
  );
}
