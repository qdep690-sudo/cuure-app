"""Service area management for provider location-based matching."""

import json
import re
from typing import Optional

from app.core.logging_config import get_logger

logger = get_logger("service_areas")

SERVICE_AREAS = [
    {"id": "mysuru-city-center", "label": "Mysuru City Center", "lat": 12.2958, "lng": 76.6394},
    {"id": "hebbal-industrial-area", "label": "Hebbal Industrial Area", "lat": 12.3250, "lng": 76.6700},
    {"id": "hebbal", "label": "Hebbal", "lat": 12.3200, "lng": 76.6600},
    {"id": "siddhartha-layout", "label": "Siddhartha Layout", "lat": 12.3150, "lng": 76.6550},
    {"id": "jp-nagar", "label": "JP Nagar", "lat": 12.3100, "lng": 76.6500},
    {"id": "vidyaranyapuram", "label": "Vidyaranyapuram", "lat": 12.3050, "lng": 76.6450},
    {"id": "vijayanagar", "label": "Vijayanagar", "lat": 12.3016, "lng": 76.6421},
    {"id": "mandi-mohalla", "label": "Mandi Mohalla", "lat": 12.2954, "lng": 76.6340},
    {"id": "dattagalli", "label": "Dattagalli", "lat": 12.2900, "lng": 76.6300},
    {"id": "hootagalli", "label": "Hootagalli", "lat": 12.2700, "lng": 76.6350},
    {"id": "kuvempu-nagar", "label": "Kuvempu Nagar", "lat": 12.2850, "lng": 76.6250},
    {"id": "jayalakshmipuram", "label": "Jayalakshmipuram", "lat": 12.2800, "lng": 76.6200},
    {"id": "saraswathipuram", "label": "Saraswathipuram", "lat": 12.2750, "lng": 76.6150},
    {"id": "bannur-road", "label": "Bannur Road", "lat": 12.2650, "lng": 76.6000},
    {"id": "bogadi", "label": "Bogadi", "lat": 12.2600, "lng": 76.6100},
]

SERVICE_AREA_BY_ID = {area["id"]: area for area in SERVICE_AREAS}


def list_service_areas() -> list[dict]:
    """Return all supported service areas (id, label, lat, lng)."""
    return [{"id": a["id"], "label": a["label"], "lat": a["lat"], "lng": a["lng"]} for a in SERVICE_AREAS]


def normalize_text(raw: str) -> str:
    """Normalize location text: lowercase, trim, collapse whitespace, fix mysore→mysuru."""
    normalized = (raw or "").strip().lower()
    normalized = re.sub(r"\s+", " ", normalized)
    normalized = re.sub(r"[,\.!?;:]", "", normalized)
    normalized = re.sub(r"\bmysore\b", "mysuru", normalized)
    return normalized


def match_service_area(raw: str) -> Optional[str]:
    """
    Match raw location text to a service area id.
    Returns area id or None.
    """
    if not raw or not raw.strip():
        return None

    normalized = normalize_text(raw)
    logger.info("[LOCATION] Normalized text: %s", normalized)

    for area in SERVICE_AREAS:
        label_normalized = normalize_text(area["label"])

        if normalized == label_normalized:
            logger.info("[SERVICEABILITY] Exact match: %s → %s", normalized, area["id"])
            return area["id"]

        pattern = r"\b" + re.escape(label_normalized.split()[0]) + r"\b.*" + (
            r"\b" + re.escape(label_normalized.split()[1]) + r"\b" if len(label_normalized.split()) > 1 else ""
        )
        if re.search(pattern, normalized):
            logger.info("[SERVICEABILITY] Pattern match: %s → %s", normalized, area["id"])
            return area["id"]

        if label_normalized in normalized or normalized in label_normalized:
            logger.info("[SERVICEABILITY] Substring match: %s → %s", normalized, area["id"])
            return area["id"]

    logger.info("[SERVICEABILITY] No service area match for: %s", normalized)
    return None


def nearest_service_area(lat: float, lng: float, max_km: float = 25.0) -> Optional[str]:
    """
    Find the nearest service area centroid within max_km.
    Falls back when no address text is available (GPS-only input).
    """
    from app.services.geo import haversine_km

    best_area = None
    best_dist = max_km

    for area in SERVICE_AREAS:
        dist = haversine_km(lat, lng, area["lat"], area["lng"])
        if dist < best_dist:
            best_dist = dist
            best_area = area["id"]

    if best_area:
        logger.info("[SERVICEABILITY] Nearest area within %.1f km: %s (%.1f km)", max_km, best_area, best_dist)
    else:
        logger.info("[SERVICEABILITY] No area within %.1f km of (%.4f, %.4f)", max_km, lat, lng)

    return best_area


def serialize_service_areas(area_ids: Optional[list[str]]) -> str:
    """Serialize list of area ids to JSON string for storage."""
    if not area_ids:
        return "[]"
    valid_ids = [aid for aid in area_ids if aid in SERVICE_AREA_BY_ID]
    return json.dumps(valid_ids)


def deserialize_service_areas(raw: Optional[str]) -> list[str]:
    """Deserialize JSON string back to list of area ids."""
    if not raw or not raw.strip():
        return []
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, ValueError):
        return []


def validate_service_areas(area_ids: Optional[list[str]]) -> tuple[bool, str]:
    """
    Validate that area_ids is non-empty and all ids are recognized.
    Returns (is_valid, error_message).
    """
    if not area_ids or not len(area_ids):
        return False, "Please select at least one service area."

    for aid in area_ids:
        if aid not in SERVICE_AREA_BY_ID:
            return False, f"Unknown service area: {aid}"

    return True, ""
