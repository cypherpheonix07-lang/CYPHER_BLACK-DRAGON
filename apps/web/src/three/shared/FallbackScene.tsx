import React from "react";

interface FallbackSceneProps {
  title: string;
  subtitle?: string;
  accentColor?: string;
  children?: React.ReactNode;
}

export function FallbackScene({
  title,
  subtitle = "Accessible 2D tactical projection (WebGL disabled or reduced-motion active)",
  accentColor = "#E5A15A",
  children,
}: FallbackSceneProps) {
  return (
    <div
      role="region"
      aria-label={title}
      className="relative flex min-h-[220px] w-full flex-col items-center justify-center overflow-hidden rounded border border-[#00E5FF]/25 bg-[#090807]/90 p-4 text-center"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: `radial-gradient(circle at center, ${accentColor} 0%, transparent 64%)`,
        }}
      />
      <div className="relative z-10 flex flex-col items-center">
        <div
          className="mb-2 flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed"
          style={{ borderColor: accentColor }}
        >
          <span className="h-4 w-4 rotate-45 border" style={{ borderColor: accentColor }} />
        </div>
        <p className="font-hud text-xs font-semibold tracking-[0.2em] text-[#F1E7D8] uppercase">{title}</p>
        <p className="font-mono-tech mt-1 max-w-sm text-[10px] text-[#A99B8A]">{subtitle}</p>
        {children && <div className="mt-3">{children}</div>}
      </div>
    </div>
  );
}
