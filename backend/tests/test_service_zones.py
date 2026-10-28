"""Geographic serviceability: polygon zones, the /check-serviceability contract and its callers.

Coordinates below are real. Landmark values were looked up in OpenStreetMap via Nominatim
(https://nominatim.openstreetmap.org) on 2026-10-17 and are noted next to each constant. "Derived" points are
computed from the zone file's own vertices (e.g. a vertex, or a vertex nudged 0.001 deg ~ 110 m outward), so
they test the boundary the file actually defines rather than a number someone typed in.

These tests prove the code implements the polygon as configured. They do NOT prove the polygon is the
boundary the business wants — that needs sign-off (see docs/serviceability.md).
"""

from __future__ import annotations

import json
import os
import sys
from datetime import date, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.controllers import bookings_controller  # noqa: E402
from app.controllers.availability_controller import router as doctors_router  # noqa: E402
from app.controllers.bookings_controller import router as bookings_router  # noqa: E402
from app.controllers.identity_controller import router as identity_router  # noqa: E402
from app.controllers.providers_controller import router as providers_router  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models import AppointmentRequest as _appointment_request_model  # noqa: E402,F401
from app.models import doctor as _doctor_model  # noqa: E402,F401
from app.models import doctor_slot as _doctor_slot_model  # noqa: E402,F401
from app.models.patient import Patient  # noqa: E402
from app.services import service_zones  # noqa: E402
from app.services.service_zones import (  # noqa: E402
    CoordinateError,
    ServicePolygon,
    ServiceZone,
    ServiceZoneConfigError,
    point_in_polygon,
)
from tests.db_helpers import approve_doctor_row, set_doctor_location  # noqa: E402

# --- Verified landmark coordinates (OSM/Nominatim, 2026-10-17) -------------------------------------------
MYSORE_PALACE = (12.3052197, 76.6553846)
MYSURU_CITY_CENTER = (12.2958, 76.6394)  # app's existing city-centre reference, inside the city limits
AIRPORT = (12.2302061, 76.6526593)  # "Mysore Mandakalli Airport"; OSM bbox S edge lat 12.2242062
AIRPORT_BBOX_SOUTH_LAT = 12.2242062
MANIPAL_HOSPITAL = (12.3498094, 76.6601978)  # "Manipal Hospital", Bangalore Road, Rajendra Nagar
COLUMBIA_ASIA = (12.3500467, 76.6606548)  # "Columbia Asia Hospital", same site (renamed Manipal)
KADAKOLA = (12.1927222, 76.6645229)  # must be OUTSIDE the approved region
MANDAKALLI = (12.23465, 76.65141)  # village at the airport, south of the city
KUVEMPUNAGAR = (12.29339, 76.63086)
BENGALURU = (13.0827, 77.5877)
# Suburbs just outside the municipal/ring-road line (Nominatim place points, 2026-10-17):
BOGADI = (12.30065, 76.59839)
HINKAL = (12.32996, 76.60074)
HOOTAGALLI = (12.33565, 76.59450)  # a shop in Hootagalli industrial area
LALITADRIPURA_ROAD = (12.29192, 76.69513)
LALITADRIPURA_VILLAGE = (12.2759, 76.6995)
CHAMUNDI_HILL = (12.27240, 76.67039)
RAMMANAHALLI = (12.3462, 76.7107)  # village east of the ring road, beyond the suburb margin
HEBBAL_LAKE = (12.35799, 76.61051)  # just north of the northern limit
OLD_RADIUS_CENTER = (12.2958, 76.6394)  # centre of the removed 25 km radius check


def _outer_ring_of(polygon_index: int) -> list:
    return list(service_zones.get_service_zones()[0].polygons[polygon_index].outer)


def serviceable(lat, lng) -> bool:
    return service_zones.check_serviceability(lat, lng)[0]


# ---------------------------------------------------------------------------
# The shipped Mysuru zone
# ---------------------------------------------------------------------------

