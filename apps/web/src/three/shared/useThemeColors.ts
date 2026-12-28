import { useMemo } from "react";
import { AETHER_PALETTES, useAetherThemeStore } from "../../stores/aetherThemeStore";

export interface ThemeColors {
  accent: string;
  accentSec: string;
  ai: string;
  ok: string;
  warn: string;
  crit: string;
  border: string;
  canvas: string;
  surface: string;
  elevated: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
}

function tripletToHex(triplet: string): string {
  const parts = triplet
    .trim()
    .split(/\s+/)
    .map((n) => Math.max(0, Math.min(255, Number.parseInt(n, 10) || 0)));
  const [r = 63, g = 216, b = 255] = parts;
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

/**
 * Single source of truth for Three.js / R3F scene colours derived from the active
 * AETHER palette store so themes recolour 3D stages without hardcoded brand hexes.
 */
export function useThemeColors(): ThemeColors {
  const paletteId = useAetherThemeStore((s) => s.palette);

  return useMemo(() => {
    const spec = AETHER_PALETTES[paletteId] ?? AETHER_PALETTES.holo;
    return {
      accent: tripletToHex(spec.accentRgb),
      accentSec: tripletToHex(spec.accentSecRgb),
      ai: tripletToHex(spec.aiRgb),
      ok: tripletToHex(spec.okRgb),
      warn: tripletToHex(spec.warnRgb),
      crit: tripletToHex(spec.critRgb),
      border: tripletToHex(spec.borderRgb),
      canvas: spec.bgCanvas,
      surface: spec.bgSurface,
      elevated: spec.bgElevated,
      textPrimary: spec.textPrimary,
      textSecondary: spec.textSecondary,
      textMuted: spec.textMuted,
    };
  }, [paletteId]);
}
