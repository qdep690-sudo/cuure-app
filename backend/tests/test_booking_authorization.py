"""Authorization tests for booking update and media upload endpoints."""

from __future__ import annotations

import io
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

from app.controllers import bookings_controller  # noqa: E402
from app.controllers.bookings_controller import router as bookings_router  # noqa: E402
from app.controllers.identity_controller import router as identity_router  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models.doctor import Doctor  # noqa: E402
from app.models import AppointmentRequest as _appointment_request_model  # noqa: E402,F401
from app.models import nurse as _nurse_model  # noqa: E402,F401
from app.models import nurse_booking as _nurse_booking_model  # noqa: E402,F401
from tests.db_helpers import approve_doctor_row  # noqa: E402
from app.core.security import create_access_token
from app.models.patient import Patient


@pytest.fixture(autouse=True)
def no_email(monkeypatch):
    monkeypatch.setattr(
        bookings_controller, "send_booking_confirmation_emails", lambda **kwargs: None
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
    app.include_router(identity_router)
    app.include_router(bookings_router)
    app.state.session_factory = TestingSession

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    db = TestingSession()
    db.add(
        Doctor(
            id="doc-1",
            name="Dr Alice",
            specialization="General Physician",
            email="alice@example.com",
            available_from=time(9, 0),
            available_to=time(18, 0),
        )
    )
    db.add(
    Patient(
        id=1,
        name="Asha",
        email="asha@example.com",
        age=30,
        phone_no="8904613730",
        symptoms="Fever",
    )
)
    db.commit()
    db.close()

    with TestClient(app) as test_client:
        yield test_client

    Base.metadata.drop_all(bind=engine)


def _future_date() -> str:
    return str(date.today() + timedelta(days=5))


def _register_doctor(client: TestClient):
    res = client.post(
        "/api/doctors/register",
        json={
            "name": "Dr New",
            "email": "newdoc@example.com",
            "password": "secret123",
            "specialization": "General Physician",
            "available_from": "09:00",
            "available_to": "18:00",
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    approve_doctor_row(client.app.state.session_factory, body["id"])
    return body



def _create_booking(client: TestClient, doctor_id: str = "doc-1") -> dict:
    token = create_access_token(subject_id="1", role="patient")

    res = client.post(
        "/api/bookings",
        json={
            "doctor_id": doctor_id,
            "patient_name": "Asha",
            "patient_phone": "8904613730",
            "patient_email": "asha@example.com",
            "date": _future_date(),
            "slot": "10:00 AM",
            "mode": "In-Clinic",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201, res.text
    return res.json()



def test_doctor_outcome_update_requires_assigned_doctor_token(client: TestClient):
    booking = _create_booking(client, "doc-1")

    unauth = client.patch(
        f"/api/bookings/{booking['id']}",
        json={"outcome": "completed", "marked_by": "doctor"},
    )
    assert unauth.status_code == 403

    other = _register_doctor(client)
    not_owner = client.patch(
        f"/api/bookings/{booking['id']}",
        json={"outcome": "completed", "marked_by": "doctor"},
        headers={"Authorization": f"Bearer {other['access_token']}"},
    )
    assert not_owner.status_code == 403


def test_patient_cancel_requires_phone_or_email_match(client: TestClient):
    booking = _create_booking(client, "doc-1")

    missing_identity = client.patch(
        f"/api/bookings/{booking['id']}",
        json={"status": "cancelled"},
    )
    assert missing_identity.status_code == 403

    wrong_identity = client.patch(
        f"/api/bookings/{booking['id']}",
        json={"status": "cancelled", "patient_phone": "9000000000"},
    )
    assert wrong_identity.status_code == 403

    ok = client.patch(
        f"/api/bookings/{booking['id']}",
        json={"status": "cancelled", "patient_phone": "8904613730"},
    )
    assert ok.status_code == 200, ok.text


def test_booking_media_upload_requires_doctor_token(client: TestClient):
    doctor = _register_doctor(client)
    booking = _create_booking(client, doctor["id"])

    unauth = client.post(
        f"/api/bookings/{booking['id']}/media",
        files={"file": ("report.pdf", io.BytesIO(b"%PDF-1.4 mock"), "application/pdf")},
    )
    assert unauth.status_code == 403

    wrong_type = client.post(
        f"/api/bookings/{booking['id']}/media",
        files={"file": ("report.exe", io.BytesIO(b"MZ"), "application/x-msdownload")},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert wrong_type.status_code == 400

    ok = client.post(
        f"/api/bookings/{booking['id']}/media",
        files={"file": ("report.pdf", io.BytesIO(b"%PDF-1.4 mock"), "application/pdf")},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert ok.status_code == 200, ok.text
    body = ok.json()
    assert body["doctor_media_url"].startswith("/api/bookings/")
    assert "key=" in body["doctor_media_url"]
