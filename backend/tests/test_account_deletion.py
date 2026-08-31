"""Regression tests for self-service account deletion endpoints."""

import os
import sys
from datetime import date, timedelta, time

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.controllers.identity_controller import router as identity_router  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models import AppointmentRequest as _appointment_request_model  # noqa: E402,F401
from app.models import doctor as _doctor_model  # noqa: E402,F401
from app.models import nurse as _nurse_model  # noqa: E402,F401
from app.models import nurse_booking as _nurse_booking_model  # noqa: E402,F401
from app.models.AppointmentRequest import AppointmentRequest  # noqa: E402
from app.models.doctor import Doctor  # noqa: E402
from app.models.nurse import Nurse  # noqa: E402
from app.models.nurse_booking import NurseBooking  # noqa: E402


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
    app.include_router(identity_router)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.state.testing_session = TestingSession

    with TestClient(app) as test_client:
        yield test_client

    Base.metadata.drop_all(bind=engine)


def register_doctor(client: TestClient, email: str = "doctor@example.com") -> dict:
    res = client.post(
        "/api/doctors/register",
        json={
            "name": "Dr Delete",
            "email": email,
            "password": "secret123",
            "specialization": "General Physician",
            "clinic": "Cuure Clinic",
        },
    )
    assert res.status_code == 201, res.text
    return res.json()


def future_day():
    return date.today() + timedelta(days=7)


def test_provider_can_delete_own_account(client: TestClient):
    doctor = register_doctor(client)

    deleted = client.delete(
        "/api/account/me",
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert deleted.status_code == 204, deleted.text

    resolved = client.get("/api/identity/resolve", params={"q": doctor["id"]})
    assert resolved.status_code == 404

    login = client.post(
        "/api/doctors/login",
        json={"email": "doctor@example.com", "password": "secret123"},
    )
    assert login.status_code == 404


def test_delete_my_account_requires_valid_token(client: TestClient):
    assert client.delete("/api/account/me").status_code == 401
    assert client.delete(
        "/api/account/me",
        headers={"Authorization": "Bearer not-a-real-token"},
    ).status_code == 401


def test_patient_data_delete_removes_matching_doctor_and_nurse_bookings(client: TestClient):
    session = client.app.state.testing_session()
    try:
        session.add(
            Doctor(
                id="doc-seeded",
                name="Dr Seed",
                specialization="General Physician",
                email="seeded@example.com",
                available_from=time(9, 0),
                available_to=time(18, 0),
            )
        )
        session.add(
            Nurse(
                id="nurse-seeded",
                name="Nina Seed",
                role="Nurse",
                email="nina@example.com",
                available_from=time(9, 0),
                available_to=time(18, 0),
            )
        )
        session.add(
            AppointmentRequest(
                doctor_id="doc-seeded",
                patient_name="Asha",
                patient_phone="8904613730",
                patient_email="asha@example.com",
                date=future_day(),
                slot="10:00 AM",
                mode="In-Clinic",
            )
        )
        session.add(
            NurseBooking(
                nurse_id="nurse-seeded",
                patient_name="Asha",
                patient_phone="+91 89046 13730",
                patient_email="other@example.com",
                date=future_day(),
                slot="11:00 AM",
                mode="Home Care",
            )
        )
        session.add(
            AppointmentRequest(
                doctor_id="doc-seeded",
                patient_name="Other",
                patient_phone="9999999999",
                patient_email="other@example.com",
                date=future_day(),
                slot="12:00 PM",
                mode="Video",
            )
        )
        session.commit()
    finally:
        session.close()

    deleted = client.post(
        "/api/account/delete-patient-data",
        json={"phone": "8904613730"},
    )
    assert deleted.status_code == 200, deleted.text
    assert deleted.json() == {
        "deleted_doctor_bookings": 1,
        "deleted_nurse_bookings": 1,
    }

    verify = client.post(
        "/api/account/delete-patient-data",
        json={"phone": "8904613730"},
    )
    assert verify.status_code == 404
