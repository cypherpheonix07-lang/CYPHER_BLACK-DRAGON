import type { RgbTriplet } from "../stores/hudStore";

/** Convert HSL (hue 0-360, saturation 0-1, lightness 0-1) to an RGB triplet. */
export function hslToRgb(h: number, s = 1, l = 0.52): RgbTriplet {
  const normH = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((normH / 60) % 2) - 1));
  const m = l - c / 2;
  let r: number;
  let g: number;
  let b: number;

  if (normH < 60) [r, g, b] = [c, x, 0];
  else if (normH < 120) [r, g, b] = [x, c, 0];
  else if (normH < 180) [r, g, b] = [0, c, x];
  else if (normH < 240) [r, g, b] = [0, x, c];
  else if (normH < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

/** Sync live RGB values and glow multiplier to root CSS custom properties. */
export function applyCssRgb(r: number, g: number, b: number, glowMult = 1): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement.style;
  const ri = Math.max(0, Math.min(255, Math.round(r)));
  const gi = Math.max(0, Math.min(255, Math.round(g)));
  const bi = Math.max(0, Math.min(255, Math.round(b)));
  const hex = `#${ri.toString(16).padStart(2, "0")}${gi.toString(16).padStart(2, "0")}${bi.toString(16).padStart(2, "0")}`;

  root.setProperty("--r", String(ri));
  root.setProperty("--g", String(gi));
  root.setProperty("--b", String(bi));
  root.setProperty("--accent", `rgb(${ri}, ${gi}, ${bi})`);
  root.setProperty("--accent-dim", `rgba(${ri}, ${gi}, ${bi}, 0.25)`);
  root.setProperty("--accent-glow", `rgba(${ri}, ${gi}, ${bi}, 0.55)`);
  root.setProperty("--glow-mult", glowMult.toFixed(2));
  root.setProperty("--aether-accent", hex);
  root.setProperty("--aether-cyan", hex);
}

/** Count extended fingers from 21 MediaPipe hand landmarks. */
export function countExtendedFingers(lm: Array<{ x: number; y: number; z?: number }>): number {
  if (!lm || lm.length < 21) return 0;
  let count = 0;
  const tips = [8, 12, 16, 20];
  const pips = [6, 10, 14, 18];
  for (let i = 0; i < 4; i++) {
    if (lm[tips[i]].y < lm[pips[i]].y) count++;
  }
  if (Math.abs(lm[4].x - lm[2].x) > 0.06) count++;
  return count;
}
