import type React from "react";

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
  const accentVar =
    accent === "crimson"
      ? "var(--os-crit-rgb)"
      : accent === "amber"
        ? "var(--os-warn-rgb)"
        : "var(--os-accent-rgb)";

  return (
    <section
      className={`aether-os-panel relative ${className}`}
      style={{
        borderColor: `rgb(${accentVar} / 0.28)`,
      }}
    >
      {(title || badge || rightSlot) && (
        <header
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
          style={{ borderBottom: "1px solid rgb(var(--os-border-rgb) / 0.16)" }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {title && (
                <h2
                  className="aether-mono truncate text-[11px] font-semibold tracking-[0.16em] uppercase"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  {title}
                </h2>
              )}
              {badge && (
                <span
                  className="aether-mono border px-1.5 py-0.5 text-[10px] uppercase"
                  style={{
                    borderColor: `rgb(${accentVar} / 0.45)`,
                    backgroundColor: `rgb(${accentVar} / 0.1)`,
                    color: `rgb(${accentVar})`,
                  }}
                >
                  {badge}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="aether-mono mt-0.5 truncate text-[10px]" style={{ color: "var(--os-text-muted)" }}>
                {subtitle}
              </p>
            )}
          </div>
          {rightSlot && <div className="shrink-0">{rightSlot}</div>}
        </header>
      )}
      <div className="p-3.5">{children}</div>
    </section>
  );
}
