"""Regenerate backend/app/data/service_zones.geojson (the "mysuru" zone).

DEV-ONLY tool; the running app never imports it and needs no extra dependency.
    pip install shapely
    python scripts/generate_mysuru_zone.py

How the polygon is built (all inputs are listed below, none are guesses):
  1. CITY_LIMITS   Mysuru Municipal Corporation boundary, OSM relation 19125269 (ODbL). The Mysuru Ring Road
                   follows essentially the same line, so this is "inside the ring road".
  2. SOUTH_BAND    Strip down to the airport's southern edge (OSM Mandakalli Airport bbox S = 12.2242062).
  3. NORTH_PATCH   Keeps the Manipal / Columbia Asia campus well inside.
  4. Union of 1-3, grown outward by SUBURB_MARGIN_M so the built-up suburbs hugging the ring road
     (Bogadi, Hinkal, Hootagalli, Lalitadripura, Chamundi Hill foothills ...) are served.
  5. Clipped so it never extends south of the airport edge (SOUTH_LIMIT_LAT) or north of the ring road (NORTH_LIMIT_LAT).
  6. Simplified to SIMPLIFY_M so the file stays readable.
Changing SUBURB_MARGIN_M / the limits and re-running is the way to widen or tighten the boundary.
"""

import json
import math
from pathlib import Path

from shapely.geometry import Polygon, box, mapping
from shapely.ops import unary_union

OUT = Path(__file__).resolve().parent.parent / "app" / "data" / "service_zones.geojson"

SUBURB_MARGIN_M = 2000
SIMPLIFY_M = 40
SOUTH_LIMIT_LAT = 12.2242  # airport's southern edge
NORTH_LIMIT_LAT = 12.3560  # just above the ring road's northern-most point (12.3546)

# (lat, lng) — OSM relation 19125269, simplified by Nominatim (polygon_threshold=0.002)
CITY_LIMITS = [
    (12.288493, 76.59927), (12.275491, 76.600613), (12.273631, 76.619188), (12.271453, 76.617186),
    (12.255648, 76.621365), (12.264406, 76.626936), (12.26619, 76.634666), (12.253217, 76.633798),
    (12.254293, 76.641055), (12.261954, 76.656935), (12.278635, 76.658954), (12.283466, 76.664542),
    (12.286966, 76.686768), (12.290851, 76.694001), (12.299819, 76.693639), (12.297593, 76.700553),
    (12.29972, 76.701302), (12.293577, 76.70565), (12.323035, 76.699642), (12.333004, 76.694728),
    (12.347994, 76.669834), (12.35083, 76.659231), (12.349845, 76.639373), (12.35503, 76.62548),
    (12.351975, 76.602247), (12.33495, 76.598681), (12.334002, 76.607065), (12.328074, 76.607534),
    (12.324304, 76.612766), (12.323358, 76.609156), (12.311619, 76.607738), (12.310723, 76.601088),
    (12.289491, 76.605472),
]
SOUTH_BAND = (12.2242, 76.6192, 12.2790, 76.6623)  # south, west, north, east
NORTH_PATCH = (12.3470, 76.6560, 12.3525, 76.6680)

# Local metric projection (equirectangular) around Mysuru; fine at city scale.
LAT0 = 12.30
M_PER_DEG_LAT = 110_574.0
M_PER_DEG_LNG = 111_320.0 * math.cos(math.radians(LAT0))


def to_xy(points):
    return [(lng * M_PER_DEG_LNG, lat * M_PER_DEG_LAT) for lat, lng in points]


def from_xy(coords):
    return [(round(y / M_PER_DEG_LAT, 6), round(x / M_PER_DEG_LNG, 6)) for x, y in coords]


def rect_xy(s, w, n, e):
    return Polygon(to_xy([(s, w), (s, e), (n, e), (n, w)]))


def main() -> None:
    base = unary_union(
        [Polygon(to_xy(CITY_LIMITS)).buffer(0), rect_xy(*SOUTH_BAND), rect_xy(*NORTH_PATCH)]
    )
    grown = base.buffer(SUBURB_MARGIN_M, join_style=1, resolution=8)
    clip = box(-1e9, SOUTH_LIMIT_LAT * M_PER_DEG_LAT, 1e9, NORTH_LIMIT_LAT * M_PER_DEG_LAT)
    zone = grown.intersection(clip).simplify(SIMPLIFY_M, preserve_topology=True)
    assert zone.geom_type == "Polygon" and zone.is_valid and not zone.interiors, zone.geom_type

    ring = from_xy(list(zone.exterior.coords))
    geojson_ring = [[lng, lat] for lat, lng in ring]  # RFC 7946: [lng, lat]
    document = {
        "type": "FeatureCollection",
        "name": "cuure_service_zones",
        "metadata": {
            "version": 2,
            "status": "DRAFT - boundary requires business sign-off before production (see docs/serviceability.md)",
            "coordinate_order": "[longitude, latitude] (RFC 7946)",
            "boundary_inclusive": True,
            "generated_by": "backend/scripts/generate_mysuru_zone.py",
            "method": (
                f"Mysuru Municipal Corporation boundary (OSM relation 19125269, ODbL) + airport south band + "
                f"Manipal patch, grown {SUBURB_MARGIN_M} m for adjoining suburbs, clipped to lat "
                f"{SOUTH_LIMIT_LAT}..{NORTH_LIMIT_LAT}, simplified {SIMPLIFY_M} m"
            ),
            "sources": {
                "airport": "Nominatim/OSM Mysore Mandakalli Airport 12.2302061,76.6526593; bbox S 12.2242062 N 12.2364230 W 76.6409666 E 76.6622586",
                "manipal": "Nominatim/OSM Manipal Hospital 12.3498094,76.6601978; Columbia Asia Hospital 12.3500467,76.6606548",
                "ring_road": "Overpass: Ring Road trunk ways span lat 12.2519-12.3546, lng 76.5955-76.7061",
                "must_stay_outside": "Kadakola 12.1927222,76.6645229",
            },
        },
        "features": [
            {
                "type": "Feature",
                "properties": {"id": "mysuru", "label": "Mysuru", "enabled": True},
                "geometry": {"type": "Polygon", "coordinates": [geojson_ring]},
            }
        ],
    }
    OUT.write_text(json.dumps(document, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT} ({len(ring) - 1} vertices)")


if __name__ == "__main__":
    main()
