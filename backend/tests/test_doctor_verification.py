"""Doctor medical verification: submit, pending, approve, reject, API guards."""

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

from app.controllers.admin_controller import router as admin_router  # noqa: E402
from app.controllers.bookings_controller import router as bookings_router  # noqa: E402
from app.controllers.identity_controller import router as identity_router  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models.doctor import Doctor  # noqa: E402
from app.models.patient import Patient  # noqa: E402
from app.models import AppointmentRequest as _appointment_request_model  # noqa: E402,F401
from app.models import nurse as _nurse_model  # noqa: E402,F401
from app.models import nurse_booking as _nurse_booking_model  # noqa: E402,F401
from app.models import doctor_slot as _doctor_slot_model  # noqa: E402,F401


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setattr(settings, "DEBUG", True, raising=False)
    monkeypatch.setattr(settings, "DOCUMENT_SCANNER_MODE", "synthetic_test", raising=False)
    monkeypatch.setattr(
        settings,
        "SUSHMITHA_ADMIN_PASSWORD",
        "admin-secret",
        raising=False,
    )
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    db = TestingSession()
    db.add(
        Doctor(
            id="doc-1",
            name="Dr Seeded",
            specialization="General Physician",
            email="seeded@example.com",
            available_from=time(9, 0),
            available_to=time(18, 0),
            verification_status="approved",
        )
    )
    db.add(
        Patient(
            id=1,
            name="Asha",
            email="asha@example.com",
            age=30,
            phone_no="8904613730",
        )
    )
    db.commit()
    db.close()

    app = FastAPI()
    app.include_router(identity_router)
    app.include_router(bookings_router)
    app.include_router(admin_router)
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


