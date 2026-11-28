import React from "react";

export interface HUDFrameProps {
  title?: string;
  subtitle?: string;
  badge?: string;
  accent?: "cyan" | "amber" | "crimson";
  className?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}

export function HUDFrame({
  title,
  subtitle,
  badge,
  accent = "cyan",
  className = "",
  rightSlot,
  children,
}: HUDFrameProps) {
  const bracketColor =
    accent === "crimson"
      ? "border-[#FF515B]"
      : accent === "amber"
        ? "border-[#F3B34C]"
        : "border-[#00D9F5]";

  const badgeStyles =
    accent === "crimson"
      ? "border-[#FF515B]/50 bg-[#FF515B]/15 text-[#FF8A91]"
      : accent === "amber"
        ? "border-[#F3B34C]/50 bg-[#F3B34C]/15 text-[#F3B34C]"
        : "border-[#00D9F5]/45 bg-[#168BFF]/15 text-[#00D9F5]";

  return (
    <section
      className={`relative rounded-[2px] ${
        accent === "amber" ? "hud-glass-amber" : "hud-glass"
      } ${className}`}
    >
      {/* Calibrated L-Bracket Perimeter */}
      <span className={`pointer-events-none absolute -top-px -left-px h-3 w-3 border-t-2 border-l-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute -top-px -right-px h-3 w-3 border-t-2 border-r-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute -bottom-px -left-px h-3 w-3 border-b-2 border-l-2 ${bracketColor}`} />
      <span className={`pointer-events-none absolute -bottom-px -right-px h-3 w-3 border-r-2 border-b-2 ${bracketColor}`} />

      {(title || badge || rightSlot) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263944] px-3.5 py-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {title && (
                <h2 className="font-hud truncate text-[11px] font-semibold tracking-[0.18em] text-[#EAF7FC] uppercase">
                  {title}
                </h2>
              )}
              {badge && (
                <span className={`font-mono-tech rounded-[2px] border px-1.5 py-0.5 text-[10px] uppercase ${badgeStyles}`}>
                  {badge}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="font-mono-tech truncate text-[10px] text-[#8BA4B3]">{subtitle}</p>
            )}
          </div>
          {rightSlot && <div className="shrink-0">{rightSlot}</div>}
        </header>
      )}
      <div className="p-3.5">{children}</div>
    </section>
  );
}
