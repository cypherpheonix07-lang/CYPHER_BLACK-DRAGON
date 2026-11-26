"""AETHER Sentinel — Continuous biometric presence & 8-second auto-lock state machine."""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Dict, Optional


SENTINEL_STATES = (
    "SECURE",
    "PRESENCE_CHECK",
    "NO_FACE",
    "UNKNOWN_FACE",
    "GRACE_PERIOD",
    "LOCKED",
    "REAUTHENTICATION",
    "SECURITY_ALERT",
    "SENSOR_UNAVAILABLE",
)


@dataclass
class SentinelSessionState:
    session_id: str
    state: str = "SECURE"
    monitoring_enabled: bool = False
    grace_seconds: float = 8.0
    grace_started_mono: Optional[float] = None
    consecutive_absence: int = 0
    consecutive_unknown: int = 0
    consecutive_verified: int = 0
    last_similarity: Optional[float] = None
    last_reason: str = "Monitoring paused (explicit consent required)"
    sensor_healthy: bool = True
    debounce_frames: int = 2

    def remaining_grace(self, now_mono: Optional[float] = None) -> float:
        if self.state != "GRACE_PERIOD" or self.grace_started_mono is None:
            return 0.0
        now = time.monotonic() if now_mono is None else now_mono
        return round(max(0.0, self.grace_seconds - (now - self.grace_started_mono)), 2)

    def to_dict(self, now_mono: Optional[float] = None) -> Dict[str, object]:
        return {
            "session_id": self.session_id,
            "state": self.state,
            "monitoring_enabled": self.monitoring_enabled,
            "grace_seconds": self.grace_seconds,
            "remaining_grace_seconds": self.remaining_grace(now_mono),
            "last_similarity": self.last_similarity,
            "last_reason": self.last_reason,
            "sensor_healthy": self.sensor_healthy,
            "consecutive_absence": self.consecutive_absence,
            "consecutive_unknown": self.consecutive_unknown,
        }


