import os
import sys

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.controllers.privacy_controller import admin_router, router  # noqa: E402
from app.core.auth import ADMIN_ROLE, PATIENT_ROLE  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models.patient import Patient  # noqa: E402
from app.models.privacy import ConsentRecord, PrivacyRequest, SecurityIncident  # noqa: E402,F401


def build_client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    session_factory = sessionmaker(bind=engine)
    Base.metadata.create_all(engine)
    with session_factory() as db:
        patient = Patient(name="Synthetic Patient", age=30, phone_no="8904613730", password_hash="hash")
        db.add(patient)
        db.commit()
        patient_id = patient.id

    app = FastAPI()
    app.include_router(router)
    app.include_router(admin_router)

    def override_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    return TestClient(app), patient_id


def patient_headers(patient_id):
    return {"Authorization": f"Bearer {create_access_token(str(patient_id), PATIENT_ROLE)}"}


def admin_headers():
    return {"Authorization": f"Bearer {create_access_token('admin', ADMIN_ROLE)}"}


def test_patient_consent_is_scoped_and_withdrawal_is_a_history_record():
    client, patient_id = build_client()
    response = client.post(
        "/api/privacy/consents",
        headers=patient_headers(patient_id),
        json={"purpose": "marketing", "version": "2026-01", "granted": True},
    )
    assert response.status_code == 200
    withdrawal = client.post(
        "/api/privacy/consents",
        headers=patient_headers(patient_id),
        json={"purpose": "marketing", "version": "2026-01", "granted": False},
    )
    assert withdrawal.status_code == 200
    rows = client.get("/api/privacy/consents", headers=patient_headers(patient_id))
    assert rows.status_code == 200
    assert len(rows.json()) == 2
    assert rows.json()[0]["granted"] is False


def test_privacy_requests_require_auth_and_are_admin_reviewable():
    client, patient_id = build_client()
    assert client.get("/api/privacy/requests").status_code == 401
    created = client.post(
        "/api/privacy/requests",
        headers=patient_headers(patient_id),
        json={"request_type": "deletion", "description": "Delete eligible data"},
    )
    assert created.status_code == 201
    request_id = created.json()["id"]
    assert client.get("/api/admin/privacy/requests").status_code == 401
    reviewed = client.patch(
        f"/api/admin/privacy/requests/{request_id}",
        headers=admin_headers(),
        json={"status": "in_review", "admin_note": "Retention review started"},
    )
    assert reviewed.status_code == 200
    assert reviewed.json()["status"] == "in_review"


def test_incident_workflow_never_sends_notifications_automatically():
    client, _ = build_client()
    created = client.post(
        "/api/admin/privacy/incidents",
        headers=admin_headers(),
        json={
            "severity": "high",
            "data_categories": "contact,health",
            "affected_patient_ids": "synthetic-1",
            "description": "Synthetic test incident",
        },
    )
    assert created.status_code == 201
    assert created.json()["notification_status"] == "review_required"
