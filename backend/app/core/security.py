"""Password hashing and session token helpers (stdlib only - HMAC-SHA256)."""

import base64
import hashlib
import hmac
import json
import secrets
import time

from app.core.config import settings
from app.core.logging_config import get_logger

_ALGORITHM = "pbkdf2_sha256"
_ITERATIONS = 260_000
_SALT_BYTES = 16

logger = get_logger("security")


def hash_password(password: str) -> str:
    if not password:
        raise ValueError("Password must not be empty")
    salt = secrets.token_hex(_SALT_BYTES)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), _ITERATIONS
    ).hex()
    return f"{_ALGORITHM}${_ITERATIONS}${salt}${digest}"


def verify_password(password: str, stored: str | None) -> bool:
    if not password or not stored:
        return False
    try:
        algorithm, iterations, salt, digest = stored.split("$", 3)
    except ValueError:
        return False
    if algorithm != _ALGORITHM:
        return False
    try:
        rounds = int(iterations)
    except ValueError:
        return False
    candidate = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), rounds
    ).hex()
    return hmac.compare_digest(candidate, digest)


_TOKEN_VERSION = "v1"


def _signing_key() -> bytes:
    key = (settings.SECRET_KEY or "").strip()
    if not key:
        key = _EPHEMERAL_SECRET
    return key.encode("utf-8")


_EPHEMERAL_SECRET = secrets.token_urlsafe(48)
if not (settings.SECRET_KEY or "").strip():
    logger.warning(
        "SECRET_KEY is not configured - using a random per-process key. "
        "Set SECRET_KEY in the environment for stable sessions."
    )


def _b64encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _b64decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


def create_access_token(subject_id: str, role: str, ttl_seconds: int | None = None) -> str:
    """Create a signed, expiring token identifying a provider (doctor/care staff)."""
    if not subject_id or not role:
        raise ValueError("subject_id and role are required")
    ttl = ttl_seconds if ttl_seconds is not None else settings.ACCESS_TOKEN_TTL_SECONDS
    payload = {
        "v": _TOKEN_VERSION,
        "sub": str(subject_id),
        "role": str(role),
        "exp": int(time.time()) + int(ttl),
    }
    body = _b64encode(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8"))
    signature = _b64encode(hmac.new(_signing_key(), body.encode("ascii"), hashlib.sha256).digest())
    return f"{body}.{signature}"


def decode_access_token(token: str | None) -> dict | None:
    """Return the token payload when the signature is valid and it has not expired."""
    if not token:
        return None
    try:
        body, signature = token.split(".", 1)
    except ValueError:
        return None

    expected = _b64encode(hmac.new(_signing_key(), body.encode("ascii"), hashlib.sha256).digest())
    if not hmac.compare_digest(expected, signature):
        return None

    try:
        payload = json.loads(_b64decode(body))
    except (ValueError, json.JSONDecodeError):
        return None

    if not isinstance(payload, dict) or payload.get("v") != _TOKEN_VERSION:
        return None
    if not payload.get("sub") or not payload.get("role"):
        return None
    try:
        if int(payload.get("exp", 0)) <= int(time.time()):
            return None
    except (TypeError, ValueError):
        return None
    return payload
