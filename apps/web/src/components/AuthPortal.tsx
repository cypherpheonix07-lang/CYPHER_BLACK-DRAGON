import React, { useEffect, useRef, useState } from "react";
import { Camera, Fingerprint, KeyRound, Lock, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { apiRequest, setStoredToken } from "../services/api";
import { HudFrame } from "./HudFrame";

interface AuthPortalProps {
  mode: "login" | "locked";
  lockReason?: string;
  graceCountdown?: number;
  userEmail?: string;
  onAuthenticated: () => void;
}

function b64uToBuf(b64u: string): ArrayBuffer {
  const pad = "=".repeat((4 - (b64u.length % 4)) % 4);
  const bin = atob((b64u + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function bufToB64u(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function AuthPortal({ mode, lockReason, graceCountdown, userEmail, onAuthenticated }: AuthPortalProps) {
  const [hasPrimaryUser, setHasPrimaryUser] = useState<boolean | null>(null);
  const [tab, setTab] = useState<"login" | "register" | "recover">("login");
  const [email, setEmail] = useState(userEmail || "commander@aether.dev");
  const [username, setUsername] = useState("commander");
  const [displayName, setDisplayName] = useState("Commander");
  const [callsign, setCallsign] = useState("MARK-01");
  const [password, setPassword] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [recoveryOnce, setRecoveryOnce] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState("Camera preview paused — enable for face verification");

  useEffect(() => {
    if (mode === "login") {
      apiRequest<{ has_primary_user: boolean }>("/api/v1/auth/bootstrap-status")
        .then((res) => {
          setHasPrimaryUser(res.has_primary_user);
          if (!res.has_primary_user) setTab("register");
        })
        .catch(() => setHasPrimaryUser(true));
    }
  }, [mode]);

  useEffect(() => {
    return () => {
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const toggleCamera = async () => {
    if (cameraActive) {
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
      setCameraActive(false);
      setCameraStatus("Camera stopped");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
      setCameraStatus("Live camera active — align face inside reticle");
    } catch {
      setCameraStatus("Camera permission denied or hardware unavailable");
    }
  };

  const captureFrameB64 = (): string | null => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth) return null;
    const canvas = document.createElement("canvas");
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(vid, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.85);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      if (mode === "locked") {
        await apiRequest("/api/v1/sentinel/unlock", {
          method: "POST",
          body: JSON.stringify({ password }),
        });
        setPassword("");
        onAuthenticated();
        return;
      }
      if (tab === "register") {
        const res = await apiRequest<{ access_token: string; recovery_code_once?: string }>("/api/v1/auth/register", {
          method: "POST",
          body: JSON.stringify({ email, username, password, display_name: displayName, callsign }),
        });
        setStoredToken(res.access_token);
        if (res.recovery_code_once) {
          setRecoveryOnce(res.recovery_code_once);
          setStatusMsg("Primary operator initialized. Save your one-time recovery code before entering the HUD.");
          return;
        }
        onAuthenticated();
      } else if (tab === "login") {
        const res = await apiRequest<{ access_token: string }>("/api/v1/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        setStoredToken(res.access_token);
        onAuthenticated();
      } else {
        const res = await apiRequest<{ new_recovery_code_once: string }>("/api/v1/auth/recovery/reset", {
          method: "POST",
          body: JSON.stringify({ email, recovery_code: recoveryCode, new_password: password }),
        });
        setRecoveryOnce(res.new_recovery_code_once);
        setStatusMsg("Password reset successful. Sign in with your new password and record the rotated recovery code.");
        setTab("login");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  const handleFaceUnlock = async () => {
    setErrorMsg(null);
    const frame = captureFrameB64();
    if (!frame) {
      setErrorMsg("Enable the live camera preview first to verify your face.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "locked") {
        const res = await apiRequest<{ unlocked: boolean; method: string }>("/api/v1/sentinel/unlock", {
          method: "POST",
          body: JSON.stringify({ frame_b64: frame }),
        });
        setStatusMsg(`Identity verified (${res.method})`);
        onAuthenticated();
      } else {
        const res = await apiRequest<{ verified: boolean; similarity: number; threshold: number }>(
          "/api/v1/sentinel/face/verify",
          { method: "POST", body: JSON.stringify({ frame_b64: frame }) }
        );
        if (res.verified) {
          setStatusMsg(`Face match confirmed (sim=${res.similarity} >= ${res.threshold}).`);
        } else {
          setErrorMsg(`Face verification mismatch (sim=${res.similarity}, threshold=${res.threshold}).`);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Face verification failed");
    } finally {
      setBusy(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setErrorMsg(null);
    if (!window.PublicKeyCredential) {
      setErrorMsg("WebAuthn passkeys are not supported in this browser context.");
      return;
    }
    setBusy(true);
    try {
      const begin = await apiRequest<{ challenge_id: string; options: Record<string, unknown> }>(
        "/api/v1/auth/webauthn/login/options",
        { method: "POST", body: JSON.stringify({ email: email || null }) }
      );
      const opts = begin.options as {
        challenge: string;
        allowCredentials?: Array<{ id: string; type: PublicKeyCredentialType }>;
      };
      const publicKey: PublicKeyCredentialRequestOptions = {
        ...opts,
        challenge: b64uToBuf(opts.challenge),
        allowCredentials: opts.allowCredentials?.map((c) => ({ ...c, id: b64uToBuf(c.id) })),
      };
      const assertion = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null;
      if (!assertion) throw new Error("Passkey prompt dismissed.");
      const resp = assertion.response as AuthenticatorAssertionResponse;
      const finish = await apiRequest<{ access_token: string }>("/api/v1/auth/webauthn/login/verify", {
        method: "POST",
        body: JSON.stringify({
          challenge_id: begin.challenge_id,
          credential: {
            id: assertion.id,
            rawId: bufToB64u(assertion.rawId),
            type: assertion.type,
            response: {
              clientDataJSON: bufToB64u(resp.clientDataJSON),
              authenticatorData: bufToB64u(resp.authenticatorData),
              signature: bufToB64u(resp.signature),
              userHandle: resp.userHandle ? bufToB64u(resp.userHandle) : null,
            },
          },
        }),
      });
      setStoredToken(finish.access_token);
      onAuthenticated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Passkey authentication failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hud-micro-grid fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
      <div className="w-full max-w-4xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono-tech text-[11px] tracking-[0.3em] text-[#00E5FF]">
              AETHER // IDENTITY & SENTINEL GATEWAY
            </p>
            <h1 className="font-hud text-2xl font-bold tracking-wider text-white sm:text-3xl">
              {mode === "locked" ? "SESSION LOCKED — REAUTHENTICATE" : "OPERATOR AUTHENTICATION"}
            </h1>
          </div>
          {mode === "locked" ? (
            <div className="flex items-center gap-2 rounded border border-[#FF2A2A]/60 bg-[#FF2A2A]/15 px-3 py-1.5 text-xs text-[#FF8080]">
              <Lock className="h-4 w-4" />
              <span className="font-mono-tech">{lockReason || "AETHER SENTINEL LOCK ACTIVE"}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-1.5 text-xs text-[#00E5FF]">
              <ShieldCheck className="h-4 w-4" />
              <span className="font-mono-tech">ARGON2ID · WEBAUTHN · LOCAL CV</span>
            </div>
          )}
        </div>

        {typeof graceCountdown === "number" && graceCountdown > 0 && (
          <div className="mb-4 rounded border border-[#FF5500]/60 bg-[#FF5500]/15 px-4 py-2 text-xs text-[#FFB020]">
            Sentinel Grace Countdown: {graceCountdown.toFixed(1)}s
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Left: Biometric Camera & Face Positioning Reticle */}
          <HudFrame
            title="BIOMETRIC PRESENCE SENSOR"
            subtitle="Secondary presence check — encrypted local descriptor only"
            badge={cameraActive ? "CAMERA LIVE" : "PAUSED"}
            accent={mode === "locked" ? "crimson" : "cyan"}
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded border border-[#CBE0F4]/25 bg-[#000000]">
              <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover opacity-90" />
              {/* Orbital Crosshair Reticle overlay */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-44 w-44 rounded-full border-2 border-dashed border-[#00E5FF]/55 shadow-[0_0_24px_rgba(37,99,235,0.28)]" />
                <div className="absolute h-52 w-52 rounded-full border border-[#CBE0F4]/30" />
                <div className="absolute h-px w-56 bg-[#CBE0F4]/20" />
                <div className="absolute h-56 w-px bg-[#CBE0F4]/20" />
              </div>
              {!cameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#02050A]/85 p-4 text-center">
                  <Camera className="h-8 w-8 text-[#00E5FF]/80" />
                  <p className="font-mono-tech text-xs text-[#94B8D4]">{cameraStatus}</p>
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={toggleCamera}
                className="font-mono-tech flex-1 rounded border border-[#CBE0F4]/35 bg-[#2563EB]/20 px-3 py-2 text-xs text-white transition hover:border-[#00E5FF] hover:bg-[#00E5FF]/20"
              >
                {cameraActive ? "PAUSE CAMERA" : "ENABLE CAMERA PREVIEW"}
              </button>
              {mode === "locked" && (
                <button
                  type="button"
                  disabled={busy || !cameraActive}
                  onClick={handleFaceUnlock}
                  className="font-mono-tech flex-1 rounded border border-[#FFB020]/50 bg-[#FF5500]/15 px-3 py-2 text-xs text-[#FFB020] transition hover:bg-[#FF5500]/25 disabled:opacity-40"
                >
                  FACE VERIFY UNLOCK
                </button>
              )}
            </div>

            <p className="mt-2.5 text-[11px] leading-relaxed text-[#7CA0B5]">
              Notice: On-device face comparison assists presence verification and auto-lock. Hardware-backed WebAuthn
              passkeys (Windows Hello / FIDO2) or Argon2id password remain primary security factors.
            </p>
          </HudFrame>

          {/* Right: Password / Register / Passkey / Recovery */}
          <HudFrame
            title={mode === "locked" ? "IDENTITY VERIFICATION" : "CREDENTIALS & PASSKEYS"}
            subtitle={hasPrimaryUser === false ? "Initialize first primary operator account" : "Protected backend session"}
            accent={mode === "locked" ? "amber" : "cyan"}
          >
            {mode === "login" && (
              <div className="mb-3 flex gap-1.5 border-b border-[#00E5FF]/15 pb-2">
                {(["login", "register", "recover"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTab(t);
                      setErrorMsg(null);
                    }}
                    className={`font-mono-tech rounded px-2.5 py-1 text-[11px] uppercase transition ${
                      tab === t
                        ? "border border-[#00E5FF]/60 bg-[#00E5FF]/20 text-[#00E5FF]"
                        : "text-[#7DA7BE] hover:text-white"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}

            {recoveryOnce && (
              <div className="mb-3 rounded border border-[#FFB020]/60 bg-[#FF5500]/15 p-3 text-xs text-[#FFE0A3]">
                <p className="font-hud font-semibold text-[#FFB020]">ONE-TIME RECOVERY CODE</p>
                <p className="font-mono-tech mt-1 text-sm font-bold tracking-wider text-white">{recoveryOnce}</p>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryOnce(null);
                    if (mode === "login" && tab === "register") onAuthenticated();
                  }}
                  className="font-mono-tech mt-2 rounded border border-[#00E5FF]/50 bg-[#00E5FF]/20 px-3 py-1 text-[11px] text-[#00E5FF]"
                >
                  I SAVED THIS CODE — ENTER AETHER HUD
                </button>
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} className="space-y-3">
              {mode === "login" && (
                <div>
                  <label className="font-mono-tech mb-1 block text-[11px] text-[#7DA7BE]">OPERATOR EMAIL</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D]/90 px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
              )}

              {mode === "login" && tab === "register" && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="font-mono-tech mb-1 block text-[10px] text-[#7DA7BE]">USERNAME</label>
                    <input
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D]/90 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[10px] text-[#7DA7BE]">DISPLAY NAME</label>
                    <input
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D]/90 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[10px] text-[#7DA7BE]">CALLSIGN</label>
                    <input
                      value={callsign}
                      onChange={(e) => setCallsign(e.target.value)}
                      className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D]/90 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              )}

              {mode === "login" && tab === "recover" && (
                <div>
                  <label className="font-mono-tech mb-1 block text-[11px] text-[#7DA7BE]">RECOVERY CODE</label>
                  <input
                    required
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value)}
                    placeholder="AETHER-XXXX-XXXX"
                    className="font-mono-tech w-full rounded border border-[#FFB020]/40 bg-[#04070D]/90 px-3 py-2 text-xs text-white"
                  />
                </div>
              )}

              <div>
                <label className="font-mono-tech mb-1 block text-[11px] text-[#7DA7BE]">
                  {tab === "recover" ? "NEW PASSWORD (MIN 10 CHARS, UPPER/LOWER/DIGIT)" : "PASSWORD"}
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D]/90 px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
                />
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded border border-[#FF2A2A]/60 bg-[#FF2A2A]/15 p-2.5 text-xs text-[#FF8A8A]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              {statusMsg && (
                <div className="rounded border border-[#00E5FF]/40 bg-[#00E5FF]/10 p-2.5 text-xs text-[#9EEFFF]">
                  {statusMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="font-hud flex w-full items-center justify-center gap-2 rounded border border-[#00E5FF]/70 bg-[#2563EB]/25 px-4 py-2.5 text-xs font-semibold tracking-widest text-white uppercase transition hover:bg-[#00E5FF]/25 disabled:opacity-50"
              >
                {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                {mode === "locked"
                  ? "UNLOCK AETHER SESSION"
                  : tab === "register"
                    ? "INITIALIZE PRIMARY OPERATOR"
                    : tab === "recover"
                      ? "RESET PASSWORD"
                      : "AUTHORIZE COMMAND ACCESS"}
              </button>
            </form>

            {mode === "login" && tab === "login" && (
              <div className="mt-3 border-t border-[#CBE0F4]/15 pt-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePasskeyLogin}
                  className="font-mono-tech flex w-full items-center justify-center gap-2 rounded border border-[#CBE0F4]/35 bg-[#030A16] px-3 py-2 text-xs text-[#BAE6FD] transition hover:border-[#00E5FF] hover:text-white"
                >
                  <Fingerprint className="h-4 w-4" />
                  SIGN IN WITH PASSKEY / WINDOWS HELLO
                </button>
              </div>
            )}
          </HudFrame>
        </div>
      </div>
    </div>
  );
}
