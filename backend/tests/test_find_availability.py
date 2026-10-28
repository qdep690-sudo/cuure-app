"""Tests for POST /api/bookings/find-availability and the booking-conflict hardening."""

from __future__ import annotations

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
from app.core.security import create_access_token  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models import AppointmentRequest as _appointment_request_model  # noqa: E402,F401
from app.models import doctor as _doctor_model  # noqa: E402,F401
from app.models import doctor_slot as _doctor_slot_model  # noqa: E402,F401
from app.models.AppointmentRequest import AppointmentRequest  # noqa: E402
from app.models.patient import Patient  # noqa: E402
from tests.db_helpers import approve_doctor_row, set_doctor_location  # noqa: E402

pytestmark = pytest.mark.e2e

MYSURU_CITY_CENTER = (12.2958, 76.6394)
OUTSIDE_ZONE = (13.0827, 77.5877)  # Bengaluru — well outside the Mysuru polygon


@pytest.fixture(autouse=True)
def no_emails(monkeypatch):
    monkeypatch.setattr(bookings_controller, "send_booking_confirmation_emails", lambda **kwargs: None)


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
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


def future_date(days: int = 10) -> str:
    return str(date.today() + timedelta(days=days))


def register_eligible_doctor(
    client: TestClient,
    email: str,
    lat: float = MYSURU_CITY_CENTER[0],
    lng: float = MYSURU_CITY_CENTER[1],
    service_areas=("mysuru-city-center",),
) -> dict:
    response = client.post(
        "/api/doctors/register",
        json={
            "name": f"Dr {email.split('@')[0]}",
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
    set_doctor_location(client.app.state.session_factory, body["id"], lat, lng, list(service_areas))
    return body


def patient_headers() -> dict:
    return {"Authorization": f"Bearer {create_access_token(subject_id='1', role='patient')}"}


def book_slot(client: TestClient, doctor_id: str, visit_date: str, slot: str) -> int:
    res = client.post(
        "/api/bookings",
        json={
            "doctor_id": doctor_id,
            "patient_name": "Asha",
            "patient_phone": "8904613730",
            "patient_email": "asha@example.com",
            "date": visit_date,
            "slot": slot,
            "mode": "Video",
        },
        headers=patient_headers(),
    )
    assert res.status_code == 201, res.text
    return res.json()["id"]


def test_not_serviceable_outside_zone_short_circuits(client: TestClient):
    res = client.post(
        "/api/bookings/find-availability",
        json={
            "date": future_date(),
            "requested_time": "10:00 AM",
            "latitude": OUTSIDE_ZONE[0],
            "longitude": OUTSIDE_ZONE[1],
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["serviceable"] is False
    assert body["available_doctors"] == []
    assert body["alternatives"] == []


def test_serviceable_but_no_doctors_in_area(client: TestClient):
    res = client.post(
        "/api/bookings/find-availability",
        json={
            "date": future_date(),
            "requested_time": "10:00 AM",
            "latitude": MYSURU_CITY_CENTER[0],
            "longitude": MYSURU_CITY_CENTER[1],
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["serviceable"] is True
    assert body["available_doctors"] == []
    assert body["message"]


def test_preferred_doctor_available_at_requested_time(client: TestClient):
    doctor = register_eligible_doctor(client, "doc-a@example.com")
    visit_date = future_date()

    res = client.post(
        "/api/bookings/find-availability",
        json={
            "date": visit_date,
            "requested_time": "10:00 AM",
            "latitude": MYSURU_CITY_CENTER[0],
            "longitude": MYSURU_CITY_CENTER[1],
            "doctor_id": doctor["id"],
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["preferred_doctor_status"] == "available"
    assert len(body["available_doctors"]) == 1
    assert body["available_doctors"][0]["doctor_id"] == doctor["id"]
    assert body["next_available_for_preferred_doctor"] == []


def test_preferred_doctor_unavailable_returns_others_and_next_slots(client: TestClient):
    doctor_a = register_eligible_doctor(client, "doc-a@example.com")
    doctor_b = register_eligible_doctor(client, "doc-b@example.com")
    visit_date = future_date()

    book_slot(client, doctor_a["id"], visit_date, "10:00 AM")

    res = client.post(
        "/api/bookings/find-availability",
        json={
            "date": visit_date,
            "requested_time": "10:00 AM",
            "latitude": MYSURU_CITY_CENTER[0],
            "longitude": MYSURU_CITY_CENTER[1],
            "doctor_id": doctor_a["id"],
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["preferred_doctor_status"] == "unavailable"
    assert body["message"]

    other_ids = [d["doctor_id"] for d in body["available_doctors"]]
    assert doctor_b["id"] in other_ids
    assert doctor_a["id"] not in other_ids

    next_for_a = body["next_available_for_preferred_doctor"]
    assert next_for_a, "expected at least one later slot for the preferred doctor"
    assert all(item["doctor_id"] == doctor_a["id"] for item in next_for_a)
    assert next_for_a[0]["time"] == "11:00 AM"
    assert next_for_a[0]["date"] == visit_date


def test_no_doctor_specified_returns_all_available_sorted_by_distance(client: TestClient):
    doctor_far = register_eligible_doctor(client, "doc-far@example.com", lat=12.3200, lng=76.6600)
    doctor_near = register_eligible_doctor(client, "doc-near@example.com", lat=12.2958, lng=76.6394)
    visit_date = future_date()

    res = client.post(
        "/api/bookings/find-availability",
        json={
            "date": visit_date,
            "requested_time": "09:00 AM",
            "latitude": MYSURU_CITY_CENTER[0],
            "longitude": MYSURU_CITY_CENTER[1],
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    ids = [d["doctor_id"] for d in body["available_doctors"]]
    assert set(ids) == {doctor_far["id"], doctor_near["id"]}
    assert ids[0] == doctor_near["id"]  # closer doctor first
    distances = [d["distance_km"] for d in body["available_doctors"]]
    assert distances == sorted(distances)


def test_nobody_available_returns_cross_doctor_alternatives(client: TestClient):
    doctor_a = register_eligible_doctor(client, "doc-a@example.com")
    doctor_b = register_eligible_doctor(client, "doc-b@example.com")
    visit_date = future_date()

    book_slot(client, doctor_a["id"], visit_date, "10:00 AM")
    book_slot(client, doctor_b["id"], visit_date, "10:00 AM")

    res = client.post(
        "/api/bookings/find-availability",
        json={
            "date": visit_date,
            "requested_time": "10:00 AM",
            "latitude": MYSURU_CITY_CENTER[0],
            "longitude": MYSURU_CITY_CENTER[1],
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["available_doctors"] == []

    alternatives = body["alternatives"]
    assert alternatives, "expected next-available alternatives across doctors"
    # Same-day 11:00 AM slots (for both doctors) must sort ahead of any next-day slot.
    same_day = [a for a in alternatives if a["date"] == visit_date]
    assert same_day, "expected at least one same-day alternative"
    assert all(item["time"] == "11:00 AM" for item in same_day)
    assert {item["doctor_id"] for item in same_day} == {doctor_a["id"], doctor_b["id"]}
    assert alternatives[: len(same_day)] == same_day, "same-day slots must sort before later dates"


def test_alternatives_capped_at_five(client: TestClient):
    doctors = [register_eligible_doctor(client, f"doc-{i}@example.com") for i in range(6)]
    visit_date = future_date()
    for d in doctors:
        book_slot(client, d["id"], visit_date, "10:00 AM")

    res = client.post(
        "/api/bookings/find-availability",
        json={
            "date": visit_date,
            "requested_time": "10:00 AM",
            "latitude": MYSURU_CITY_CENTER[0],
            "longitude": MYSURU_CITY_CENTER[1],
        },
    )
    assert res.status_code == 200, res.text
    assert len(res.json()["alternatives"]) == 5


def test_concurrent_booking_conflict_returns_409_not_500(client: TestClient, monkeypatch):
    """Simulates two requests racing past the pre-insert availability/free-slot checks.

    Bypasses both `_slot_within_doctor_availability` and `_slot_is_free` (the normal
    pre-checks, both of which would otherwise catch this via the already-inserted
    conflicting row) so the commit itself must hit the DB's `uq_doctor_date_slot`
    constraint — exercising the IntegrityError -> 409 handling, not an ordinary
    pre-check rejection.
    """
    doctor = register_eligible_doctor(client, "doc-race@example.com")
    visit_date = future_date()

    db = client.app.state.session_factory()
    try:
        db.add(
            AppointmentRequest(
                doctor_id=doctor["id"],
                patient_name="Existing",
                patient_phone="9999999999",
                patient_email="existing@example.com",
                date=date.fromisoformat(visit_date),
                slot="10:00 AM",
                mode="Video",
                status="confirmed",
            )
        )
        db.commit()
    finally:
        db.close()

    monkeypatch.setattr(bookings_controller, "_slot_is_free", lambda *args, **kwargs: True)
    monkeypatch.setattr(bookings_controller, "_slot_within_doctor_availability", lambda *args, **kwargs: True)

    res = client.post(
        "/api/bookings",
        json={
            "doctor_id": doctor["id"],
            "patient_name": "Asha",
            "patient_phone": "8904613730",
            "patient_email": "asha@example.com",
            "date": visit_date,
            "slot": "10:00 AM",
            "mode": "Video",
        },
        headers=patient_headers(),
    )
    assert res.status_code == 409, res.text
    assert "already booked" in res.json()["detail"].lower()
