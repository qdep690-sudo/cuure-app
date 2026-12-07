"""
Patient authorization tests for booking and nurse-booking endpoints.

Ensures that:
- Only authenticated patients can access bookings
- Patients can only see their own bookings
- Patients cannot access other patients' bookings even with their phone/email
- Unauthenticated requests are rejected
- Admin can still access all bookings
"""

import os
import sys
from datetime import time

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.controllers import bookings_controller, nurse_controller  # noqa: E402
from app.controllers.bookings_controller import router as bookings_router  # noqa: E402
from app.controllers.nurse_controller import router as nurse_router  # noqa: E402
from app.core.auth import ADMIN_ROLE  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models.doctor import Doctor  # noqa: E402
from app.models.patient import Patient  # noqa: E402
from app.models.nurse_booking import NurseBooking  # noqa: E402
from app.models.nurse import Nurse  # noqa: E402
from app.models import AppointmentRequest as _appointment_request_model  # noqa: E402,F401


@pytest.fixture(autouse=True)
def no_email(monkeypatch):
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
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    app = FastAPI()
    app.include_router(bookings_router)
    app.include_router(nurse_router)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    # Create test data
    db = TestingSession()

    # Create seeded doctor
    doctor = Doctor(
        id="doc-1",
        name="Dr Test",
        specialization="General Physician",
        email="doctor@example.com",
        available_from=time(9, 0),
        available_to=time(18, 0),
    )
    db.add(doctor)

    # Create patient A
    patient_a = Patient(
        id=1,
        name="Patient A",
        email="patient_a@example.com",
        age=30,
        phone_no="8904613730",
        symptoms="None",
    )
    db.add(patient_a)

    # Create patient B
    patient_b = Patient(
        id=2,
        name="Patient B",
        email="patient_b@example.com",
        age=35,
        phone_no="9000000001",
        symptoms="None",
    )
    db.add(patient_b)

    # Create patient C (no bookings)
    patient_c = Patient(
        id=3,
        name="Patient C",
        email="patient_c@example.com",
        age=40,
        phone_no="8888888888",
        symptoms="None",
    )
    db.add(patient_c)

    patient_without_identifiers = Patient(
        id=4,
        name="Patient Without Identifiers",
        email="",
        age=45,
        phone_no="",
        symptoms="None",
    )
    db.add(patient_without_identifiers)

    # Create a nurse for nurse booking tests
    nurse = Nurse(
        id="nurse-1",
        name="Test Nurse",
        role="Caretaker",
        email="nurse@example.com",
        available_from=time(9, 0),
        available_to=time(18, 0),
        verification_status="approved",
    )
    db.add(nurse)

    db.commit()
    db.close()

    with TestClient(app) as test_client:
        yield test_client

    Base.metadata.drop_all(bind=engine)


def _admin_token() -> str:
    return create_access_token(subject_id="admin", role=ADMIN_ROLE)


def _patient_token(patient_id: int) -> str:
    return create_access_token(subject_id=str(patient_id), role="patient")


def _create_doctor_booking(
    client: TestClient,
    patient_id: int,
    patient_name: str,
    patient_phone: str,
    patient_email: str,
    doctor_id: str = "doc-1",
    slot: str = "10:00 AM",
) -> dict:
    """Create a doctor booking for a patient."""
    
    res = client.post(
        "/api/bookings",
        json={
            "doctor_id": doctor_id,
            "patient_name": patient_name,
            "patient_phone": patient_phone,
            "patient_email": patient_email,
            "date": "2030-01-15",
            "slot": slot,
            "mode": "In-Clinic",
        },
        headers={"Authorization": f"Bearer {_patient_token(patient_id)}"},
    )

    assert res.status_code == 201, f"Failed to create booking: {res.text}"
    return res.json()


def _create_nurse_booking(client: TestClient, patient_id: int, patient_name: str, patient_phone: str, patient_email: str, nurse_id: str = "nurse-1", date: str = "2030-01-15", slot: str = "10:00 AM") -> dict:
    """Create a nurse booking for a patient."""
    
    res = client.post(
        "/api/nurse-bookings",
        json={
            "nurse_id": nurse_id,
            "patient_name": patient_name,
            "patient_phone": patient_phone,
            "patient_email": patient_email,
            "date": date,
            "slot": slot,
            "mode": "At-Home",
            "care_package": "Single visit",
        },
        headers={"Authorization": f"Bearer {_patient_token(patient_id)}"},
    )

    assert res.status_code == 201, f"Failed to create nurse booking: {res.text}"
    return res.json()


# =============================================================================
# DOCTOR BOOKING AUTHORIZATION TESTS
# =============================================================================


def test_unauthenticated_doctor_booking_list_returns_401(client: TestClient):
    """Unauthenticated request to GET /api/bookings must return 401."""
    res = client.get("/api/bookings")
    assert res.status_code == 401
    assert "Authentication required" in res.json()["detail"]


