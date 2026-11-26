import React from "react";

interface SpatialPanelProps {
  title?: string;
  badge?: string;
  perspective3D?: boolean;
  side?: "left" | "right" | "center";
  accent?: "cyan" | "amber" | "crimson";
  className?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

export function SpatialPanel({
  title,
  badge,
  perspective3D = true,
  side = "center",
  accent = "cyan",
  className = "",
  headerRight,
  children,
}: SpatialPanelProps) {
  const perspectiveClass =
    perspective3D && side === "left"
      ? "wing-left-3d"
      : perspective3D && side === "right"
        ? "wing-right-3d"
        : "";

  const bracketColor =
    accent === "crimson"
      ? "border-[#FF2A2A]"
      : accent === "amber"
        ? "border-[#FFB020]"
        : "border-[#00E5FF]";

  const surfaceClass = accent === "amber" ? "hud-glass-amber" : "hud-glass";

  return (
    <section
      className={`relative rounded p-4 transition-transform duration-300 ${surfaceClass} ${perspectiveClass} ${className}`}
    >
      <span className={`pointer-events-none absolute top-0 left-0 h-3 w-3 border-t-2 border-l-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute top-0 right-0 h-3 w-3 border-t-2 border-r-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute right-0 bottom-0 h-3 w-3 border-r-2 border-b-2 ${bracketColor}`} />

      {(title || badge || headerRight) && (
        <header className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#00E5FF]/15 pb-2">
          <div className="flex items-center gap-2">
            {title && (
              <h2 className="font-hud text-[11px] font-semibold tracking-[0.2em] text-[#00E5FF] uppercase">
                {title}
              </h2>
            )}
            {badge && (
              <span className="font-mono-tech rounded border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-1.5 py-0.5 text-[10px] text-[#B7EEFF]">
                {badge}
              </span>
            )}
          </div>
          {headerRight}
        </header>
      )}
      {children}
    </section>
  );
}