class TestShippedMysuruZone:
    def test_zone_file_loads_with_expected_shape(self):
        zones = service_zones.reload_service_zones()
        assert [z.id for z in zones] == ["mysuru"]
        assert len(zones[0].polygons) == 1

    @pytest.mark.parametrize(
        "name,point",
        [
            ("mysore palace", MYSORE_PALACE),
            ("city centre", MYSURU_CITY_CENTER),
            ("kuvempunagar", KUVEMPUNAGAR),
        ],
    )
    def test_inside_approved_region(self, name, point):
        assert serviceable(*point), name

    @pytest.mark.parametrize(
        "name,point",
        [
            ("bogadi", BOGADI),
            ("hinkal", HINKAL),
            ("hootagalli", HOOTAGALLI),
            ("lalitadripura road", LALITADRIPURA_ROAD),
            ("lalitadripura village", LALITADRIPURA_VILLAGE),
            ("chamundi hill", CHAMUNDI_HILL),
        ],
    )
    def test_suburbs_hugging_the_ring_road_are_inside(self, name, point):
        assert serviceable(*point), name

    @pytest.mark.parametrize("name,point", [("rammanahalli", RAMMANAHALLI), ("hebbal lake", HEBBAL_LAKE)])
    def test_places_beyond_the_suburb_margin_are_outside(self, name, point):
        assert not serviceable(*point), name

    def test_southern_limit_includes_the_airport(self):
        assert serviceable(*AIRPORT)
        assert serviceable(*MANDAKALLI)

    def test_just_south_of_the_airport_is_outside(self):
        # ~110 m south of the airport's southern edge, mid-way along it.
        assert not serviceable(AIRPORT_BBOX_SOUTH_LAT - 0.001, AIRPORT[1])

    def test_northern_limit_includes_manipal_hospital(self):
        assert serviceable(*MANIPAL_HOSPITAL)
        assert serviceable(*COLUMBIA_ASIA)

    def test_just_north_of_the_northern_limit_is_outside(self):
        # The zone is clipped at lat 12.3560 (just above the ring road's northernmost point, 12.3546).
        assert serviceable(12.3555, MANIPAL_HOSPITAL[1] - 0.04)
        assert not serviceable(12.3575, MANIPAL_HOSPITAL[1] - 0.04)

    def test_kadakola_is_outside(self):
        assert not serviceable(*KADAKOLA)

    def test_kadakola_was_inside_the_old_radius_check(self):
        """Regression: the removed 25 km circle accepted Kadakola; the polygon must not."""
        from app.services.geo import haversine_km

        assert haversine_km(*KADAKOLA, *OLD_RADIUS_CENTER) < 25.0  # old rule would have said yes
        assert not serviceable(*KADAKOLA)

    def test_far_away_city_is_outside(self):
        assert not serviceable(*BENGALURU)

    def test_eastern_boundary_vertex_and_just_beyond(self):
        ring = _outer_ring_of(0)
        east = max(ring, key=lambda p: p[1])
        assert serviceable(*east), "boundary vertex is inclusive"
        assert not serviceable(east[0], east[1] + 0.001), "~110 m east of the easternmost vertex"

    def test_western_boundary_vertex_and_just_beyond(self):
        ring = _outer_ring_of(0)
        west = min(ring, key=lambda p: p[1])
        assert serviceable(*west), "boundary vertex is inclusive"
        assert not serviceable(west[0], west[1] - 0.001), "~110 m west of the westernmost vertex"

    def test_city_limit_ring_is_a_simple_polygon(self):
        """No self-intersections, so ray casting means what it says everywhere."""
        ring = _outer_ring_of(0)
        n = len(ring)

        def ccw(a, b, c):
            return (c[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (c[1] - a[1])

        def properly_cross(a, b, c, d):
            return (ccw(a, c, d) > 0) != (ccw(b, c, d) > 0) and (ccw(a, b, c) > 0) != (ccw(a, b, d) > 0)

        for i in range(n):
            for j in range(i + 2, n):
                if i == 0 and j == n - 1:
                    continue  # adjacent via the closing edge
                assert not properly_cross(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n]), (i, j)


# ---------------------------------------------------------------------------
# Point-in-polygon edge behaviour (synthetic polygons, exact arithmetic)
# ---------------------------------------------------------------------------

SQUARE = [(12.0, 76.0), (12.0, 77.0), (13.0, 77.0), (13.0, 76.0)]  # (lat, lng)


class TestPointInPolygon:
    def test_interior_and_exterior(self):
        assert point_in_polygon(12.5, 76.5, SQUARE)
        assert not point_in_polygon(11.99, 76.5, SQUARE)
        assert not point_in_polygon(12.5, 77.01, SQUARE)

    @pytest.mark.parametrize("vertex", SQUARE)
    def test_vertices_are_inside(self, vertex):
        assert point_in_polygon(*vertex, SQUARE)

    @pytest.mark.parametrize("edge_point", [(12.0, 76.5), (13.0, 76.25), (12.5, 76.0), (12.5, 77.0)])
    def test_edge_points_are_inside(self, edge_point):
        assert point_in_polygon(*edge_point, SQUARE)

    def test_winding_order_does_not_matter(self):
        reversed_square = list(reversed(SQUARE))
        for p in [(12.5, 76.5), (12.0, 76.5), (12.0, 76.0), (11.9, 76.5)]:
            assert point_in_polygon(*p, SQUARE) == point_in_polygon(*p, reversed_square)

    def test_concave_polygon(self):
        # An "L": the notch (12.8, 76.8) is outside even though inside the bounding box.
        l_shape = [(12.0, 76.0), (12.0, 77.0), (12.5, 77.0), (12.5, 76.5), (13.0, 76.5), (13.0, 76.0)]
        assert point_in_polygon(12.2, 76.8, l_shape)
        assert point_in_polygon(12.8, 76.2, l_shape)
        assert not point_in_polygon(12.8, 76.8, l_shape)

    def test_holes_exclude_but_hole_edge_is_boundary(self):
        hole = [(12.4, 76.4), (12.4, 76.6), (12.6, 76.6), (12.6, 76.4)]
        donut = ServicePolygon(outer=SQUARE, holes=(hole,))
        assert point_in_polygon(12.1, 76.1, donut)
        assert not point_in_polygon(12.5, 76.5, donut)
        assert point_in_polygon(12.4, 76.5, donut), "hole edge belongs to the polygon boundary"


# ---------------------------------------------------------------------------
# Coordinate validation
# ---------------------------------------------------------------------------

class TestCoordinateValidation:
    @pytest.mark.parametrize(
        "lat,lng",
        [
            (None, 76.6),
            (12.3, None),
            ("", 76.6),
            ("abc", 76.6),
            (float("nan"), 76.6),
            (12.3, float("inf")),
            (float("-inf"), 76.6),
            (90.0001, 76.6),
            (-90.0001, 76.6),
            (12.3, 180.0001),
            (12.3, -180.0001),
            (True, 76.6),
            ([12.3], 76.6),
        ],
    )
    def test_rejects_unusable_coordinates(self, lat, lng):
        with pytest.raises(CoordinateError):
            service_zones.check_serviceability(lat, lng)

    def test_numeric_strings_are_parsed_for_query_callers(self):
        assert service_zones.validate_coordinates("12.3052197", "76.6553846") == MYSORE_PALACE

    def test_extreme_valid_coordinates_are_just_not_serviceable(self):
        assert not serviceable(90, 180)
        assert not serviceable(-90, -180)
        assert not serviceable(0, 0)


# ---------------------------------------------------------------------------
# Configuration loading: strict, fail-closed, swappable without code changes
# ---------------------------------------------------------------------------

def _feature(zone_id="z", rings=None, props=None, geom_type="Polygon"):
    rings = rings or [[[76.0, 12.0], [77.0, 12.0], [77.0, 13.0], [76.0, 13.0], [76.0, 12.0]]]
    coords = rings if geom_type == "Polygon" else [rings]
    return {
        "type": "Feature",
        "properties": {"id": zone_id, "label": zone_id.upper(), **(props or {})},
        "geometry": {"type": geom_type, "coordinates": coords},
    }


def _collection(*features):
    return {"type": "FeatureCollection", "features": list(features)}


class TestConfigLoading:
    def test_multiple_zones_and_zone_ids(self):
        zones = service_zones.parse_zones(
            _collection(
                _feature("north"),
                _feature("south", rings=[[[78.0, 10.0], [79.0, 10.0], [79.0, 11.0], [78.0, 11.0], [78.0, 10.0]]]),
            )
        )
        assert service_zones.find_serviceable_zone(12.5, 76.5, zones).id == "north"
        assert service_zones.find_serviceable_zone(10.5, 78.5, zones).id == "south"
        assert service_zones.find_serviceable_zone(11.5, 77.5, zones) is None

    def test_disabled_zone_is_ignored(self):
        zones = service_zones.parse_zones(_collection(_feature("off", props={"enabled": False})))
        assert service_zones.find_serviceable_zone(12.5, 76.5, zones) is None

    def test_multipolygon_any_part_counts(self):
        two_parts = {
            "type": "Feature",
            "properties": {"id": "m", "label": "M"},
            "geometry": {
                "type": "MultiPolygon",
                "coordinates": [
                    [[[76.0, 12.0], [77.0, 12.0], [77.0, 13.0], [76.0, 13.0], [76.0, 12.0]]],
                    [[[80.0, 12.0], [81.0, 12.0], [81.0, 13.0], [80.0, 13.0], [80.0, 12.0]]],
                ],
            },
        }
        zones = service_zones.parse_zones(_collection(two_parts))
        assert service_zones.find_serviceable_zone(12.5, 76.5, zones)
        assert service_zones.find_serviceable_zone(12.5, 80.5, zones)
        assert service_zones.find_serviceable_zone(12.5, 78.5, zones) is None

    @pytest.mark.parametrize(
        "document",
        [
            None,
            [],
            {"type": "Feature"},
            _collection(),
            _collection({"type": "Feature", "properties": {}, "geometry": None}),
            _collection(_feature("")),
            _collection(_feature("dup"), _feature("dup")),
            _collection(_feature("pt", geom_type="Polygon", rings=[[[76.0, 12.0], [77.0, 12.0], [76.0, 12.0]]])),
            _collection(_feature("flat", rings=[[[76.0, 12.0], [77.0, 12.0], [78.0, 12.0], [76.0, 12.0]]])),
            _collection(_feature("range", rings=[[[76.0, 95.0], [77.0, 12.0], [77.0, 13.0], [76.0, 95.0]]])),
            _collection({"type": "Feature", "properties": {"id": "p"}, "geometry": {"type": "Point", "coordinates": [76, 12]}}),
        ],
    )
    def test_invalid_documents_are_rejected(self, document):
        with pytest.raises(ServiceZoneConfigError):
            service_zones.parse_zones(document)

    def test_missing_file_fails_closed(self, tmp_path, monkeypatch):
        monkeypatch.setattr(settings, "SERVICE_ZONES_FILE", str(tmp_path / "nope.geojson"))
        service_zones._zones_cache = None
        with pytest.raises(ServiceZoneConfigError):
            service_zones.check_serviceability(*MANIPAL_HOSPITAL)
        monkeypatch.undo()
        service_zones.reload_service_zones()

    def test_zone_file_can_be_swapped_and_reloaded_without_code_changes(self, tmp_path, monkeypatch):
        custom = tmp_path / "zones.geojson"
        far_away = [[[70.0, 20.0], [71.0, 20.0], [71.0, 21.0], [70.0, 21.0], [70.0, 20.0]]]
        custom.write_text(json.dumps(_collection(_feature("elsewhere", rings=far_away))), encoding="utf-8")
        monkeypatch.setattr(settings, "SERVICE_ZONES_FILE", str(custom))
        try:
            service_zones.reload_service_zones()
            assert serviceable(20.5, 70.5)
            assert not serviceable(*MANIPAL_HOSPITAL)
        finally:
            monkeypatch.undo()
            service_zones.reload_service_zones()
        assert serviceable(*MANIPAL_HOSPITAL)


# ---------------------------------------------------------------------------
# HTTP contract: /api/providers/check-serviceability, by-area, find-availability, bookings
# ---------------------------------------------------------------------------

@pytest.fixture(autouse=True)
def _default_zone_file():
    service_zones.reload_service_zones()
    yield
    service_zones.reload_service_zones()


@pytest.fixture(autouse=True)
def no_emails(monkeypatch):
    monkeypatch.setattr(bookings_controller, "send_booking_confirmation_emails", lambda **kwargs: None)


@pytest.fixture()
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    testing_session = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    db = testing_session()
    db.add(Patient(id=1, name="Asha", email="asha@example.com", age=30, phone_no="8904613730", symptoms="None"))
    db.commit()
    db.close()

    app = FastAPI()
    app.include_router(identity_router)
    app.include_router(doctors_router)
    app.include_router(bookings_router)
    app.include_router(providers_router)
    app.state.session_factory = testing_session

    def override_get_db():
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(bind=engine)


URL = "/api/providers/check-serviceability"
NOT_SERVING = "We are not serving in this area yet."


def post(client, **payload):
    return client.post(URL, json=payload)


class TestCheckServiceabilityEndpoint:
    def test_serviceable_response_shape(self, client):
        res = post(client, lat=MANIPAL_HOSPITAL[0], lng=MANIPAL_HOSPITAL[1], address="Manipal Hospital")
        assert res.status_code == 200
        body = res.json()
        assert body["serviceable"] is True
        assert body["status"] == "serviceable"
        assert body["zone"] == "mysuru" and body["zone_label"] == "Mysuru"
        assert body["lat"] == MANIPAL_HOSPITAL[0] and body["lng"] == MANIPAL_HOSPITAL[1]
        assert body["formatted_address"] == "Manipal Hospital"
        assert body["message"]

    def test_not_serviceable_response_shape_and_message(self, client):
        res = post(client, lat=KADAKOLA[0], lng=KADAKOLA[1], address="Kadakola, Mysuru")
        assert res.status_code == 200
        body = res.json()
        assert body["serviceable"] is False
        assert body["status"] == "not_serviceable"
        assert body["zone"] is None
        assert body["message"] == NOT_SERVING

    def test_address_text_never_influences_the_decision(self, client):
        """A Kadakola coordinate labelled with an in-city locality stays unserviceable, and vice versa."""
        liar = post(client, lat=KADAKOLA[0], lng=KADAKOLA[1], address="Vijayanagar, Mysuru", locality="Vijayanagar",
                    city="Mysuru", pincode="570017")
        assert liar.json()["serviceable"] is False
        honest = post(client, lat=MANIPAL_HOSPITAL[0], lng=MANIPAL_HOSPITAL[1], address="Kadakola", locality="Kadakola")
        assert honest.json()["serviceable"] is True

    def test_gps_and_google_places_use_the_same_rule(self, client):
        for point in (MANIPAL_HOSPITAL, AIRPORT, KADAKOLA, BENGALURU):
            results = {
                source: post(client, lat=point[0], lng=point[1], source=source).json()["serviceable"]
                for source in ("google_places", "current_location", "manual_pin", None)
            }
            assert len(set(results.values())) == 1, (point, results)

    def test_get_and_post_agree(self, client):
        for point in (MANIPAL_HOSPITAL, AIRPORT, KADAKOLA, MYSORE_PALACE):
            got = client.get(URL, params={"lat": point[0], "lng": point[1]}).json()
            posted = post(client, lat=point[0], lng=point[1]).json()
            assert got["serviceable"] == posted["serviceable"] and got["zone"] == posted["zone"], point

    @pytest.mark.parametrize(
        "payload",
        [
            {},
            {"lat": 12.3},
            {"lng": 76.6},
            {"lat": None, "lng": None},
            {"lat": "12.3", "lng": "76.6"},  # JSON strings are not coordinates
            {"lat": "abc", "lng": 76.6},
            {"lat": True, "lng": 76.6},
            {"lat": 91, "lng": 76.6},
            {"lat": 12.3, "lng": 181},
            {"lat": [12.3], "lng": 76.6},
        ],
    )
    def test_invalid_post_bodies_are_rejected_not_accepted(self, client, payload):
        res = client.post(URL, json=payload)
        assert res.status_code == 400, res.text
        body = res.json()
        assert body["serviceable"] is False
        assert body["status"] == "invalid_coordinates"
        assert body["message"] and body["detail"] == body["message"]

    @pytest.mark.parametrize("raw", [b'{"lat": NaN, "lng": 76.6}', b'{"lat": 12.3, "lng": Infinity}', b"not json", b"[]", b""])
    def test_non_finite_and_malformed_bodies_are_rejected(self, client, raw):
        res = client.post(URL, content=raw, headers={"Content-Type": "application/json"})
        assert res.status_code == 400, res.text
        assert res.json()["serviceable"] is False
        assert res.json()["status"] == "invalid_coordinates"

    @pytest.mark.parametrize("params", [{}, {"lat": "12.3"}, {"lat": "x", "lng": "76.6"}, {"lat": "nan", "lng": "76.6"},
                                         {"lat": "12.3", "lng": "inf"}, {"lat": "120", "lng": "76.6"}])
    def test_invalid_query_params_are_rejected(self, client, params):
        res = client.get(URL, params=params)
        assert res.status_code == 400, res.text
        assert res.json()["status"] == "invalid_coordinates"

    def test_broken_zone_config_fails_closed_with_503(self, client, monkeypatch, tmp_path):
        bad = tmp_path / "bad.geojson"
        bad.write_text("{ definitely not geojson", encoding="utf-8")
        monkeypatch.setattr(settings, "SERVICE_ZONES_FILE", str(bad))
        service_zones._zones_cache = None
        res = post(client, lat=MANIPAL_HOSPITAL[0], lng=MANIPAL_HOSPITAL[1])
        assert res.status_code == 503, res.text
        body = res.json()
        assert body["serviceable"] is False and body["status"] == "unavailable"

    def test_response_never_contains_secrets(self, client, monkeypatch):
        monkeypatch.setenv("EXPO_PUBLIC_GOOGLE_MAPS_API_KEY", "AIzaSySECRETKEY")
        text = post(client, lat=MANIPAL_HOSPITAL[0], lng=MANIPAL_HOSPITAL[1]).text
        assert "AIza" not in text and "SECRET" not in text


class TestByAreaUsesTheSameDecision:
    def test_requires_coordinates(self, client):
        res = client.get("/api/providers/by-area", params={"location": "Vijayanagar"})
        assert res.status_code == 400
        assert res.json()["status"] == "invalid_coordinates"

    def test_locality_text_cannot_make_an_outside_point_serviceable(self, client):
        res = client.get(
            "/api/providers/by-area",
            params={"location": "Vijayanagar Mysuru", "lat": KADAKOLA[0], "lng": KADAKOLA[1]},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["serviceable"] is False and body["providers"] == [] and body["message"] == NOT_SERVING

    def test_serviceable_point_with_no_providers_is_still_serviceable(self, client):
        res = client.get("/api/providers/by-area", params={"lat": MANIPAL_HOSPITAL[0], "lng": MANIPAL_HOSPITAL[1]})
        body = res.json()
        assert res.status_code == 200 and body["serviceable"] is True and body["providers"] == []


def future_date(days: int = 10) -> str:
    return str(date.today() + timedelta(days=days))


def register_doctor(
    client: TestClient, email: str = "doc-zone@example.com", service_areas=("mysuru-city-center", "hebbal-industrial-area")
) -> dict:
    response = client.post(
        "/api/doctors/register",
        json={
            "name": "Dr Zone",
            "email": email,
            "password": "secret123",
            "specialization": "General Physician",
            "clinic": "Cuure Clinic",
            "available_from": "09:00",
            "available_to": "12:00",
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    approve_doctor_row(client.app.state.session_factory, body["id"])
    set_doctor_location(
        client.app.state.session_factory, body["id"], MYSURU_CITY_CENTER[0], MYSURU_CITY_CENTER[1], list(service_areas)
    )
    return body


def patient_headers() -> dict:
    return {"Authorization": f"Bearer {create_access_token(subject_id='1', role='patient')}"}


def book(client, doctor_id, slot="10:00 AM", **location):
    return client.post(
        "/api/bookings",
        json={
            "doctor_id": doctor_id,
            "patient_name": "Asha",
            "patient_phone": "8904613730",
            "patient_email": "asha@example.com",
            "date": future_date(),
            "slot": slot,
            "mode": "Video",
            **location,
        },
        headers=patient_headers(),
    )


class TestFindAvailabilityAndBookings:
    def test_find_availability_uses_the_polygon_and_keeps_availability_separate(self, client):
        register_doctor(client)
        outside = client.post(
            "/api/bookings/find-availability",
            json={"date": future_date(), "requested_time": "10:00 AM", "latitude": KADAKOLA[0], "longitude": KADAKOLA[1]},
        ).json()
        assert outside["serviceable"] is False and outside["message"] == NOT_SERVING
        assert outside["available_doctors"] == []

        inside = client.post(
            "/api/bookings/find-availability",
            json={"date": future_date(), "requested_time": "10:00 AM", "latitude": MANIPAL_HOSPITAL[0],
                  "longitude": MANIPAL_HOSPITAL[1]},
        ).json()
        assert inside["serviceable"] is True
        assert len(inside["available_doctors"]) == 1, "a serviceable point still gets provider matching"

    def test_find_availability_rejects_out_of_range_coordinates(self, client):
        res = client.post(
            "/api/bookings/find-availability",
            json={"date": future_date(), "requested_time": "10:00 AM", "latitude": 123, "longitude": 76.6},
        )
        assert res.status_code == 422

    def test_booking_inside_zone_succeeds(self, client):
        doctor = register_doctor(client)
        res = book(client, doctor["id"], location_lat=str(MANIPAL_HOSPITAL[0]), location_lng=str(MANIPAL_HOSPITAL[1]),
                   location_label="Manipal Hospital")
        assert res.status_code == 201, res.text

    def test_booking_outside_zone_is_rejected_by_the_backend(self, client):
        doctor = register_doctor(client)
        res = book(client, doctor["id"], location_lat=str(KADAKOLA[0]), location_lng=str(KADAKOLA[1]),
                   location_label="Vijayanagar, Mysuru")  # misleading label must not matter
        assert res.status_code == 400, res.text
        assert res.json()["detail"] == NOT_SERVING

    @pytest.mark.parametrize("lat,lng", [("abc", "76.6"), ("12.3", ""), ("nan", "76.6"), ("12.3", "999")])
    def test_booking_with_unusable_coordinates_is_rejected(self, client, lat, lng):
        doctor = register_doctor(client)
        res = book(client, doctor["id"], location_lat=lat, location_lng=lng)
        assert res.status_code == 400, res.text

    def test_booking_without_location_is_allowed_by_default(self, client):
        doctor = register_doctor(client)
        assert book(client, doctor["id"]).status_code == 201

    def test_booking_without_location_can_be_made_mandatory(self, client, monkeypatch):
        monkeypatch.setattr(settings, "REQUIRE_BOOKING_LOCATION", True)
        doctor = register_doctor(client)
        res = book(client, doctor["id"])
        assert res.status_code == 400, res.text
