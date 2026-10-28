"""Geographic serviceability: "does Cuure operate at this latitude/longitude?".

This module is the single source of truth for that question. It is deliberately
separate from provider matching and appointment availability (see
`service_areas.py`, `availability_matching.py`, `schedule_service.py`): a point can be
serviceable with zero providers free right now, and that never changes the answer here.

How it decides
--------------
* Zones live in a GeoJSON file (`app/data/service_zones.geojson`, or the file named by
  the `SERVICE_ZONES_FILE` setting). Each Feature is one zone; its geometry is a
  Polygon or MultiPolygon, so a zone can follow the real operating footprint.
* A point is serviceable if it lies inside (or exactly on the edge of) any ring of any
  enabled zone. Locality names, PIN codes, address text and radii play no part.
* Holes (inner rings) are honoured: a point in a hole is outside.
* Coordinates that are missing, non-numeric, non-finite or out of range are rejected
  (`CoordinateError`) rather than guessed at.
* If the zone file is missing or malformed, the check fails CLOSED
  (`ServiceZoneConfigError`): nothing is reported serviceable.

Adding a city, or moving a boundary, is a data change to the GeoJSON file followed by
`reload_service_zones()` (or a restart) — no code or frontend change.
"""

from __future__ import annotations

import json
import math
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any, List, Optional, Sequence, Tuple

from app.core.config import settings
from app.core.logging_config import get_logger

logger = get_logger("service_zones")

LatLng = Tuple[float, float]
Ring = List[LatLng]

DEFAULT_ZONES_FILE = Path(__file__).resolve().parent.parent / "data" / "service_zones.geojson"

# Tolerance (degrees, ~0.1 mm) for "exactly on the boundary". Boundary points count as inside,
# so a vertex or an edge point gives the same answer however the polygon is wound.
BOUNDARY_EPSILON = 1e-9


class CoordinateError(ValueError):
    """The supplied latitude/longitude is missing, non-numeric, non-finite or out of range."""


class ServiceZoneConfigError(RuntimeError):
    """The service-zone configuration is missing or invalid, so serviceability can't be verified."""


@dataclass(frozen=True)
class ServicePolygon:
    """One polygon: an outer ring plus optional holes. Vertices are (lat, lng)."""

    outer: Ring
    holes: Tuple[Ring, ...] = ()


@dataclass(frozen=True)
class ServiceZone:
    id: str
    label: str
    polygons: Tuple[ServicePolygon, ...]
    enabled: bool = True


@dataclass(frozen=True)
class ServiceabilityResult:
    serviceable: bool
    zone_id: Optional[str] = None
    zone_label: Optional[str] = None


# ---------------------------------------------------------------------------
# Coordinate validation
# ---------------------------------------------------------------------------

def parse_coordinate(value: Any, name: str, limit: float) -> float:
    """Return `value` as a finite float within [-limit, limit], else raise CoordinateError.

    Accepts real numbers only (and numeric strings, for query-string callers). Booleans are
    rejected explicitly because `True` is an `int` in Python.
    """
    if value is None or (isinstance(value, str) and not value.strip()):
        raise CoordinateError(f"{name} is required.")
    if isinstance(value, bool):
        raise CoordinateError(f"{name} must be a number.")
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise CoordinateError(f"{name} must be a number.") from None
    if not math.isfinite(number):
        raise CoordinateError(f"{name} must be a finite number.")
    if abs(number) > limit:
        raise CoordinateError(f"{name} must be between -{limit:g} and {limit:g}.")
    return number


def validate_coordinates(lat: Any, lng: Any) -> LatLng:
    return parse_coordinate(lat, "Latitude", 90.0), parse_coordinate(lng, "Longitude", 180.0)


# ---------------------------------------------------------------------------
# Geometry
# ---------------------------------------------------------------------------

def _on_segment(lat: float, lng: float, a: LatLng, b: LatLng) -> bool:
    (lat_a, lng_a), (lat_b, lng_b) = a, b
    cross = (lat - lat_a) * (lng_b - lng_a) - (lng - lng_a) * (lat_b - lat_a)
    seg_len = math.hypot(lat_b - lat_a, lng_b - lng_a)
    if seg_len == 0:
        return math.hypot(lat - lat_a, lng - lng_a) <= BOUNDARY_EPSILON
    if abs(cross) / seg_len > BOUNDARY_EPSILON:
        return False
    return (
        min(lat_a, lat_b) - BOUNDARY_EPSILON <= lat <= max(lat_a, lat_b) + BOUNDARY_EPSILON
        and min(lng_a, lng_b) - BOUNDARY_EPSILON <= lng <= max(lng_a, lng_b) + BOUNDARY_EPSILON
    )