def test_authenticated_patient_gets_own_doctor_bookings(client: TestClient):
    """Authenticated Patient A can retrieve their own doctor bookings."""
    # Create bookings for Patient A
    booking_a1 = _create_doctor_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com", "doc-1")
    booking_a2 = _create_doctor_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com", "doc-1", "11:00 AM")

    # Patient A requests their bookings with their token
    token_a = _patient_token(1)
    res = client.get("/api/bookings", headers={"Authorization": f"Bearer {token_a}"})

    assert res.status_code == 200
    bookings = res.json()
    assert len(bookings) == 2
    booking_ids = {b["id"] for b in bookings}
    assert booking_a1["id"] in booking_ids
    assert booking_a2["id"] in booking_ids


def test_patient_cannot_see_other_patient_doctor_bookings(client: TestClient):
    """Authenticated Patient A cannot see Patient B's doctor bookings."""
    # Create bookings for Patient A
    booking_a = _create_doctor_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com")

    # Create bookings for Patient B
    booking_b = _create_doctor_booking(client, 2, "Patient B", "9000000001", "patient_b@example.com", slot="11:00 AM")

    # Patient A requests bookings with their token
    token_a = _patient_token(1)
    res = client.get("/api/bookings", headers={"Authorization": f"Bearer {token_a}"})

    assert res.status_code == 200
    bookings = res.json()
    booking_ids = {b["id"] for b in bookings}

    # Patient A should only see their own booking
    assert booking_a["id"] in booking_ids
    # Patient A must NOT see Patient B's booking
    assert booking_b["id"] not in booking_ids


def test_patient_cannot_request_other_patient_bookings_with_phone(client: TestClient):
    """Authenticated Patient A cannot request Patient B's bookings by sending B's phone."""
    # Create bookings for both patients
    booking_a = _create_doctor_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com")
    booking_b = _create_doctor_booking(client, 2, "Patient B", "9000000001", "patient_b@example.com", slot="11:00 AM")

    # Patient A with their token tries to request with Patient B's phone in query param
    token_a = _patient_token(1)
    res = client.get(
        "/api/bookings?phone=9000000001",  # Try to request B's phone
        headers={"Authorization": f"Bearer {token_a}"},
    )

    # Should return A's bookings based on their JWT, NOT B's bookings
    assert res.status_code == 200
    bookings = res.json()
    booking_ids = {b["id"] for b in bookings}

    # Patient A only sees their own bookings
    assert booking_a["id"] in booking_ids
    # Patient A must NOT see Patient B's booking (backend ignores the phone query param)
    assert booking_b["id"] not in booking_ids


def test_patient_cannot_request_other_patient_bookings_with_email(client: TestClient):
    """Authenticated Patient A cannot request Patient B's bookings by sending B's email."""
    # Create bookings for both patients
    booking_a = _create_doctor_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com")
    booking_b = _create_doctor_booking(client, 2, "Patient B", "9000000001", "patient_b@example.com", slot="11:00 AM")

    # Patient A with their token tries to request with Patient B's email in query param
    token_a = _patient_token(1)
    res = client.get(
        "/api/bookings?email=patient_b@example.com",  # Try to request B's email
        headers={"Authorization": f"Bearer {token_a}"},
    )

    # Should return A's bookings based on their JWT, NOT B's bookings
    assert res.status_code == 200
    bookings = res.json()
    booking_ids = {b["id"] for b in bookings}

    # Patient A only sees their own bookings
    assert booking_a["id"] in booking_ids
    # Patient A must NOT see Patient B's booking (backend ignores the email query param)
    assert booking_b["id"] not in booking_ids


def test_new_authenticated_patient_with_no_bookings_gets_empty_list(client: TestClient):
    """Authenticated Patient C (with no bookings) gets empty list []."""
    token_c = _patient_token(3)
    res = client.get("/api/bookings", headers={"Authorization": f"Bearer {token_c}"})

    assert res.status_code == 200
    bookings = res.json()
    assert bookings == []


def test_patient_without_identifiers_gets_no_doctor_bookings(client: TestClient):
    """A patient with no stored phone or email can never receive all bookings."""
    _create_doctor_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com")

    token = _patient_token(4)
    res = client.get("/api/bookings", headers={"Authorization": f"Bearer {token}"})

    assert res.status_code == 200
    assert res.json() == []


def test_admin_can_retrieve_all_doctor_bookings(client: TestClient):
    """Admin with valid token can retrieve all bookings."""
    # Create bookings for multiple patients
    booking_a = _create_doctor_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com")
    booking_b = _create_doctor_booking(client, 2, "Patient B", "9000000001", "patient_b@example.com", slot="11:00 AM")

    # Admin retrieves all bookings
    admin_token = _admin_token()
    res = client.get("/api/bookings", headers={"Authorization": f"Bearer {admin_token}"})

    assert res.status_code == 200
    bookings = res.json()
    booking_ids = {b["id"] for b in bookings}

    # Admin sees all bookings
    assert booking_a["id"] in booking_ids
    assert booking_b["id"] in booking_ids


# =============================================================================
# NURSE BOOKING AUTHORIZATION TESTS
# =============================================================================


def test_unauthenticated_nurse_booking_list_returns_401(client: TestClient):
    """Unauthenticated request to GET /api/nurse-bookings must return 401."""
    res = client.get("/api/nurse-bookings")
    assert res.status_code == 401
    assert "Authentication required" in res.json()["detail"]


