/** Low-pass exponential filter helper used by the One Euro filter. */
class LowPassFilter {
  private hasLast = false;
  private lastVal = 0;

  filter(value: number, alpha: number): number {
    if (!this.hasLast) {
      this.hasLast = true;
      this.lastVal = value;
      return value;
    }
    this.lastVal = alpha * value + (1 - alpha) * this.lastVal;
    return this.lastVal;
  }

  last(): number {
    return this.lastVal;
  }

  hasPrevious(): boolean {
    return this.hasLast;
  }

  reset(): void {
    this.hasLast = false;
    this.lastVal = 0;
  }
}

function smoothingFactor(dtSec: number, cutoffHz: number): number {
  const r = 2 * Math.PI * cutoffHz * dtSec;
  return r / (r + 1);
}

/**
 * 1D One Euro Filter (Casiez et al., CHI 2012) for jitter-free slow pointing
 * and low-latency fast motion.
 */
export class OneEuroFilter1D {
  private readonly xFilter = new LowPassFilter();
  private readonly dxFilter = new LowPassFilter();
  private lastTimestampMs: number | null = null;

  constructor(
    private readonly minCutoff = 1.0,
    private readonly beta = 0.007,
    private readonly dCutoff = 1.0,
  ) {}

  filter(value: number, timestampMs: number): number {
    if (this.lastTimestampMs === null || timestampMs <= this.lastTimestampMs) {
      this.lastTimestampMs = timestampMs;
      return this.xFilter.filter(value, 1);
    }
    const dtSec = Math.max(1 / 240, (timestampMs - this.lastTimestampMs) / 1000);
    this.lastTimestampMs = timestampMs;

    const prevX = this.xFilter.hasPrevious() ? this.xFilter.last() : value;
    const dx = (value - prevX) / dtSec;
    const edx = this.dxFilter.filter(dx, smoothingFactor(dtSec, this.dCutoff));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xFilter.filter(value, smoothingFactor(dtSec, cutoff));
  }

  reset(): void {
    this.xFilter.reset();
    this.dxFilter.reset();
    this.lastTimestampMs = null;
  }
}

export class OneEuroFilter2D {
  private readonly fx: OneEuroFilter1D;
  private readonly fy: OneEuroFilter1D;

  constructor(minCutoff = 1.0, beta = 0.007, dCutoff = 1.0) {
    this.fx = new OneEuroFilter1D(minCutoff, beta, dCutoff);
    this.fy = new OneEuroFilter1D(minCutoff, beta, dCutoff);
  }

  filter(x: number, y: number, timestampMs: number): { x: number; y: number } {
    return {
      x: this.fx.filter(x, timestampMs),
      y: this.fy.filter(y, timestampMs),
    };
  }

  reset(): void {
    this.fx.reset();
    this.fy.reset();
  }
}

export interface TimedCursorSample {
  x: number;
  y: number;
  timestamp: number;
}

/**
 * Rolling cursor history ring allowing pinch-down clicks to use the cursor position
 * from ~100 ms before pinch onset, compensating for fingertip drift during pinching.
 */
export class CursorHistoryBuffer {
  private samples: TimedCursorSample[] = [];

  constructor(private readonly retentionMs = 400) {}

  push(x: number, y: number, timestamp: number): void {
    this.samples.push({ x, y, timestamp });
    const cutoff = timestamp - this.retentionMs;
    while (this.samples.length > 0 && this.samples[0].timestamp < cutoff) {
      this.samples.shift();
    }
  }

  getAtOffset(nowMs: number, offsetMs: number): { x: number; y: number } | null {
    if (this.samples.length === 0) return null;
    const targetTs = nowMs - offsetMs;
    let chosen = this.samples[0];
    for (const s of this.samples) {
      if (s.timestamp <= targetTs) chosen = s;
      else break;
    }
    return { x: chosen.x, y: chosen.y };
  }

  clear(): void {
    this.samples = [];
  }
}