def point_on_ring_boundary(lat: float, lng: float, ring: Sequence[LatLng]) -> bool:
    n = len(ring)
    return any(_on_segment(lat, lng, ring[i], ring[(i + 1) % n]) for i in range(n))


def point_in_ring(lat: float, lng: float, ring: Sequence[LatLng]) -> bool:
    """Ray casting; points on the ring's edge or vertices count as inside."""
    if point_on_ring_boundary(lat, lng, ring):
        return True
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        lat_i, lng_i = ring[i]
        lat_j, lng_j = ring[j]
        if (lng_i > lng) != (lng_j > lng):
            lat_cross = (lat_j - lat_i) * (lng - lng_i) / (lng_j - lng_i) + lat_i
            if lat < lat_cross:
                inside = not inside
        j = i
    return inside


def point_in_polygon(lat: float, lng: float, polygon: Any) -> bool:
    """Inside the outer ring (edges included) and not strictly inside a hole.

    Accepts a `ServicePolygon` or, for convenience, a bare list of (lat, lng) vertices.
    """
    if isinstance(polygon, ServicePolygon):
        outer, holes = polygon.outer, polygon.holes
    else:
        outer, holes = polygon, ()
    if not point_in_ring(lat, lng, outer):
        return False
    for hole in holes:
        # A point on a hole's edge is on the polygon's boundary, which is inclusive.
        if point_in_ring(lat, lng, hole) and not point_on_ring_boundary(lat, lng, hole):
            return False
    return True


# ---------------------------------------------------------------------------
# Loading + validation of the zone configuration
# ---------------------------------------------------------------------------

def _ring_area(ring: Sequence[LatLng]) -> float:
    total = 0.0
    for i in range(len(ring)):
        lat_a, lng_a = ring[i]
        lat_b, lng_b = ring[(i + 1) % len(ring)]
        total += lng_a * lat_b - lng_b * lat_a
    return total / 2


def _to_ring(raw: Any, where: str) -> Ring:
    if not isinstance(raw, list) or len(raw) < 4:
        raise ServiceZoneConfigError(f"{where}: a ring needs at least 4 positions (closed).")
    ring: Ring = []
    for position in raw:
        if not isinstance(position, (list, tuple)) or len(position) < 2:
            raise ServiceZoneConfigError(f"{where}: each position must be [longitude, latitude].")
        try:
            lat, lng = validate_coordinates(position[1], position[0])
        except CoordinateError as exc:
            raise ServiceZoneConfigError(f"{where}: {exc}") from exc
        ring.append((lat, lng))
    if ring[0] == ring[-1]:
        ring = ring[:-1]  # GeoJSON closes a ring by repeating its first vertex; store it open.
    if len(set(ring)) < 3:
        raise ServiceZoneConfigError(f"{where}: a ring needs at least 3 distinct vertices.")
    if abs(_ring_area(ring)) < 1e-12:
        raise ServiceZoneConfigError(f"{where}: ring has zero area.")
    return ring


def _to_polygons(geometry: Any, where: str) -> Tuple[ServicePolygon, ...]:
    if not isinstance(geometry, dict):
        raise ServiceZoneConfigError(f"{where}: missing geometry.")
    kind, coords = geometry.get("type"), geometry.get("coordinates")
    if kind == "Polygon":
        raw_polygons = [coords]
    elif kind == "MultiPolygon":
        raw_polygons = coords
    else:
        raise ServiceZoneConfigError(f"{where}: geometry must be Polygon or MultiPolygon, got {kind!r}.")
    if not isinstance(raw_polygons, list) or not raw_polygons:
        raise ServiceZoneConfigError(f"{where}: geometry has no polygons.")
    polygons = []
    for p_index, raw_rings in enumerate(raw_polygons):
        if not isinstance(raw_rings, list) or not raw_rings:
            raise ServiceZoneConfigError(f"{where}[{p_index}]: polygon has no rings.")
        rings = [_to_ring(r, f"{where}[{p_index}].ring{r_index}") for r_index, r in enumerate(raw_rings)]
        polygons.append(ServicePolygon(outer=rings[0], holes=tuple(rings[1:])))
    return tuple(polygons)


