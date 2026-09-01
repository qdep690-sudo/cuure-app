"""Google OAuth authorization-code exchange and OpenID Connect verification."""

from dataclasses import dataclass
from typing import Any

import requests
from google.auth.transport.requests import Request
from google.oauth2 import id_token as google_id_token

from app.core.logging_config import get_logger

logger = get_logger("google_oauth")

GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
GOOGLE_ISSUERS = {"https://accounts.google.com", "accounts.google.com"}


class GoogleOAuthError(Exception):
    """A failed authorization-code exchange or identity-token verification."""

    def __init__(self, message: str, error_code: str = "oauth_error"):
        super().__init__(message)
        self.error_code = error_code


@dataclass(frozen=True)
class GoogleOAuthClient:
    """Server-side configuration for one registered Google OAuth client."""

    client_id: str
    redirect_uri: str
    client_secret: str = ""


@dataclass(frozen=True)
class GoogleIdentity:
    """Identity claims accepted only after cryptographic ID-token verification."""

    google_id: str
    email: str
    name: str
    email_verified: bool


def exchange_authorization_code(
    authorization_code: str,
    code_verifier: str,
    client: GoogleOAuthClient,
) -> str:
    """Exchange a one-time authorization code using the original PKCE verifier."""
    if not authorization_code:
        raise GoogleOAuthError("Authorization code is required", "invalid_request")
    if not code_verifier:
        raise GoogleOAuthError("PKCE code verifier is required", "invalid_request")
    if not client.client_id or not client.redirect_uri:
        raise GoogleOAuthError("Google OAuth is not configured", "server_configuration")

    form = {
        "code": authorization_code,
        "client_id": client.client_id,
        "code_verifier": code_verifier,
        "grant_type": "authorization_code",
        "redirect_uri": client.redirect_uri,
    }
    if client.client_secret:
        form["client_secret"] = client.client_secret

    try:
        response = requests.post(GOOGLE_TOKEN_ENDPOINT, data=form, timeout=10)
    except requests.RequestException as exc:
        logger.warning("Google token exchange request failed: %s", exc)
        raise GoogleOAuthError("Google OAuth service is unavailable", "provider_unavailable") from exc

    try:
        body: dict[str, Any] = response.json()
    except ValueError:
        body = {}

    if not response.ok:
        error_code = str(body.get("error") or "oauth_error")
        logger.info("Google token exchange rejected with %s", error_code)
        raise GoogleOAuthError("Google authorization code was rejected", error_code)

    token = body.get("id_token")
    if not isinstance(token, str) or not token:
        logger.warning("Google token exchange response had no ID token")
        raise GoogleOAuthError("Google did not return an ID token", "invalid_provider_response")
    return token


def verify_id_token(id_token: str, audience: str) -> GoogleIdentity:
    """Verify the ID token's signature, issuer, audience, expiry, and identity claims."""
    if not id_token:
        raise GoogleOAuthError("Google ID token is required", "invalid_provider_response")
    if not audience:
        raise GoogleOAuthError("Google OAuth is not configured", "server_configuration")

    try:
        payload = google_id_token.verify_oauth2_token(id_token, Request(), audience=audience)
    except ValueError as exc:
        logger.info("Google ID token verification failed: %s", exc)
        raise GoogleOAuthError("Google identity token is invalid or expired", "invalid_token") from exc
    except Exception as exc:
        logger.warning("Unable to retrieve or verify Google signing keys: %s", exc)
        raise GoogleOAuthError("Google OAuth service is unavailable", "provider_unavailable") from exc

    if payload.get("iss") not in GOOGLE_ISSUERS:
        raise GoogleOAuthError("Google identity token issuer is invalid", "invalid_token")

    google_id = payload.get("sub")
    email = payload.get("email")
    if not isinstance(google_id, str) or not google_id:
        raise GoogleOAuthError("Google identity token has no subject", "invalid_token")
    if not isinstance(email, str) or not email:
        raise GoogleOAuthError("Google identity token has no email", "invalid_token")
    if payload.get("email_verified") is not True:
        raise GoogleOAuthError("Google email address is not verified", "email_not_verified")

    return GoogleIdentity(
        google_id=google_id,
        email=email.strip().lower(),
        name=str(payload.get("name") or "").strip(),
        email_verified=True,
    )


def exchange_and_verify_authorization_code(
    authorization_code: str,
    code_verifier: str,
    client: GoogleOAuthClient,
) -> GoogleIdentity:
    """Exchange a code then return the cryptographically verified Google identity."""
    id_token = exchange_authorization_code(authorization_code, code_verifier, client)
    return verify_id_token(id_token, client.client_id)
