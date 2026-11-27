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
        : "border-[#BAE6FD]";

  const badgeStyles =
    accent === "crimson"
      ? "border-[#FF2A2A]/50 bg-[#FF2A2A]/15 text-[#FF6B6B]"
      : accent === "amber"
        ? "border-[#FFB020]/50 bg-[#FF5500]/15 text-[#FFB020]"
        : "border-[#00E5FF]/45 bg-[#2563EB]/20 text-[#9EEFFF]";

  return (
    <div
      className={`relative rounded-[2px] ${
        accent === "amber" ? "hud-glass-amber" : "hud-glass"
      } ${className}`}
    >
      {/* Calibrated Silver-Cyan Corner Brackets */}
      <span className={`pointer-events-none absolute -top-px -left-px h-3 w-3 border-t-2 border-l-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute -top-px -right-px h-3 w-3 border-t-2 border-r-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute -bottom-px -left-px h-3 w-3 border-b-2 border-l-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute -bottom-px -right-px h-3 w-3 border-b-2 border-r-2 ${bracketColor}`} />

      {(title || badge || rightSlot) && (
        <div className="flex items-center justify-between gap-2 border-b border-[#CBE0F4]/20 px-3.5 py-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {title && (
                <h3 className="font-hud truncate text-[11px] font-semibold tracking-[0.2em] text-[#EAF7FF] uppercase">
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
              <p className="font-mono-tech truncate text-[10px] text-[#8DA6B8]">{subtitle}</p>
            )}
          </div>
          {rightSlot && <div className="shrink-0">{rightSlot}</div>}
        </div>
      )}
      <div className="p-3.5">{children}</div>
    </div>
  );
}
