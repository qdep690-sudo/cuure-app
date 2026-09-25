"""Geographic service-zone (geofence) configuration and lookup.

This is the single source of truth for "does Cuure operate at this
lat/lng" — i.e. LOCATION SERVICEABILITY. It is deliberately separate from
provider matching/availability (see `service_areas.py`, `/providers/nearby`,
`/providers/by-area`): a coordinate can be inside a service zone with zero
providers currently available there, and it is still serviceable.

Each zone is defined as a polygon (list of lat/lng vertices) rather than a
circle, so the boundary can follow the city's actual operating footprint
instead of an arbitrary radius. `MYSURU_ZONE_POLYGON` below is a first-pass
approximation built to comfortably contain every known Mysuru locality Cuure
already serves (see the coordinates in `service_areas.py`) plus a safety
margin for GPS drift. Replace its vertices with the exact operating boundary
(e.g. exported as GeoJSON from Google My Maps) whenever one is available —
nothing else needs to change to pick it up.

Adding a new city later is just another entry in SERVICE_ZONES.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional, Tuple

from app.core.logging_config import get_logger

logger = get_logger("service_zones")

LatLng = Tuple[float, float]


@dataclass(frozen=True)
class ServiceZone:
    id: str
    label: str
    # Polygon vertices as (lat, lng), in order (clockwise or counter-clockwise, doesn't matter).
    polygon: List[LatLng]


# Approximate Mysuru operating boundary. Contains every locality currently listed in
# service_areas.SERVICE_AREAS with margin for GPS/network-location error (~2-4 km).
# TODO(ops): swap in the exact city-limit / MUDA boundary polygon when available.
MYSURU_ZONE_POLYGON: List[LatLng] = [
    (12.3550, 76.6300),  # N  — beyond Metagalli / KRS Road
    (12.3450, 76.6700),  # NE — beyond Hebbal Industrial Area
    (12.3150, 76.7050),  # E  — beyond outer Ring Road
    (12.2850, 76.7000),  # SE — Chamundi Hill base
    (12.2500, 76.6650),  # S  — beyond Bannur Road
    (12.2350, 76.6100),  # SW
    (12.2600, 76.5700),  # W  — beyond Bogadi
    (12.3050, 76.5600),  # NW
]

SERVICE_ZONES: List[ServiceZone] = [
    ServiceZone(id="mysuru", label="Mysuru", polygon=MYSURU_ZONE_POLYGON),
    # Future zones (Bengaluru, Mandya, ...) get added here — no other code changes needed.
]


def point_in_polygon(lat: float, lng: float, polygon: List[LatLng]) -> bool:
    """Ray-casting point-in-polygon test. `polygon` is a list of (lat, lng)."""
    inside = False
    n = len(polygon)
    j = n - 1
    for i in range(n):
        lat_i, lng_i = polygon[i]
        lat_j, lng_j = polygon[j]
        if (lng_i > lng) != (lng_j > lng):
            lat_intersect = (lat_j - lat_i) * (lng - lng_i) / (lng_j - lng_i) + lat_i
            if lat < lat_intersect:
                inside = not inside
        j = i
    return inside


def find_serviceable_zone(lat: float, lng: float) -> Optional[ServiceZone]:
    """Return the first service zone whose polygon contains (lat, lng), or None."""
    for zone in SERVICE_ZONES:
        if point_in_polygon(lat, lng, zone.polygon):
            return zone
    return None


def check_serviceability(lat: float, lng: float) -> Tuple[bool, Optional[str], Optional[str]]:
    """Decide serviceability for a coordinate. Returns (serviceable, zone_id, zone_label).

    This is the ONLY thing that determines location serviceability. Provider
    availability is a separate, later concern and must never feed back into this result.
    """
    logger.info("[SERVICEABILITY] checking zones=%s", [z.id for z in SERVICE_ZONES])
    zone = find_serviceable_zone(lat, lng)
    inside = zone is not None
    logger.info(
        "[SERVICEABILITY] lat=%.6f lng=%.6f inside_zone=%s zone=%s result=%s",
        lat,
        lng,
        inside,
        zone.id if zone else "-",
        "serviceable" if inside else "not_serviceable",
    )
    return inside, (zone.id if zone else None), (zone.label if zone else None)
