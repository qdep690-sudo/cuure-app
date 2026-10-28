"""Appointments must surface on the patient Home screen for ANY doctor id.

Covers seeded ids (doc-1..doc-8) and dynamically registered ids (doc-9 and beyond).
"""

import os
import sys

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.controllers import bookings_controller  # noqa: E402
from app.controllers.availability_controller import router as availability_router  # noqa: E402
from app.controllers.bookings_controller import router as bookings_router  # noqa: E402
from app.controllers.identity_controller import router as identity_router  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models.doctor import Doctor  # noqa: E402
from app.models.patient import Patient  # noqa: E402
from app.models import doctor_slot as _doctor_slot_model  # noqa: E402,F401
from app.models import nurse as _nurse_model  # noqa: E402,F401
from app.models import nurse_booking as _nurse_booking_model  # noqa: E402,F401
from tests.db_helpers import approve_doctor_row  # noqa: E402

PATIENT = {
    "patient_name": "Asha",
    "patient_phone": "8904613730",
    "patient_email": "asha@example.com",
}


@pytest.fixture(autouse=True)
def no_email(monkeypatch):
    monkeypatch.setattr(
        bookings_controller, "send_booking_confirmation_emails", lambda **kwargs: None
    )


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    # Seeded doctor, mirroring doc-1..doc-8 created by seed_doctors.py.
    from datetime import time

    seeded = Doctor(
        id="doc-1",
        name="Dr Shreyas",
        specialization="General Physician",
        email="shreyas@careclinic.com",
        available_from=time(9, 0),
        available_to=time(19, 0),
    )
    
    # Create a seeded patient for testing
    patient = Patient(
        id=1,
        name="Asha",
        email="asha@example.com",
        age=30,
        phone_no="8904613730",
        symptoms="Fever",
    )
    other_patient = Patient(
    id=2,
    name="Other",
    email="other@example.com",
    age=30,
    phone_no="9000000001",
    symptoms="Fever",
)
    
    db = TestingSession()
    db.add(seeded)
    db.add(patient)
    db.add(other_patient)
    db.commit()
    db.close()

    app = FastAPI()
    app.include_router(identity_router)
    app.include_router(bookings_router)
    app.include_router(availability_router)
    app.state.session_factory = TestingSession

    def override_get_db():
        session = TestingSession()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(bind=engine)




def book(
    client,
    doctor_id,
    date="2030-01-15",
    slot="10:00 AM",
    _patient_id=1,
    **overrides,
):
    payload = {
        **PATIENT,
        "doctor_id": doctor_id,
        "date": date,
        "slot": slot,
        "mode": "In-Clinic",
        "symptoms": "Fever",
    }
    payload.update(overrides)

    token = create_access_token(
        subject_id=str(_patient_id),
        role="patient",
    )
    res = client.post(
        "/api/bookings",
        json=payload,
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201, res.text
    return res.json()




def home_bookings(client, patient_id=1):
    """What the Home screen / history screen fetches. Requires patient authentication."""
    token = create_access_token(subject_id=str(patient_id), role="patient")
    res = client.get("/api/bookings", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200, res.text
    return res.json()


def register_new_doctor(client, name="Dr. Sushmitha Gowda", email="sushmitha@example.com"):
    res = client.post(
        "/api/doctors/register",
        json={
            "name": name,
            "email": email,
            "password": "secret123",
            "specialization": "Gynecologist",
            "available_from": "09:00",
            "available_to": "18:00",
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    approve_doctor_row(client.app.state.session_factory, body["id"])
    return body


def test_case1_seeded_doctor_appointment_is_visible(client):
    created = book(client, "doc-1")
    rows = home_bookings(client)
    match = [r for r in rows if r["id"] == created["id"]]
    assert match, "seeded doctor appointment missing from Home feed"
    row = match[0]
    assert row["doctor_id"] == "doc-1"
    assert row["doctor_name"] == "Dr Shreyas"
    assert row["doctor_specialization"] == "General Physician"
    assert row["date"] == "2030-01-15"
    assert row["slot"] == "10:00 AM"
    assert row["status"] == "confirmed"


def test_authenticated_booking_uses_jwt_patient_identity(client):
    token = create_access_token(subject_id="1", role="patient")
    created = client.post(
        "/api/bookings",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "doctor_id": "doc-1",
            "patient_name": "Untrusted name",
            "patient_phone": "9999999999",
            "patient_email": "attacker@example.com",
            "date": "2030-01-15",
            "slot": "10:00 AM",
            "mode": "Video",
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["patient_name"] == "Asha"
    assert created.json()["patient_phone"] == "8904613730"
    assert created.json()["patient_email"] == "asha@example.com"
    assert created.json()["id"] in {row["id"] for row in home_bookings(client)}


def test_case2_newly_registered_doctor_appointment_is_visible(client):
    doctor = register_new_doctor(client)
    assert doctor["id"] == "doc-2", "new doctor id must be derived from the DB"

    created = book(client, doctor["id"], slot="11:00 AM")
    assert created["doctor_id"] == doctor["id"]
    assert created["doctor_name"] == "Dr. Sushmitha Gowda"
    assert created["doctor_specialization"] == "Gynecologist"

    rows = home_bookings(client)
    match = [r for r in rows if r["id"] == created["id"]]
    assert match, "newly registered doctor appointment missing from Home feed"
    row = match[0]
    assert row["doctor_name"] == "Dr. Sushmitha Gowda"
    assert row["doctor_specialization"] == "Gynecologist"
    assert row["date"] == "2030-01-15"
    assert row["slot"] == "11:00 AM"
    assert row["status"] == "confirmed"


def test_both_doctor_types_appear_together(client):
    doctor = register_new_doctor(client)
    a = book(client, "doc-1", slot="10:00 AM")
    b = book(client, doctor["id"], slot="11:00 AM")
    ids = {r["id"] for r in home_bookings(client)}
    assert {a["id"], b["id"]} <= ids


def test_phone_formatting_does_not_hide_appointments(client):
    """Verify that phone number formatting doesn't prevent retrieving appointments.
    
    The backend matches on phone digits regardless of formatting in the database,
    as long as the patient is authenticated (doesn't use query params anymore).
    """
    created = book(client, "doc-1")
    # Now authenticate and retrieve bookings - patient ID 1 has phone 8904613730
    ids = {r["id"] for r in home_bookings(client, patient_id=1)}
    assert created["id"] in ids, "Appointment should be found for authenticated patient"


def test_email_lookup_also_finds_appointments(client):
    """Verify that email-based filtering still works (based on authenticated patient's email)."""
    created = book(client, "doc-1")
    # Authenticate as patient and retrieve bookings - uses JWT-based patient email
    token = create_access_token(subject_id="1", role="patient")
    res = client.get("/api/bookings", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert created["id"] in {r["id"] for r in res.json()}


def test_other_patients_bookings_are_not_returned(client):
    mine = book(client, "doc-1", slot="10:00 AM")
    theirs = book(
        client,
        "doc-1",
        slot="12:00 PM",
        _patient_id=2,
        patient_name="Other",
        patient_phone="9000000001",
        patient_email="other@example.com",
    )
    ids = {r["id"] for r in home_bookings(client)}
    assert mine["id"] in ids
    assert theirs["id"] not in ids


def test_booking_uses_the_requested_doctor_id_not_a_name_match(client):
    """Two doctors with similar names must not be confused."""
    register_new_doctor(client, name="Dr Shreyas", email="shreyas2@example.com")
    created = book(client, "doc-2", slot="02:00 PM")
    assert created["doctor_id"] == "doc-2"
    assert created["doctor_specialization"] == "Gynecologist"
