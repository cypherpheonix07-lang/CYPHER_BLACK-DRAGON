export interface TargetHistoryEntry {
  targetId: string;
  timestamp: number;
}

const DEICTIC_PATTERN = /\b(this|that|it|here|selected)\b/i;

/**
 * 5-second rolling target buffer for multimodal Voice + Gesture fusion (§7).
 * Binds deictic speech ("summarise this", "open this agent") to what the operator
 * was targeting WHEN THEY STARTED SPEAKING, not when the transcript arrived.
 */
export class VoiceGestureTargetBuffer {
  private entries: TargetHistoryEntry[] = [];

  constructor(private readonly windowMs = 5000) {}

  record(targetId: string | null, timestampMs: number): void {
    if (!targetId) return;
    this.entries.push({ targetId, timestamp: timestampMs });
    this.prune(timestampMs);
  }

  private prune(nowMs: number): void {
    const cutoff = nowMs - this.windowMs;
    while (this.entries.length > 0 && this.entries[0].timestamp < cutoff) {
      this.entries.shift();
    }
  }

  getTargetAt(speechStartMs: number): string | null {
    this.prune(Math.max(speechStartMs, this.entries.at(-1)?.timestamp ?? speechStartMs));
    let best: TargetHistoryEntry | null = null;
    for (const entry of this.entries) {
      if (entry.timestamp <= speechStartMs) {
        best = entry;
      }
    }
    return best?.targetId ?? null;
  }

  bindTranscript(
    transcript: string,
    speechStartMs: number,
  ): { isDeictic: boolean; targetId: string | null; needsClarification: boolean } {
    const isDeictic = DEICTIC_PATTERN.test(transcript);
    if (!isDeictic) {
      return { isDeictic: false, targetId: null, needsClarification: false };
    }
    const targetId = this.getTargetAt(speechStartMs);
    return {
      isDeictic: true,
      targetId,
      needsClarification: targetId === null,
    };
  }

  clear(): void {
    this.entries = [];
  }
}
