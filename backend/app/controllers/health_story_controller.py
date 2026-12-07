"""Server-side Gemini health-story analysis endpoint."""

from typing import Any
import re

import requests
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.auth import CurrentProvider, get_current_patient
from app.core.logging_config import get_logger

router = APIRouter(prefix="/api", tags=["health-story"])
logger = get_logger("health_story")

GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent"


class HealthStoryAnalysisRequest(BaseModel):
    story: str = Field(min_length=1, max_length=4000)


def _minimize_story(story: str) -> str:
    """Remove common direct identifiers before sending the free-text story."""
    minimized = re.sub(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b", "[email removed]", story)
    minimized = re.sub(
        r"(?<!\d)(?:\+?91[\s-]?)?[6-9](?:[\s-]?\d){9}(?!\d)",
        "[phone removed]",
        minimized,
    )
    minimized = re.sub(r"\b\d{12}\b", "[identifier removed]", minimized)
    return minimized


def _analysis_prompt(story: str) -> str:
    return f'''You are a medical assistant. Analyze this health story and respond ONLY with valid JSON, no markdown.

Health story: "{story}"

Return exactly this JSON:
{{
  "specialization": "single best matching doctor specialization from: Cardiologist, Pulmonologist, Orthopedist, Gastroenterologist, Neurologist, Ophthalmologist, Dermatologist, ENT Specialist, Rheumatologist, General Physician",
  "all_specializations": ["list", "of", "recommended", "specializations", "in", "order"],
  "keywords": ["symptom1", "symptom2", "symptom3"],
  "summary": "1-2 sentence plain language summary of the health concern",
  "urgency": "low or medium or high",
  "urgency_reason": "brief reason for urgency level"
}}

Rules:
- specialization must EXACTLY match one of the listed options
- keywords: 3-6 key symptoms extracted from the story
- urgency high = emergency/very concerning, medium = needs prompt attention, low = routine'''


@router.post("/health-story/analyze")
def analyze_health_story(
    payload: HealthStoryAnalysisRequest,
    _patient: CurrentProvider = Depends(get_current_patient),
) -> dict[str, Any]:
    """Call Gemini using a server-only API key and return its existing response shape."""
    api_key = settings.GEMINI_API_KEY.strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Health-story analysis is not configured",
        )

    minimized_story = _minimize_story(payload.story)
    try:
        response = requests.post(
            GEMINI_ENDPOINT,
            params={"key": api_key},
            json={
                "contents": [{"parts": [{"text": _analysis_prompt(minimized_story)}]}],
                "generationConfig": {"temperature": 0.2, "maxOutputTokens": 512},
            },
            timeout=20,
        )
    except requests.RequestException as exc:
        logger.warning("Gemini health-story request failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Health-story analysis is temporarily unavailable",
        ) from exc

    if not response.ok:
        logger.warning("Gemini health-story request failed with status=%s", response.status_code)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Health-story analysis is temporarily unavailable",
        )

    try:
        return response.json()
    except ValueError as exc:
        logger.warning("Gemini health-story response was not JSON")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Health-story analysis returned an invalid response",
        ) from exc