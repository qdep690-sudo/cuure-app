import os
import sys
from datetime import date, timedelta
from datetime import time

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.schemas.Appointment import AppointmentRequestCreate  # noqa: E402
from app.schemas.nurse import NurseBookingCreate  # noqa: E402
from app.controllers.bookings_controller import router as bookings_router  # noqa: E402
from app.controllers.nurse_controller import router as nurse_router  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models import AppointmentRequest as _appointment_model  # noqa: E402,F401
from app.models import doctor as _doctor_model  # noqa: E402,F401
from app.models import nurse as _nurse_model  # noqa: E402,F401
from app.models import nurse_booking as _nurse_booking_model  # noqa: E402,F401
from app.models.doctor import Doctor  # noqa: E402
from app.models.nurse import Nurse  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402
from app.core.security import create_access_token
from app.models.patient import Patient


@pytest.mark.parametrize("schema, payload", [
    (
        AppointmentRequestCreate,
        {
            "doctor_id": "doc-1",
            "patient_name": "Patient",
            "patient_phone": "1234567890",
            "date": "2026-08-20",
            "slot": "10:00 AM",
            "mode": "Video",
        },
    ),
    (
        NurseBookingCreate,
        {
            "nurse_id": "nurse-1",
            "patient_name": "Patient",
            "patient_phone": "1234567890",
            "date": "2026-08-20",
            "slot": "10:00 AM",
            "mode": "Home Care",
        },
    ),
])
def test_booking_email_is_optional(schema, payload):
    assert schema(**payload).patient_email in (None, "")


@pytest.mark.parametrize("schema, payload", [
    (
        AppointmentRequestCreate,
        {
            "doctor_id": "doc-1",
            "patient_name": "Patient",
            "patient_phone": "1234567890",
            "date": "2026-08-20",
            "slot": "10:00 AM",
            "mode": "Video",
        },
    ),
    (
        NurseBookingCreate,
        {
            "nurse_id": "nurse-1",
            "patient_name": "Patient",
            "patient_phone": "1234567890",
            "date": "2026-08-20",
            "slot": "10:00 AM",
            "mode": "Home Care",
        },
    ),
])
def test_booking_email_rejects_invalid_value(schema, payload):
    with pytest.raises(ValueError, match="Invalid email format"):
        schema(**payload, patient_email="not-an-email")


@pytest.fixture()
def booking_client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestingSession() as db:
        db.add(
            Doctor(
                id="doc-1",
                name="Dr Test",
                specialization="Cardiologist",
                email="",
                available_from=time(9, 0),
                available_to=time(18, 0),
                verification_status="approved",
            )
        )
        db.add(
            Nurse(
                id="nurse-1",
                name="Nina",
                role="Nurse",
                email="",
                available_from=time(9, 0),
                available_to=time(18, 0),
                verification_status="approved",
            )
        )
        db.add(
            Patient(
                id=1,
                name="Patient",
                email="",
                age=30,
                phone_no="1234567890",
                symptoms="",
            )
        )
        db.commit()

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
    with TestClient(app) as client:
        yield client
    Base.metadata.drop_all(bind=engine)


def test_booking_endpoints_accept_omitted_email(booking_client):
    future_date = (date.today() + timedelta(days=14)).isoformat()
    token = create_access_token(subject_id="1", role="patient")
    headers = {"Authorization": f"Bearer {token}"}
    doctor_booking = booking_client.post(
        "/api/bookings",
        json={
            "doctor_id": "doc-1",
            "patient_name": "Patient",
            "patient_phone": "1234567890",
            "date": future_date,
            "slot": "10:00 AM",
            "mode": "Video",
        },
                headers=headers,
    )
    assert doctor_booking.status_code == 201, doctor_booking.text
    assert doctor_booking.json()["patient_email"] == ""

    nurse_booking = booking_client.post(
        "/api/nurse-bookings",
        json={
            "nurse_id": "nurse-1",
            "patient_name": "Patient",
            "patient_phone": "1234567890",
            "date": future_date,
            "slot": "11:00 AM",
            "mode": "Home Care",
        },
                headers=headers,
    )
    assert nurse_booking.status_code == 201, nurse_booking.text
    assert nurse_booking.json()["patient_email"] == ""