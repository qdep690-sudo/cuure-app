"""Tests for server-side Gemini health-story analysis."""

from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException
import requests

from app.controllers.health_story_controller import (
    HealthStoryAnalysisRequest,
    analyze_health_story,
)
from app.core.config import settings


@pytest.fixture(autouse=True)
def restore_gemini_api_key():
    original = settings.GEMINI_API_KEY
    try:
        yield
    finally:
        settings.GEMINI_API_KEY = original


def _response(status_code: int, body: dict) -> MagicMock:
    response = MagicMock(status_code=status_code, ok=status_code < 400)
    response.json.return_value = body
    return response


def test_health_story_requires_server_side_api_key():
    settings.GEMINI_API_KEY = ""

    with pytest.raises(HTTPException) as error:
        analyze_health_story(HealthStoryAnalysisRequest(story="Persistent cough"))

    assert error.value.status_code == 503


@patch("app.controllers.health_story_controller.requests.post")
def test_health_story_proxies_response_without_exposing_key(post: MagicMock):
    settings.GEMINI_API_KEY = "server-only-key"
    provider_response = {"candidates": [{"content": {"parts": [{"text": "{}"}]}}]}
    post.return_value = _response(200, provider_response)

    result = analyze_health_story(HealthStoryAnalysisRequest(story="Persistent cough"))

    assert result == provider_response
    assert post.call_args.kwargs["params"] == {"key": "server-only-key"}
    assert post.call_args.kwargs["json"]["contents"][0]["parts"][0]["text"].find("Persistent cough") >= 0


@patch("app.controllers.health_story_controller.requests.post")
def test_health_story_maps_provider_error_to_safe_response(post: MagicMock):
    settings.GEMINI_API_KEY = "server-only-key"
    post.return_value = _response(429, {"error": {"message": "quota exhausted"}})

    with pytest.raises(HTTPException) as error:
        analyze_health_story(HealthStoryAnalysisRequest(story="Persistent cough"))

    assert error.value.status_code == 502
    assert error.value.detail == "Health-story analysis is temporarily unavailable"


@patch("app.controllers.health_story_controller.requests.post")
def test_health_story_maps_network_failure_to_safe_response(post: MagicMock):
    settings.GEMINI_API_KEY = "server-only-key"
    post.side_effect = requests.RequestException("network unavailable")

    with pytest.raises(HTTPException) as error:
        analyze_health_story(HealthStoryAnalysisRequest(story="Persistent cough"))

    assert error.value.status_code == 503
