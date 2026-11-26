"""Unit tests for Argon2id, AES-256-GCM, JWT/HMAC tokens, and Sentinel 8s auto-lock."""

from __future__ import annotations

import pytest

from services.aether_core.crypto import FieldCipher, PasswordService, TokenService
from services.aether_core.vision.sentinel import SentinelManager


def test_password_argon2id_and_strength() -> None:
    svc = PasswordService()
    assert svc.validate_strength("weak") is not None
    assert svc.validate_strength("alllowercase123") is not None
    assert svc.validate_strength("AetherCommand99!") is None

    hashed = svc.hash_password("AetherCommand99!")
    assert hashed.startswith("$argon2id$")
    assert svc.verify_password(hashed, "AetherCommand99!") is True
    assert svc.verify_password(hashed, "WrongPassword99!") is False


def test_aes256_gcm_field_cipher() -> None:
    cipher = FieldCipher("dGVzdC1tYXN0ZXIta2V5LTMyLWJ5dGVzLWxvbmctYWFh")
    ct = cipher.encrypt_str("sk-secret-api-token-1234", aad="provider:openai")
    assert ct.startswith("enc:v1:")
    assert "sk-secret" not in ct
    assert cipher.decrypt_str(ct, aad="provider:openai") == "sk-secret-api-token-1234"
    with pytest.raises(Exception):
        cipher.decrypt_str(ct, aad="provider:wrong")


def test_companion_hmac_token_roundtrip() -> None:
    tok_svc = TokenService("jwt-secret-12345678901234567890123456", "comp-secret-1234567890123456")
    signed = tok_svc.sign_companion_token("user-1", "dev-9", ttl_seconds=60)
    verified = tok_svc.verify_companion_token(signed)
    assert verified == {"user_id": "user-1", "device_id": "dev-9"}
    assert tok_svc.verify_companion_token(signed + "tamper") is None


def test_sentinel_eight_second_grace_and_debounce() -> None:
    mgr = SentinelManager()
    mgr.configure("sess-1", monitoring_enabled=True, grace_seconds=8.0)

    # Frame 1 missing face -> debounce, no grace countdown yet
    r1 = mgr.evaluate_presence("sess-1", face_detected=False, matched=False, similarity=None, now_mono=100.0)
    assert r1["should_lock"] is False
    assert r1["state"]["state"] == "NO_FACE"

    # Frame 2 missing face -> enters 8s GRACE_PERIOD
    r2 = mgr.evaluate_presence("sess-1", face_detected=False, matched=False, similarity=None, now_mono=101.0)
    assert r2["should_lock"] is False
    assert r2["state"]["state"] == "GRACE_PERIOD"
    assert r2["state"]["remaining_grace_seconds"] == 8.0

    # At t+4s -> still waiting in GRACE_PERIOD
    r3 = mgr.evaluate_presence("sess-1", face_detected=False, matched=False, similarity=None, now_mono=105.0)
    assert r3["should_lock"] is False
    assert r3["state"]["remaining_grace_seconds"] == 4.0

    # At t+8.1s -> auto-lock triggers
    r4 = mgr.evaluate_presence("sess-1", face_detected=False, matched=False, similarity=None, now_mono=109.2)
    assert r4["should_lock"] is True
    assert r4["state"]["state"] == "LOCKED"
    assert r4["event"][0] == "AUTO_LOCK_ABSENCE"


def test_sentinel_unknown_face_and_sensor_loss() -> None:
    mgr = SentinelManager()
    mgr.configure("sess-2", monitoring_enabled=True, grace_seconds=8.0)
    mgr.evaluate_presence("sess-2", face_detected=True, matched=False, similarity=0.31, now_mono=10.0)
    r2 = mgr.evaluate_presence("sess-2", face_detected=True, matched=False, similarity=0.29, now_mono=11.0)
    assert r2["state"]["state"] == "GRACE_PERIOD"
    assert r2["event"][0] == "UNKNOWN_FACE_DETECTED"
    assert r2["event"][1] == "critical"

    # Authorized face returns before 8s expires -> cancels grace period
    r3 = mgr.evaluate_presence("sess-2", face_detected=True, matched=True, similarity=0.88, now_mono=14.0)
    assert r3["should_lock"] is False
    assert r3["state"]["state"] == "SECURE"
    assert r3["state"]["remaining_grace_seconds"] == 0.0

    # Camera disconnected -> reports SENSOR_UNAVAILABLE (not intruder)
    r4 = mgr.evaluate_presence("sess-2", face_detected=False, matched=False, similarity=None, sensor_ok=False, now_mono=20.0)
    assert r4["state"]["state"] == "SENSOR_UNAVAILABLE"
    assert r4["event"][0] == "SENSOR_UNAVAILABLE"
