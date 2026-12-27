import type { CameraLifecycleStatus } from "./protocol";

export type CameraConsumerId = "gesture" | "sentinel" | "multimodal" | "auth";

export interface CameraSnapshot {
  status: CameraLifecycleStatus;
  liveTrackCount: number;
  consumers: CameraConsumerId[];
  errorMessage: string | null;
}

type SnapshotListener = (snapshot: CameraSnapshot) => void;

const DEFAULT_CONSTRAINTS: MediaStreamConstraints = {
  video: {
    width: { ideal: 640 },
    height: { ideal: 480 },
    frameRate: { ideal: 30 },
    facingMode: "user",
  },
  audio: false,
};

/**
 * Single reference-counted browser CameraManager.
 * - Never acquires the camera automatically on import or mount.
 * - Coordinates gesture, sentinel, multimodal, and auth video consumers.
 * - Exposes true track.readyState === "live" status for the CAMERA LIVE chip.
 * - Releases tracks immediately when the last consumer leaves or on lock/shutdown.
 */
class BrowserCameraManager {
  private stream: MediaStream | null = null;
  private consumers = new Set<CameraConsumerId>();
  private inFlightAcquire: Promise<MediaStream> | null = null;
  private acquireEpoch = 0;
  private status: CameraLifecycleStatus = "permission_required";
  private errorMessage: string | null = null;
  private listeners = new Set<SnapshotListener>();

  getSnapshot(): CameraSnapshot {
    const liveTracks = this.getLiveTracks();
    return {
      status: liveTracks.length > 0 && this.status === "permission_required" ? "connected" : this.status,
      liveTrackCount: liveTracks.length,
      consumers: Array.from(this.consumers),
      errorMessage: this.errorMessage,
    };
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  private getLiveTracks(): MediaStreamTrack[] {
    if (!this.stream) return [];
    return this.stream.getVideoTracks().filter((t) => t.readyState === "live");
  }

  private bindTrackListeners(stream: MediaStream): void {
    stream.getVideoTracks().forEach((track) => {
      track.addEventListener("ended", () => {
        if (this.getLiveTracks().length === 0) {
          this.stream = null;
          this.consumers.clear();
          this.status = "suspended";
          this.errorMessage = "Camera stream ended";
          this.emit();
        }
      });
    });
  }

  setConsumerStatus(status: CameraLifecycleStatus, errorMessage: string | null = null): void {
    // CAMERA LIVE reflects real track.readyState; never mark active without a live track
    if (status === "active" && this.getLiveTracks().length === 0) {
      return;
    }
    this.status = status;
    this.errorMessage = errorMessage;
    this.emit();
  }

  async acquire(
    consumer: CameraConsumerId,
    constraints: MediaStreamConstraints = DEFAULT_CONSTRAINTS,
    arbitrationCheck?: () => Promise<{ allowed: boolean; reason?: string }>,
  ): Promise<MediaStream> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      this.status = "unavailable";
      this.errorMessage = "Camera API unavailable in this environment";
      this.emit();
      throw new Error(this.errorMessage);
    }

    const existingLive = this.getLiveTracks();
    if (this.stream && existingLive.length > 0) {
      this.consumers.add(consumer);
      if (this.status !== "active" && this.status !== "initialising") {
        this.status = "connected";
      }
      this.errorMessage = null;
      this.emit();
      return this.stream;
    }

    if (this.inFlightAcquire) {
      this.consumers.add(consumer);
      const stream = await this.inFlightAcquire;
      if (!this.consumers.has(consumer)) {
        // Released while acquisition was still pending
        if (this.consumers.size === 0) this.forceShutdown();
        throw new Error("Camera acquisition cancelled");
      }
      return stream;
    }

    this.consumers.add(consumer);
    const epoch = ++this.acquireEpoch;
    this.status = "initialising";
    this.errorMessage = null;
    this.emit();

    const promise = (async () => {
      let leaseBlocked = false;
      try {
        if (arbitrationCheck) {
          let blockedByLease = false;
          let blockedReason = "Camera currently held by Python Sentinel/Vision";
          try {
            const lease = await arbitrationCheck();
            if (!lease.allowed) {
              blockedByLease = true;
              blockedReason = lease.reason || blockedReason;
            }
          } catch {
            // Offline/auth-unavailable arbitration check fails open to browser permission prompt
          }
          if (this.acquireEpoch !== epoch || !this.consumers.has(consumer)) {
            throw new Error("Camera acquisition cancelled");
          }
          if (blockedByLease) {
            leaseBlocked = true;
            this.consumers.delete(consumer);
            this.status = "in_use";
            this.errorMessage = blockedReason;
            this.emit();
            throw new Error(blockedReason);
          }
        }

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (this.acquireEpoch !== epoch || !this.consumers.has(consumer)) {
          stream.getTracks().forEach((t) => t.stop());
          throw new Error("Camera acquisition cancelled");
        }
        this.stream = stream;
        this.bindTrackListeners(stream);
        this.status = "connected";
        this.errorMessage = null;
        this.emit();
        return stream;
      } catch (err: unknown) {
        if (this.acquireEpoch === epoch && !leaseBlocked) {
          this.consumers.delete(consumer);
          const name = err instanceof Error ? err.name : "";
          const msg = err instanceof Error ? err.message : "";
          if (name === "NotReadableError" || name === "TrackStartError") {
            this.status = "in_use";
            this.errorMessage = "Camera in use by another application";
          } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
            this.status = "unavailable";
            this.errorMessage = "No camera hardware found";
          } else if (name === "NotAllowedError" || name === "PermissionDeniedError") {
            this.status = "permission_required";
            this.errorMessage = "Camera permission denied";
          } else if (msg === "Camera acquisition cancelled") {
            this.status = "suspended";
            this.errorMessage = null;
          } else {
            this.status = "error";
            this.errorMessage = msg || "Camera initialization failed";
          }
          this.emit();
        }
        throw err;
      } finally {
        if (this.acquireEpoch === epoch) {
          this.inFlightAcquire = null;
        }
      }
    })();

    this.inFlightAcquire = promise;
    return promise;
  }

  release(consumer: CameraConsumerId): void {
    this.consumers.delete(consumer);
    if (this.consumers.size === 0) {
      this.forceShutdown();
    } else {
      this.emit();
    }
  }

  /** Immediately stop all video tracks and invalidate any in-flight permission requests. */
  forceShutdown(nextStatus: CameraLifecycleStatus = "permission_required"): void {
    this.acquireEpoch += 1;
    this.inFlightAcquire = null;
    this.consumers.clear();
    if (this.stream) {
      this.stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      this.stream = null;
    }
    this.status = nextStatus;
    this.errorMessage = null;
    this.emit();
  }

  isLive(): boolean {
    return this.getLiveTracks().length > 0;
  }
}

export const cameraManager = new BrowserCameraManager();
