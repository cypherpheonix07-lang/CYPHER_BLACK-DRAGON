import React from "react";

interface HudFrameProps {
  title?: string;
  subtitle?: string;
  badge?: string;
  accent?: "cyan" | "amber" | "crimson";
  className?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}

export function HudFrame({
  title,
  subtitle,
  badge,
  accent = "cyan",
  className = "",
  rightSlot,
  children,
}: HudFrameProps) {
  const bracketColor =
    accent === "crimson"
      ? "border-[#FF2A2A]"
      : accent === "amber"
        ? "border-[#FFB020]"
        : "border-[#00E5FF]";

  const badgeStyles =
    accent === "crimson"
      ? "border-[#FF2A2A]/50 bg-[#FF2A2A]/15 text-[#FF6B6B]"
      : accent === "amber"
        ? "border-[#FFB020]/50 bg-[#FF5500]/15 text-[#FFB020]"
        : "border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]";

  return (
    <div
      className={`relative rounded-sm ${
        accent === "amber" ? "hud-glass-amber" : "hud-glass"
      } ${className}`}
    >
      {/* L-shaped tactical corner brackets */}
      <span className={`pointer-events-none absolute -top-px -left-px h-3 w-3 border-t-2 border-l-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute -top-px -right-px h-3 w-3 border-t-2 border-r-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute -bottom-px -left-px h-3 w-3 border-b-2 border-l-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute -bottom-px -right-px h-3 w-3 border-b-2 border-r-2 ${bracketColor}`} />

      {(title || badge || rightSlot) && (
        <div className="flex items-center justify-between gap-2 border-b border-[#00E5FF]/15 px-3.5 py-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {title && (
                <h3 className="font-hud truncate text-xs font-semibold tracking-[0.18em] text-[#E6F8FF] uppercase">
                  {title}
                </h3>
              )}
              {badge && (
                <span className={`font-mono-tech rounded border px-1.5 py-0.5 text-[10px] uppercase ${badgeStyles}`}>
                  {badge}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="font-mono-tech truncate text-[10px] text-[#7DA7BE]">{subtitle}</p>
            )}
          </div>
          {rightSlot && <div className="shrink-0">{rightSlot}</div>}
        </div>
      )}
      <div className="p-3.5">{children}</div>
    </div>
  );
}