class SentinelManager:
    """In-memory per-session Sentinel state machine synchronized with persistent DB session locks."""

    def __init__(self) -> None:
        self._sessions: Dict[str, SentinelSessionState] = {}

    def get(self, session_id: str, default_grace: float = 8.0) -> SentinelSessionState:
        st = self._sessions.get(session_id)
        if st is None:
            st = SentinelSessionState(session_id=session_id, grace_seconds=default_grace)
            self._sessions[session_id] = st
        return st

    def configure(
        self,
        session_id: str,
        *,
        monitoring_enabled: Optional[bool] = None,
        grace_seconds: Optional[float] = None,
    ) -> SentinelSessionState:
        st = self.get(session_id)
        if grace_seconds is not None:
            st.grace_seconds = max(3.0, min(60.0, float(grace_seconds)))
        if monitoring_enabled is not None:
            st.monitoring_enabled = monitoring_enabled
            if monitoring_enabled and st.state != "LOCKED":
                st.state = "PRESENCE_CHECK"
                st.last_reason = "Continuous Sentinel presence verification active"
            elif not monitoring_enabled and st.state != "LOCKED":
                st.state = "SECURE"
                st.grace_started_mono = None
                st.consecutive_absence = 0
                st.consecutive_unknown = 0
                st.last_reason = "Camera monitoring paused by operator"
        return st

    def evaluate_presence(
        self,
        session_id: str,
        *,
        face_detected: bool,
        matched: bool,
        similarity: Optional[float],
        sensor_ok: bool = True,
        auto_lock_on_absence: bool = True,
        auto_lock_on_unknown: bool = True,
        now_mono: Optional[float] = None,
    ) -> Dict[str, object]:
        """Advance state machine using temporal debounce and configurable grace countdown."""
        now = time.monotonic() if now_mono is None else now_mono
        st = self.get(session_id)
        st.last_similarity = similarity
        st.sensor_healthy = sensor_ok

        if st.state == "LOCKED":
            return {"state": st.to_dict(now), "should_lock": False, "event": None}

        if not sensor_ok:
            st.state = "SENSOR_UNAVAILABLE"
            st.last_reason = "Camera sensor unavailable or disconnected (fail-secure warning)"
            if st.grace_started_mono is None:
                st.grace_started_mono = now
            remaining = max(0.0, st.grace_seconds - (now - st.grace_started_mono))
            if remaining <= 0.0:
                st.state = "LOCKED"
                return {
                    "state": st.to_dict(now),
                    "should_lock": True,
                    "event": ("SENSOR_LOCK", "warning", "Session locked after camera sensor loss exceeded grace period."),
                }
            return {"state": st.to_dict(now), "should_lock": False, "event": ("SENSOR_UNAVAILABLE", "warning", st.last_reason)}

        if not face_detected:
            st.consecutive_verified = 0
            st.consecutive_unknown = 0
            st.consecutive_absence += 1
            if not auto_lock_on_absence:
                st.state = "NO_FACE"
                st.last_reason = "Operator absent (absence auto-lock disabled)"
                return {"state": st.to_dict(now), "should_lock": False, "event": None}

            if st.consecutive_absence >= st.debounce_frames:
                if st.grace_started_mono is None:
                    st.grace_started_mono = now
                    st.state = "GRACE_PERIOD"
                    st.last_reason = f"No face detected — locking in {int(st.grace_seconds)}s"
                    return {
                        "state": st.to_dict(now),
                        "should_lock": False,
                        "event": ("NO_FACE_GRACE_STARTED", "warning", st.last_reason),
                    }
                st.state = "GRACE_PERIOD"
                rem = st.remaining_grace(now)
                st.last_reason = f"Prolonged absence — locking in {rem:.1f}s"
                if rem <= 0.0:
                    st.state = "LOCKED"
                    st.last_reason = "Auto-locked after prolonged operator absence"
                    return {
                        "state": st.to_dict(now),
                        "should_lock": True,
                        "event": ("AUTO_LOCK_ABSENCE", "warning", st.last_reason),
                    }
            else:
                st.state = "NO_FACE"
                st.last_reason = "Temporary face absence check (debounce)"
            return {"state": st.to_dict(now), "should_lock": False, "event": None}

        if not matched:
            st.consecutive_verified = 0
            st.consecutive_absence = 0
            st.consecutive_unknown += 1
            if not auto_lock_on_unknown:
                st.state = "UNKNOWN_FACE"
                st.last_reason = "Unrecognized face observed"
                return {"state": st.to_dict(now), "should_lock": False, "event": None}

            if st.consecutive_unknown >= st.debounce_frames:
                if st.grace_started_mono is None:
                    st.grace_started_mono = now
                    st.state = "GRACE_PERIOD"
                    st.last_reason = f"Unknown face detected (sim={similarity}) — locking in {int(st.grace_seconds)}s"
                    return {
                        "state": st.to_dict(now),
                        "should_lock": False,
                        "event": ("UNKNOWN_FACE_DETECTED", "critical", st.last_reason),
                    }
                st.state = "GRACE_PERIOD"
                rem = st.remaining_grace(now)
                st.last_reason = f"Unknown face alert — locking in {rem:.1f}s"
                if rem <= 0.0:
                    st.state = "LOCKED"
                    st.last_reason = "Security lock triggered by persistent unknown face"
                    return {
                        "state": st.to_dict(now),
                        "should_lock": True,
                        "event": ("AUTO_LOCK_UNKNOWN_FACE", "critical", st.last_reason),
                    }
            else:
                st.state = "UNKNOWN_FACE"
                st.last_reason = "Ambiguous frame — confirming face identity"
            return {"state": st.to_dict(now), "should_lock": False, "event": None}

        # Verified authorized operator
        st.consecutive_absence = 0
        st.consecutive_unknown = 0
        st.consecutive_verified += 1
        st.grace_started_mono = None
        st.state = "SECURE"
        st.last_reason = f"Authorized operator verified (similarity={similarity})"
        return {"state": st.to_dict(now), "should_lock": False, "event": None}

    def mark_locked(self, session_id: str, reason: str, alert: bool = False) -> SentinelSessionState:
        st = self.get(session_id)
        st.state = "SECURITY_ALERT" if alert else "LOCKED"
        st.grace_started_mono = None
        st.last_reason = reason
        return st

    def mark_unlocked(self, session_id: str) -> SentinelSessionState:
        st = self.get(session_id)
        st.state = "SECURE"
        st.grace_started_mono = None
        st.consecutive_absence = 0
        st.consecutive_unknown = 0
        st.last_reason = "Operator identity reauthenticated"
        return st


sentinel_manager = SentinelManager()