def register_unverified(client: TestClient) -> dict:
    res = client.post(
        "/api/doctors/register",
        json={
            "name": "Dr New",
            "email": "newdoc@example.com",
            "password": "secret123",
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["verification_status"] == "unsubmitted"
    return body


def submit_verification(client: TestClient, token: str, license_number="KMC 12345"):
    return client.post(
        "/api/doctors/me/verification",
        data={
    "license_number": license_number,
    "name": "Dr New",
    "email": "newdoc@example.com",
    "service_areas": '["mysuru-city-center"]',
},
        files={"file": ("license.pdf", io.BytesIO(b"%PDF-1.4 mock-license"), "application/pdf")},
        headers={"Authorization": f"Bearer {token}"},
    )


def admin_token(client: TestClient) -> str:
    res = client.post("/api/admin/login", json={"username": "Sushmitha", "password": "admin-secret"})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_register_without_specialization(client: TestClient):
    doctor = register_unverified(client)
    assert doctor["title"] == "Doctor"


def test_unverified_doctor_cannot_list_own_bookings(client: TestClient):
    doctor = register_unverified(client)
    res = client.get(
        f"/api/bookings/doctor/{doctor['id']}",
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert res.status_code == 403


def test_verification_requires_license_number_and_file(client: TestClient):
    doctor = register_unverified(client)
    missing_file = client.post(
        "/api/doctors/me/verification",
        data={"license_number": "KMC 1"},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert missing_file.status_code == 422

    empty_kmc = client.post(
        "/api/doctors/me/verification",
        data={"license_number": "   "},
        files={"file": ("license.pdf", io.BytesIO(b"%PDF-1.4 x"), "application/pdf")},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert empty_kmc.status_code == 400

    bad_type = client.post(
        "/api/doctors/me/verification",
        data={"license_number": "KMC 1"},
        files={"file": ("license.exe", io.BytesIO(b"MZ"), "application/x-msdownload")},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert bad_type.status_code == 400


def test_submit_then_pending_blocks_until_admin_approves(client: TestClient):
    doctor = register_unverified(client)
    submitted = submit_verification(client, doctor["access_token"])
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["verification_status"] == "pending"
    assert submitted.json()["license_number"] == "KMC 12345"
    assert submitted.json()["license_document_url"].startswith("/api/admin/doctors/")

    blocked = client.get(
        f"/api/bookings/doctor/{doctor['id']}",
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert blocked.status_code == 403

    token = admin_token(client)
    listing = client.get("/api/admin/doctors", headers={"Authorization": f"Bearer {token}"})
    assert listing.status_code == 200, listing.text
    match = next(row for row in listing.json() if row["id"] == doctor["id"])
    assert match["verification_status"] == "pending"
    assert match["license_number"] == "KMC 12345"

    approved = client.post(
        f"/api/admin/doctors/{doctor['id']}/verification",
        json={"action": "approve"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["verification_status"] == "approved"

    allowed = client.get(
        f"/api/bookings/doctor/{doctor['id']}",
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert allowed.status_code == 200, allowed.text

    status = client.get(
        "/api/doctors/me/verification",
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert status.json()["verification_status"] == "approved"


def test_reject_keeps_doctor_blocked_and_allows_resubmit(client: TestClient):
    doctor = register_unverified(client)
    assert submit_verification(client, doctor["access_token"]).status_code == 200
    token = admin_token(client)
    rejected = client.post(
        f"/api/admin/doctors/{doctor['id']}/verification",
        json={"action": "reject", "reason": "Unreadable document"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert rejected.status_code == 200
    assert rejected.json()["verification_status"] == "rejected"
    assert rejected.json()["verification_rejection_reason"] == "Unreadable document"

    blocked = client.get(
        f"/api/bookings/doctor/{doctor['id']}",
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert blocked.status_code == 403

    again = submit_verification(client, doctor["access_token"], license_number="KMC 99999")
    assert again.status_code == 200, again.text
    assert again.json()["verification_status"] == "pending"
    assert again.json()["license_number"] == "KMC 99999"


def test_doctor_rejection_requires_reason(client: TestClient):
    doctor = register_unverified(client)
    assert submit_verification(client, doctor["access_token"]).status_code == 200
    token = admin_token(client)

    rejected = client.post(
        f"/api/admin/doctors/{doctor['id']}/verification",
        json={"action": "reject", "reason": "  "},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert rejected.status_code == 400
    assert rejected.json()["detail"] == "A rejection reason is required"


def test_admin_can_download_synthetic_scanned_license(client: TestClient):
    doctor = register_unverified(client)
    submitted = submit_verification(client, doctor["access_token"])
    assert submitted.status_code == 200, submitted.text

    admin = admin_token(client)
    response = client.get(
        f"/api/admin/doctors/{doctor['id']}/license-document",
        headers={"Authorization": "Bearer " + admin},
    )

    assert response.status_code == 200, response.text

def test_seeded_approved_doctor_stays_bookable(client: TestClient):
    patient_token = create_access_token("1", "patient")
    visit = str(date.today() + timedelta(days=8))
    res = client.post(
        "/api/bookings",
        json={
            "doctor_id": "doc-1",
            "patient_name": "Asha",
            "patient_phone": "8904613730",
            "patient_email": "asha@example.com",
            "date": visit,
            "slot": "10:00 AM",
            "mode": "In-Clinic",
        },
        headers={"Authorization": f"Bearer {patient_token}"},
    )
    assert res.status_code == 201, res.text


def test_unverified_doctor_cannot_be_booked(client: TestClient):
    doctor = register_unverified(client)
    patient_token = create_access_token("1", "patient")
    visit = str(date.today() + timedelta(days=8))
    res = client.post(
        "/api/bookings",
        json={
            "doctor_id": doctor["id"],
            "patient_name": "Asha",
            "patient_phone": "8904613730",
            "patient_email": "asha@example.com",
            "date": visit,
            "slot": "10:00 AM",
            "mode": "In-Clinic",
        },
        headers={"Authorization": f"Bearer {patient_token}"},
    )
    assert res.status_code == 400


def test_login_returns_verification_status(client: TestClient):
    register_unverified(client)
    res = client.post("/api/doctors/login", json={"email": "newdoc@example.com", "password": "secret123"})
    assert res.status_code == 200
    assert res.json()["verification_status"] == "unsubmitted"
