"""Check a coordinate against the configured service zones.

    python check_serviceability.py 12.2302061 76.6526593      # Mysore Airport -> serviceable
    python check_serviceability.py 12.1927222 76.6645229      # Kadakola       -> not serviceable
    python check_serviceability.py --validate                  # lint the zone file only

Uses the same code path as POST /api/providers/check-serviceability.
"""

import sys

from app.services import service_zones


def main(argv: list[str]) -> int:
    try:
        zones = service_zones.get_service_zones()
    except service_zones.ServiceZoneConfigError as exc:
        print(f"INVALID ZONE CONFIG: {exc}")
        return 2
    if argv == ["--validate"]:
        for zone in zones:
            print(f"ok  zone={zone.id!r} polygons={len(zone.polygons)} enabled={zone.enabled}")
        return 0
    if len(argv) != 2:
        print(__doc__)
        return 2
    try:
        result = service_zones.evaluate_serviceability(argv[0], argv[1])
    except service_zones.CoordinateError as exc:
        print(f"INVALID COORDINATES: {exc}")
        return 2
    print("SERVICEABLE" if result.serviceable else "NOT SERVICEABLE", f"zone={result.zone_id}")
    return 0 if result.serviceable else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
