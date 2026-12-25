import { AETHER_TOKENS, type QualityTier } from "../styles/tokens";

export interface GraphicsCapabilities {
  webgl2: boolean;
  webgl1: boolean;
  webgpu: boolean;
  rendererName: string;
  deviceMemoryGb: number | null;
  isMobileViewport: boolean;
  reducedMotion: boolean;
}

let cachedCaps: GraphicsCapabilities | null = null;

export function detectGraphicsCapabilities(): GraphicsCapabilities {
  const reducedMotion =
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const isMobileViewport =
    typeof window !== "undefined" && window.innerWidth <= AETHER_TOKENS.breakpoints.mobileMax;

  if (cachedCaps) {
    return { ...cachedCaps, reducedMotion, isMobileViewport };
  }

  let webgl2 = false;
  let webgl1 = false;
  let rendererName = "Software / Unavailable";

  if (typeof document !== "undefined") {
    try {
      const canvas = document.createElement("canvas");
      const gl2 = canvas.getContext("webgl2");
      if (gl2) {
        webgl2 = true;
        const dbg = gl2.getExtension("WEBGL_debug_renderer_info");
        if (dbg) {
          rendererName = String(gl2.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "WebGL 2 GPU");
        } else {
          rendererName = "WebGL 2";
        }
        gl2.getExtension("WEBGL_lose_context")?.loseContext();
      } else {
        const gl1 = canvas.getContext("webgl");
        if (gl1) {
          webgl1 = true;
          rendererName = "WebGL 1";
          gl1.getExtension("WEBGL_lose_context")?.loseContext();
        }
      }
    } catch {
      webgl2 = false;
      webgl1 = false;
    }
  }

  const navAny = typeof navigator !== "undefined" ? (navigator as unknown as { gpu?: unknown; deviceMemory?: number }) : {};
  const webgpu = Boolean(navAny.gpu);
  const deviceMemoryGb = typeof navAny.deviceMemory === "number" ? navAny.deviceMemory : null;

  cachedCaps = {
    webgl2,
    webgl1,
    webgpu,
    rendererName,
    deviceMemoryGb,
    isMobileViewport,
    reducedMotion,
  };
  return cachedCaps;
}

export function resolveQualityTier(
  caps: GraphicsCapabilities,
  userOverride?: QualityTier | "AUTO",
  performanceMode?: boolean
): QualityTier {
  if (!caps.webgl2 && !caps.webgl1) return "FALLBACK";
  if (performanceMode || caps.reducedMotion) return "FALLBACK";
  if (userOverride && userOverride !== "AUTO") return userOverride;
  if (caps.isMobileViewport) return "LOW";
  if (caps.deviceMemoryGb !== null && caps.deviceMemoryGb <= 4) return "LOW";
  if (caps.webgl2) return "BALANCED";
  return "LOW";
}