def test_authenticated_patient_gets_own_nurse_bookings(client: TestClient):
    """Authenticated Patient A can retrieve their own nurse bookings."""
    # Create nurse bookings for Patient A
    booking_a1 = _create_nurse_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com", slot="10:00 AM")
    booking_a2 = _create_nurse_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com", slot="11:00 AM")

    # Patient A requests their nurse bookings with their token
    token_a = _patient_token(1)
    res = client.get("/api/nurse-bookings", headers={"Authorization": f"Bearer {token_a}"})

    assert res.status_code == 200
    bookings = res.json()
    assert len(bookings) == 2
    booking_ids = {b["id"] for b in bookings}
    assert booking_a1["id"] in booking_ids
    assert booking_a2["id"] in booking_ids


def test_patient_without_identifiers_gets_no_nurse_bookings(client: TestClient):
    """A patient with no stored phone or email can never receive all nurse bookings."""
    _create_nurse_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com")

    token = _patient_token(4)
    res = client.get("/api/nurse-bookings", headers={"Authorization": f"Bearer {token}"})

    assert res.status_code == 200
    assert res.json() == []


def test_patient_cannot_see_other_patient_nurse_bookings(client: TestClient):
    """Authenticated Patient A cannot see Patient B's nurse bookings."""
    # Create nurse bookings for Patient A
    booking_a = _create_nurse_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com", slot="10:00 AM")

    # Create nurse bookings for Patient B
    booking_b = _create_nurse_booking(client, 2, "Patient B", "9000000001", "patient_b@example.com", slot="11:00 AM")

    # Patient A requests nurse bookings with their token
    token_a = _patient_token(1)
    res = client.get("/api/nurse-bookings", headers={"Authorization": f"Bearer {token_a}"})

    assert res.status_code == 200
    bookings = res.json()
    booking_ids = {b["id"] for b in bookings}

    # Patient A should only see their own nurse booking
    assert booking_a["id"] in booking_ids
    # Patient A must NOT see Patient B's nurse booking
    assert booking_b["id"] not in booking_ids


def test_patient_cannot_request_other_patient_nurse_bookings_with_phone(client: TestClient):
    """Authenticated Patient A cannot request Patient B's nurse bookings using B's phone."""
    # Create nurse bookings for both patients
    booking_a = _create_nurse_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com", slot="10:00 AM")
    booking_b = _create_nurse_booking(client, 2, "Patient B", "9000000001", "patient_b@example.com", slot="11:00 AM")

    # Patient A with their token tries to request with Patient B's phone in query param
    token_a = _patient_token(1)
    res = client.get(
        "/api/nurse-bookings?phone=9000000001",  # Try to request B's phone
        headers={"Authorization": f"Bearer {token_a}"},
    )

    # Should return A's nurse bookings based on their JWT, NOT B's bookings
    assert res.status_code == 200
    bookings = res.json()
    booking_ids = {b["id"] for b in bookings}

    # Patient A only sees their own nurse bookings
    assert booking_a["id"] in booking_ids
    # Patient A must NOT see Patient B's nurse booking
    assert booking_b["id"] not in booking_ids


def test_patient_cannot_request_other_patient_nurse_bookings_with_email(client: TestClient):
    """Authenticated Patient A cannot request Patient B's nurse bookings using B's email."""
    # Create nurse bookings for both patients
    booking_a = _create_nurse_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com", slot="10:00 AM")
    booking_b = _create_nurse_booking(client, 2, "Patient B", "9000000001", "patient_b@example.com", slot="12:00 PM")

    # Patient A with their token tries to request with Patient B's email in query param
    token_a = _patient_token(1)
    res = client.get(
        "/api/nurse-bookings?email=patient_b@example.com",  # Try to request B's email
        headers={"Authorization": f"Bearer {token_a}"},
    )

    # Should return A's nurse bookings based on their JWT, NOT B's bookings
    assert res.status_code == 200
    bookings = res.json()
    booking_ids = {b["id"] for b in bookings}

    # Patient A only sees their own nurse bookings
    assert booking_a["id"] in booking_ids
    # Patient A must NOT see Patient B's nurse booking
    assert booking_b["id"] not in booking_ids


def test_admin_can_retrieve_all_nurse_bookings(client: TestClient):
    """Admin with valid token can retrieve all nurse bookings."""
    # Create nurse bookings for multiple patients
    booking_a = _create_nurse_booking(client, 1, "Patient A", "8904613730", "patient_a@example.com", slot="10:00 AM")
    booking_b = _create_nurse_booking(client, 2, "Patient B", "9000000001", "patient_b@example.com", slot="1:00 PM")

    # Admin retrieves all nurse bookings
    admin_token = _admin_token()
    res = client.get("/api/nurse-bookings", headers={"Authorization": f"Bearer {admin_token}"})

    assert res.status_code == 200
    bookings = res.json()
    booking_ids = {b["id"] for b in bookings}

    # Admin sees all nurse bookings
    assert booking_a["id"] in booking_ids
    assert booking_b["id"] in booking_ids
