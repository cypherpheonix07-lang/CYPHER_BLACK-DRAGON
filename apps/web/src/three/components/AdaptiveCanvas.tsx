import React, { useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { AETHER_TOKENS, type QualityTier } from "../../styles/tokens";
import { detectGraphicsCapabilities, resolveQualityTier } from "../gpuDetect";
import { FallbackScene } from "./FallbackScene";
import { ModelLoadingBoundary } from "./ModelLoadingBoundary";

interface AdaptiveCanvasProps {
  title: string;
  heightClass?: string;
  cameraPosition?: [number, number, number];
  fov?: number;
  qualityOverride?: QualityTier | "AUTO";
  performanceMode?: boolean;
  accentColor?: string;
  fallbackContent?: React.ReactNode;
  children: React.ReactNode;
}

export function AdaptiveCanvas({
  title,
  heightClass = "h-[260px]",
  cameraPosition = [0, 0.2, 5.2],
  fov = 45,
  qualityOverride = "AUTO",
  performanceMode = false,
  accentColor = "#00E5FF",
  fallbackContent,
  children,
}: AdaptiveCanvasProps) {
  const [caps, setCaps] = useState(() => detectGraphicsCapabilities());
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const onResize = () => setCaps(detectGraphicsCapabilities());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const tier = resolveQualityTier(caps, qualityOverride, performanceMode);

  if (tier === "FALLBACK" || contextLost) {
    return (
      <div className={heightClass}>
        <FallbackScene
          title={title}
          subtitle={
            contextLost
              ? "WebGL context lost — switched safely to 2D view"
              : `${caps.rendererName} · Tier: FALLBACK`
          }
          accentColor={accentColor}
        >
          {fallbackContent}
        </FallbackScene>
      </div>
    );
  }

  const budget = AETHER_TOKENS.sceneBudgets[tier];

  return (
    <div className={`relative w-full overflow-hidden rounded ${heightClass}`}>
      <ModelLoadingBoundary fallbackTitle={title} accentColor={accentColor}>
        <Canvas
          dpr={budget.dpr}
          camera={{ position: cameraPosition, fov }}
          gl={{ antialias: tier !== "LOW", alpha: true, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener("webglcontextlost", (ev) => {
              ev.preventDefault();
              setContextLost(true);
            });
          }}
        >
          {children}
        </Canvas>
      </ModelLoadingBoundary>
      <span className="font-mono-tech pointer-events-none absolute right-2 bottom-1.5 rounded bg-[#04070D]/80 px-1.5 py-0.5 text-[9px] text-[#8DA6B8]">
        3D · {tier}
      </span>
    </div>
  );
}
