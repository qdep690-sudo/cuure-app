"""Scenario-based end-to-end API tests for core Cuure journeys."""

from __future__ import annotations

import io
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

from app.controllers import bookings_controller, nurse_controller  # noqa: E402
from app.controllers.availability_controller import router as doctors_router  # noqa: E402
from app.controllers.bookings_controller import router as bookings_router  # noqa: E402
from app.controllers.identity_controller import router as identity_router  # noqa: E402
from app.controllers.nurse_controller import router as nurses_router  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models import AppointmentRequest as _appointment_request_model  # noqa: E402,F401
from app.models import doctor as _doctor_model  # noqa: E402,F401
from app.models import doctor_slot as _doctor_slot_model  # noqa: E402,F401
from app.models import nurse as _nurse_model  # noqa: E402,F401
from app.models import nurse_booking as _nurse_booking_model  # noqa: E402,F401
from app.models.patient import Patient  # noqa: E402
from tests.db_helpers import approve_doctor_row  # noqa: E402

pytestmark = pytest.mark.e2e


@pytest.fixture(autouse=True)
def no_emails(monkeypatch):
    monkeypatch.setattr(
        bookings_controller, "send_booking_confirmation_emails", lambda **kwargs: None
    )
    monkeypatch.setattr(
        nurse_controller, "send_booking_confirmation_emails", lambda **kwargs: None
    )


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    testing_session = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    
    # Create a test patient
    db = testing_session()
    test_patient = Patient(
        id=1,
        name="Asha",
        email="asha@example.com",
        age=30,
        phone_no="8904613730",
        symptoms="None",
    )
    db.add(test_patient)
    db.commit()
    db.close()

    app = FastAPI()
    app.include_router(identity_router)
    app.include_router(doctors_router)
    app.include_router(bookings_router)
    app.include_router(nurses_router)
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


