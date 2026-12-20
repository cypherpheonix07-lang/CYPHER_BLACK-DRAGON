"""Cryptographic primitives: Argon2id passwords, AES-256-GCM field encryption, JWT & HMAC tokens."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class PasswordService:
    """Argon2id password hashing and complexity validation."""

    def __init__(self) -> None:
        self._hasher = PasswordHasher(
            time_cost=3,
            memory_cost=65536,
            parallelism=4,
            hash_len=32,
            salt_len=16,
        )

    def validate_strength(self, password: str) -> Optional[str]:
        """Return validation error string if password is weak, else None."""
        if len(password) < 10:
            return "Password must be at least 10 characters."
        if not any(c.isupper() for c in password):
            return "Password must contain at least one uppercase letter."
        if not any(c.islower() for c in password):
            return "Password must contain at least one lowercase letter."
        if not any(c.isdigit() for c in password):
            return "Password must contain at least one digit."
        return None

    def hash_password(self, password: str) -> str:
        return self._hasher.hash(password)

    def verify_password(self, stored_hash: str, candidate: str) -> bool:
        try:
            return self._hasher.verify(stored_hash, candidate)
        except (VerifyMismatchError, VerificationError, InvalidHashError):
            return False

    def needs_rehash(self, stored_hash: str) -> bool:
        try:
            return self._hasher.check_needs_rehash(stored_hash)
        except InvalidHashError:
            return False


class FieldCipher:
    """AES-256-GCM authenticated encryption for OAuth tokens, API keys, and face templates."""

    PREFIX = "enc:v1:"

    def __init__(self, master_key_b64: str) -> None:
        raw = self._decode_key(master_key_b64)
        self._aesgcm = AESGCM(raw)

    @staticmethod
    def _decode_key(value: str) -> bytes:
        try:
            decoded = base64.urlsafe_b64decode(value.encode("ascii"))
            if len(decoded) == 32:
                return decoded
        except Exception:
            pass
        return hashlib.sha256(value.encode("utf-8")).digest()

    def encrypt_str(self, plaintext: str, aad: str = "aether") -> str:
        if not plaintext:
            return ""
        nonce = os.urandom(12)
        ct = self._aesgcm.encrypt(nonce, plaintext.encode("utf-8"), aad.encode("utf-8"))
        blob = base64.urlsafe_b64encode(nonce + ct).decode("ascii")
        return f"{self.PREFIX}{blob}"

    def decrypt_str(self, token: str, aad: str = "aether") -> str:
        if not token:
            return ""
        if not token.startswith(self.PREFIX):
            return token
        payload = base64.urlsafe_b64decode(token[len(self.PREFIX) :].encode("ascii"))
        nonce, ct = payload[:12], payload[12:]
        pt = self._aesgcm.decrypt(nonce, ct, aad.encode("utf-8"))
        return pt.decode("utf-8")

    def encrypt_json(self, obj: Any, aad: str = "aether") -> str:
        return self.encrypt_str(json.dumps(obj, separators=(",", ":")), aad=aad)

    def decrypt_json(self, token: str, aad: str = "aether") -> Any:
        raw = self.decrypt_str(token, aad=aad)
        return json.loads(raw) if raw else None


class TokenService:
    """Short-lived HS256 JWT tokens and HMAC companion pairing signatures."""

    def __init__(self, jwt_secret: str, companion_secret: str) -> None:
        self._jwt_secret = jwt_secret
        self._companion_secret = companion_secret.encode("utf-8")

    def issue_access_token(
        self,
        *,
        user_id: str,
        session_id: str,
        role: str,
        ttl_minutes: int = 60,
    ) -> str:
        now = datetime.now(timezone.utc)
        payload: Dict[str, Any] = {
            "sub": user_id,
            "sid": session_id,
            "role": role,
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=ttl_minutes)).timestamp()),
            "jti": secrets.token_hex(12),
        }
        return jwt.encode(payload, self._jwt_secret, algorithm="HS256")

    def decode_access_token(self, token: str) -> Dict[str, Any]:
        return jwt.decode(token, self._jwt_secret, algorithms=["HS256"])

    def sign_companion_token(self, user_id: str, device_id: str, ttl_seconds: int = 3600) -> str:
        exp = int((datetime.now(timezone.utc) + timedelta(seconds=ttl_seconds)).timestamp())
        msg = f"{user_id}:{device_id}:{exp}".encode("utf-8")
        sig = hmac.new(self._companion_secret, msg, hashlib.sha256).hexdigest()
        return base64.urlsafe_b64encode(f"{user_id}:{device_id}:{exp}:{sig}".encode("utf-8")).decode("ascii")

    def verify_companion_token(self, token: str) -> Optional[Dict[str, str]]:
        try:
            if not token:
                return None

            # Reject ignored suffixes, invalid alphabet characters, and non-canonical
            # encodings before parsing the signed payload.
            token_bytes = token.encode("ascii")
            payload = base64.b64decode(token_bytes, altchars=b"-_", validate=True)
            if base64.urlsafe_b64encode(payload).decode("ascii") != token:
                return None

            decoded = payload.decode("utf-8")
            user_id, device_id, exp_s, sig = decoded.split(":", 3)
            exp = int(exp_s)
            if exp < int(datetime.now(timezone.utc).timestamp()):
                return None
            msg = f"{user_id}:{device_id}:{exp}".encode("utf-8")
            expected = hmac.new(self._companion_secret, msg, hashlib.sha256).hexdigest()
            if not hmac.compare_digest(sig, expected):
                return None
            return {"user_id": user_id, "device_id": device_id}
        except (UnicodeError, ValueError, TypeError):
            return None
        except Exception:
            return None

    @staticmethod
    def hash_token(raw: str) -> str:
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()