def parse_zones(document: Any) -> List[ServiceZone]:
    """Build zones from a parsed GeoJSON FeatureCollection, validating everything."""
    if not isinstance(document, dict) or document.get("type") != "FeatureCollection":
        raise ServiceZoneConfigError("Service zones must be a GeoJSON FeatureCollection.")
    features = document.get("features")
    if not isinstance(features, list) or not features:
        raise ServiceZoneConfigError("Service zones file has no features.")

    zones: List[ServiceZone] = []
    seen_ids = set()
    for index, feature in enumerate(features):
        props = (feature or {}).get("properties") or {}
        zone_id = str(props.get("id") or "").strip()
        if not zone_id:
            raise ServiceZoneConfigError(f"features[{index}]: properties.id is required.")
        if zone_id in seen_ids:
            raise ServiceZoneConfigError(f"features[{index}]: duplicate zone id {zone_id!r}.")
        seen_ids.add(zone_id)
        zones.append(
            ServiceZone(
                id=zone_id,
                label=str(props.get("label") or zone_id),
                polygons=_to_polygons((feature or {}).get("geometry"), f"zone {zone_id!r}"),
                enabled=bool(props.get("enabled", True)),
            )
        )
    return zones


def load_zones_from_file(path: Path) -> List[ServiceZone]:
    try:
        with open(path, "r", encoding="utf-8") as handle:
            document = json.load(handle)
    except FileNotFoundError as exc:
        raise ServiceZoneConfigError(f"Service zones file not found: {path}") from exc
    except (OSError, json.JSONDecodeError) as exc:
        raise ServiceZoneConfigError(f"Service zones file unreadable: {path} ({exc})") from exc
    return parse_zones(document)


_zones_lock = threading.Lock()
_zones_cache: Optional[List[ServiceZone]] = None


def _zones_path() -> Path:
    configured = (getattr(settings, "SERVICE_ZONES_FILE", "") or "").strip()
    return Path(configured) if configured else DEFAULT_ZONES_FILE


def get_service_zones() -> List[ServiceZone]:
    """Zones from the configured file, loaded once and cached. Raises ServiceZoneConfigError."""
    global _zones_cache
    if _zones_cache is not None:
        return _zones_cache
    with _zones_lock:
        if _zones_cache is None:
            path = _zones_path()
            zones = load_zones_from_file(path)
            _zones_cache = zones
            logger.info("[SERVICEABILITY] loaded %s zone(s) from %s", len(zones), path.name)
    return _zones_cache


def reload_service_zones() -> List[ServiceZone]:
    """Drop the cache and re-read the zone file (e.g. after an admin edits the boundary)."""
    global _zones_cache
    with _zones_lock:
        _zones_cache = None
    return get_service_zones()


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def find_serviceable_zone(
    lat: float, lng: float, zones: Optional[Sequence[ServiceZone]] = None
) -> Optional[ServiceZone]:
    """First enabled zone containing (lat, lng), or None."""
    for zone in zones if zones is not None else get_service_zones():
        if not zone.enabled:
            continue
        if any(point_in_polygon(lat, lng, polygon) for polygon in zone.polygons):
            return zone
    return None


def evaluate_serviceability(lat: Any, lng: Any) -> ServiceabilityResult:
    """Validate the coordinates, then decide serviceability.

    Raises CoordinateError for unusable coordinates and ServiceZoneConfigError when the zone
    configuration can't be trusted. Neither is ever reported as "serviceable".
    """
    lat_f, lng_f = validate_coordinates(lat, lng)
    zone = find_serviceable_zone(lat_f, lng_f)
    result = ServiceabilityResult(
        serviceable=zone is not None,
        zone_id=zone.id if zone else None,
        zone_label=zone.label if zone else None,
    )
    logger.info(
        "[SERVICEABILITY] lat=%.6f lng=%.6f zone=%s result=%s",
        lat_f,
        lng_f,
        result.zone_id or "-",
        "serviceable" if result.serviceable else "not_serviceable",
    )
    return result


def check_serviceability(lat: Any, lng: Any) -> Tuple[bool, Optional[str], Optional[str]]:
    """Tuple form of `evaluate_serviceability`: (serviceable, zone_id, zone_label)."""
    result = evaluate_serviceability(lat, lng)
    return result.serviceable, result.zone_id, result.zone_label
