"""Provider localities: the neighbourhoods a doctor/nurse opts in to serve.

This is provider matching data, NOT the serviceability boundary — see `service_zones.py`.
"""

import json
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


def resolve_matched_area(lat: float, lng: float) -> tuple[Optional[str], Optional[str]]:
    """Map already-serviceable coordinates to the nearest provider locality.

    PROVIDER MATCHING ONLY. This never decides whether a location is serviceable — that is
    `service_zones.check_serviceability`, which callers must run first. Address text is not
    consulted; only coordinates are.
    """
    area_id = nearest_service_area(lat, lng)
    if area_id and area_id in SERVICE_AREA_BY_ID:
        return area_id, SERVICE_AREA_BY_ID[area_id]["label"]
    return None, None


def nearest_service_area(lat: float, lng: float) -> Optional[str]:
    """Id of the provider locality whose centre is closest to (lat, lng).

    No distance cut-off: callers have already established the point is inside a service zone,
    so an arbitrary radius here would only reintroduce a second, conflicting boundary.
    """
    from app.services.geo import haversine_km

    best_area: Optional[str] = None
    best_dist = float("inf")
    for area in SERVICE_AREAS:
        dist = haversine_km(lat, lng, area["lat"], area["lng"])
        if dist < best_dist:
            best_dist = dist
            best_area = area["id"]
    return best_area


def serialize_service_areas(area_ids: Optional[list[str]]) -> str:
    """Serialize list of area ids to JSON string for storage."""
    if not area_ids:
        return "[]"
    valid_ids = [aid for aid in area_ids if aid in SERVICE_AREA_BY_ID]
    return json.dumps(valid_ids)


def deserialize_service_areas(raw: Optional[str | list[str]]) -> list[str]:
    """Deserialize stored JSON or multipart values back to area ids."""
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return []
    if isinstance(raw, list):
        values = raw
        if len(values) == 1 and values[0].lstrip().startswith("["):
            raw = values[0]
        else:
            return [value.strip() for value in values if value.strip()]
    try:
        parsed = json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return []
    if not isinstance(parsed, list) or not all(isinstance(value, str) for value in parsed):
        return []
    return [value.strip() for value in parsed if value.strip()]


def parse_service_area_input(raw: Optional[str | list[str]]) -> list[str]:
    """Parse multipart values while rejecting malformed input instead of hiding it."""
    if raw is None:
        return []
    if isinstance(raw, list):
        if not raw:
            return []
        if len(raw) == 1 and raw[0].lstrip().startswith("["):
            return _parse_json_service_areas(raw[0])
        values = []
        for item in raw:
            values.extend(parse_service_area_input(item))
        return values
    value = raw.strip()
    if not value:
        return []
    if value.startswith("["):
        return _parse_json_service_areas(value)
    return [item.strip() for item in value.split(",") if item.strip()]


def _parse_json_service_areas(value: str) -> list[str]:
    try:
        parsed = json.loads(value)
    except json.JSONDecodeError as exc:
        raise ValueError("Service areas must be a JSON array or comma-separated IDs.") from exc
    if not isinstance(parsed, list) or not all(isinstance(item, str) for item in parsed):
        raise ValueError("Service areas must be a JSON array of IDs.")
    return [item.strip() for item in parsed if item.strip()]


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
