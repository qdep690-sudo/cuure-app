"""Focused tests for Google authorization-code exchange and ID-token verification."""

from unittest.mock import MagicMock, patch

import pytest

from app.core.google_oauth import (
    GoogleIdentity,
    GoogleOAuthClient,
    GoogleOAuthError,
    exchange_and_verify_authorization_code,
    exchange_authorization_code,
    verify_id_token,
)


CLIENT = GoogleOAuthClient(
    client_id="client-id.apps.googleusercontent.com",
    client_secret="server-only-secret",
    redirect_uri="cuureapp://oauthredirect",
)


def _token_response(status_code: int, body: dict) -> MagicMock:
    response = MagicMock(status_code=status_code, ok=status_code < 400)
    response.json.return_value = body
    return response


class TestAuthorizationCodeExchange:
    @patch("app.core.google_oauth.requests.post")
    def test_exchanges_code_with_pkce_verifier(self, post: MagicMock):
        post.return_value = _token_response(200, {"id_token": "google.id.token"})

        token = exchange_authorization_code("one-time-code", "pkce-verifier", CLIENT)

        assert token == "google.id.token"
        post.assert_called_once_with(
            "https://oauth2.googleapis.com/token",
            data={
                "code": "one-time-code",
                "client_id": CLIENT.client_id,
                "client_secret": CLIENT.client_secret,
                "code_verifier": "pkce-verifier",
                "grant_type": "authorization_code",
                "redirect_uri": CLIENT.redirect_uri,
            },
            timeout=10,
        )

    def test_rejects_missing_code_or_verifier(self):
        with pytest.raises(GoogleOAuthError, match="Authorization code is required"):
            exchange_authorization_code("", "verifier", CLIENT)
        with pytest.raises(GoogleOAuthError, match="PKCE code verifier is required"):
            exchange_authorization_code("code", "", CLIENT)

    @patch("app.core.google_oauth.requests.post")
    def test_maps_replayed_or_expired_code_to_oauth_error(self, post: MagicMock):
        post.return_value = _token_response(400, {"error": "invalid_grant"})

        with pytest.raises(GoogleOAuthError) as error:
            exchange_authorization_code("replayed-code", "verifier", CLIENT)

        assert error.value.error_code == "invalid_grant"

    @patch("app.core.google_oauth.requests.post")
    def test_rejects_response_without_id_token(self, post: MagicMock):
        post.return_value = _token_response(200, {"access_token": "not-a-session-token"})

        with pytest.raises(GoogleOAuthError) as error:
            exchange_authorization_code("code", "verifier", CLIENT)

        assert error.value.error_code == "invalid_provider_response"


class TestIdTokenVerification:
    @patch("app.core.google_oauth.google_id_token.verify_oauth2_token")
    def test_accepts_verified_identity(self, verify: MagicMock):
        verify.return_value = {
            "iss": "https://accounts.google.com",
            "aud": CLIENT.client_id,
            "sub": "google-subject",
            "email": "Member@Example.com",
            "email_verified": True,
            "name": "Cuure Member",
        }

        identity = verify_id_token("signed-token", CLIENT.client_id)

        assert identity == GoogleIdentity("google-subject", "member@example.com", "Cuure Member", True)
        verify.assert_called_once()

    @pytest.mark.parametrize(
        "payload",
        [
            {"iss": "https://issuer.invalid", "sub": "subject", "email": "member@example.com", "email_verified": True},
            {"iss": "https://accounts.google.com", "sub": "", "email": "member@example.com", "email_verified": True},
            {"iss": "https://accounts.google.com", "sub": "subject", "email": "", "email_verified": True},
            {"iss": "https://accounts.google.com", "sub": "subject", "email": "member@example.com", "email_verified": False},
        ],
    )
    @patch("app.core.google_oauth.google_id_token.verify_oauth2_token")
    def test_rejects_missing_or_unverified_claims(self, verify: MagicMock, payload: dict):
        verify.return_value = payload

        with pytest.raises(GoogleOAuthError):
            verify_id_token("signed-token", CLIENT.client_id)

    @patch("app.core.google_oauth.google_id_token.verify_oauth2_token")
    def test_rejects_invalid_signature_audience_or_expiration(self, verify: MagicMock):
        verify.side_effect = ValueError("Token used too late")

        with pytest.raises(GoogleOAuthError) as error:
            verify_id_token("invalid-token", CLIENT.client_id)

        assert error.value.error_code == "invalid_token"

    @patch("app.core.google_oauth.verify_id_token")
    @patch("app.core.google_oauth.exchange_authorization_code")
    def test_exchanges_then_verifies(self, exchange: MagicMock, verify: MagicMock):
        exchange.return_value = "signed-id-token"
        verify.return_value = GoogleIdentity("subject", "member@example.com", "Member", True)

        result = exchange_and_verify_authorization_code("code", "verifier", CLIENT)

        assert result.google_id == "subject"
        exchange.assert_called_once_with("code", "verifier", CLIENT)
        verify.assert_called_once_with("signed-id-token", CLIENT.client_id)