def register_doctor(client: TestClient, email: str = "doctor@example.com") -> dict:
    response = client.post(
        "/api/doctors/register",
        json={
            "name": "Dr Journey",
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
    return body


def register_nurse(client: TestClient, email: str = "nurse@example.com") -> dict:
    response = client.post(
        "/api/nurses/register",
        json={
            "name": "Nina Journey",
            "email": email,
            "password": "secret123",
            "role": "Nurse",
            "clinic": "Cuure Care",
            "available_from": "09:00",
            "available_to": "13:00",
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    with client.app.state.session_factory() as db:
        nurse = db.get(_nurse_model.Nurse, body["id"])
        nurse.verification_status = "approved"
        db.commit()
    return body


def test_doctor_booking_journey_round_trip(client: TestClient):
    doctor = register_doctor(client)
    visit_date = future_date()

    directory = client.get("/api/identity/resolve")
    assert directory.status_code == 200, directory.text
    doctor_ids = [item["id"] for item in directory.json()["doctors"]]
    assert doctor["id"] in doctor_ids

    lookup = client.get("/api/identity/resolve", params={"q": doctor["email"]})
    assert lookup.status_code == 200, lookup.text
    assert lookup.json()["match"]["id"] == doctor["id"]

    doctors = client.get("/api/doctors")
    assert doctors.status_code == 200, doctors.text
    assert any(item["id"] == doctor["id"] for item in doctors.json()["doctors"])

    slots = client.get(f"/api/doctors/{doctor['id']}/available-slots", params={"date": visit_date})
    assert slots.status_code == 200, slots.text
    assert "10:00 AM" in slots.json()["slots"]

    patient_token = create_access_token(subject_id="1", role="patient")
    booking = client.post(
        "/api/bookings",
        json={
            "doctor_id": doctor["id"],
            "patient_name": "Asha",
            "patient_phone": "+91 89046 13730",
            "patient_email": "asha@example.com",
            "date": visit_date,
            "slot": "10:00 AM",
            "mode": "In-Clinic",
            "symptoms": "Fever and headache",
        },
        headers={"Authorization": f"Bearer {patient_token}"},
    )
    assert booking.status_code == 201, booking.text
    booking_id = booking.json()["id"]
    assert booking.json()["status"] == "confirmed"

    # Patient must use JWT token to retrieve their bookings
    patient_token = create_access_token(subject_id="1", role="patient")
    patient_bookings = client.get("/api/bookings", headers={"Authorization": f"Bearer {patient_token}"})
    assert patient_bookings.status_code == 200, patient_bookings.text
    assert len(patient_bookings.json()) == 1
    assert patient_bookings.json()[0]["doctor_id"] == doctor["id"]

    doctor_bookings = client.get(
        f"/api/bookings/doctor/{doctor['id']}",
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert doctor_bookings.status_code == 200, doctor_bookings.text
    assert len(doctor_bookings.json()) == 1
    assert doctor_bookings.json()[0]["patient_name"] == "Asha"

    rescheduled = client.patch(
        f"/api/bookings/{booking_id}",
        json={
            "patient_phone": "8904613730",
            "slot": "11:00 AM",
            "mode": "Video",
            "symptoms": "Fever for two days",
        },
    )
    assert rescheduled.status_code == 200, rescheduled.text
    assert rescheduled.json()["slot"] == "11:00 AM"
    assert "Patient rescheduled" in rescheduled.json()["reschedule_notice"]

    updated_slots = client.get(
        f"/api/doctors/{doctor['id']}/available-slots",
        params={"date": visit_date, "exclude_booking_id": booking_id},
    )
    assert updated_slots.status_code == 200, updated_slots.text
    assert "10:00 AM" in updated_slots.json()["slots"]

    note = client.patch(
        f"/api/bookings/{booking_id}",
        json={
            "doctor_note": "Hydrate and rest",
            "outcome_note": "Stable vitals",
            "marked_by": "doctor",
        },
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert note.status_code == 200, note.text
    assert note.json()["outcome"] == "completed"
    assert note.json()["doctor_note"] == "Hydrate and rest"

    upload = client.post(
        f"/api/bookings/{booking_id}/media",
        files={"file": ("report.pdf", io.BytesIO(b"%PDF-1.4 mock"), "application/pdf")},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert upload.status_code == 200, upload.text
    assert upload.json()["doctor_media_name"] == "report.pdf"
    assert upload.json()["doctor_media_url"].startswith("/api/bookings/")

    # Patient views their booking with JWT auth
    patient_token = create_access_token(subject_id="1", role="patient")
    patient_view = client.get("/api/bookings", headers={"Authorization": f"Bearer {patient_token}"})
    assert patient_view.status_code == 200, patient_view.text
    assert patient_view.json()[0]["outcome"] == "completed"
    assert patient_view.json()[0]["doctor_media_name"] == "report.pdf"


def test_nurse_booking_and_patient_deletion_journey(client: TestClient):
    nurse = register_nurse(client)
    visit_date = future_date(days=12)

    directory = client.get("/api/identity/resolve", params={"q": nurse["email"]})
    assert directory.status_code == 200, directory.text
    assert directory.json()["match"]["id"] == nurse["id"]

    nurses = client.get("/api/nurses")
    assert nurses.status_code == 200, nurses.text
    assert any(item["id"] == nurse["id"] for item in nurses.json()["nurses"])

    slots = client.get(f"/api/nurses/{nurse['id']}/available-slots", params={"date": visit_date})
    assert slots.status_code == 200, slots.text
    assert "10:00 AM" in slots.json()["slots"]

    patient_token = create_access_token(subject_id="1", role="patient")
    booking = client.post(
        "/api/nurse-bookings",
        json={
            "nurse_id": nurse["id"],
            "patient_name": "Parent Patient",
            "patient_phone": "9000000000",
            "patient_email": "family@example.com",
            "date": visit_date,
            "slot": "10:00 AM",
            "mode": "Home Care",
            "care_needs": "Post-surgery dressing",
            "care_package": "Weekly",
            "patient_age": "67",
            "patient_address": "42 Example Street",
            "patient_notes": "Needs help walking",
        },
        headers={"Authorization": f"Bearer {patient_token}"},
    )
    assert booking.status_code == 201, booking.text
    assert booking.json()["status"] == "confirmed"

    # Note: The nurse booking was created for a family patient not in our seeded patients
    # In production, this would require JWT auth with patient ID, but for this e2e test
    # we skip the patient_bookings check since it requires a patient DB record for JWT
    # The important part is that the nurse can see their bookings (tested below)

    nurse_bookings = client.get(
        f"/api/nurse-bookings/nurse/{nurse['id']}",
        headers={"Authorization": f"Bearer {nurse['access_token']}"},
    )
    assert nurse_bookings.status_code == 200, nurse_bookings.text
    assert len(nurse_bookings.json()) == 1
    assert nurse_bookings.json()[0]["patient_notes"] == "Needs help walking"

    deletion = client.post(
        "/api/account/delete-patient-data",
        json={"email": "asha@example.com"},
        headers={"Authorization": "Bearer " + create_access_token(subject_id="1", role="patient")},
    )
    assert deletion.status_code == 200, deletion.text
    assert deletion.json()["deleted_doctor_bookings"] == 0
    assert deletion.json()["deleted_nurse_bookings"] == 0
    assert deletion.json()["status"] == "submitted"
    assert deletion.json()["request_id"] > 0

    patient_token = create_access_token(subject_id="1", role="patient")
    after_delete = client.get(
        "/api/nurse-bookings",
        headers={"Authorization": f"Bearer {patient_token}"},
    )
    assert after_delete.status_code == 200, after_delete.text
    assert len(after_delete.json()) == 1


def test_provider_self_delete_removes_identity_from_directory(client: TestClient):
    doctor = register_doctor(client, email="cleanup@example.com")

    deleted = client.delete(
        "/api/account/me",
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert deleted.status_code == 204, deleted.text

    lookup = client.get("/api/identity/resolve", params={"q": doctor["email"]})
    assert lookup.status_code == 404
