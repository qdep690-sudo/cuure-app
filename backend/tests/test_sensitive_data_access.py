"""Access-control regression tests for patient, prescription, and document data."""

from __future__ import annotations

import os
import sys

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.controllers.document_controller import router as document_router  # noqa: E402
from app.controllers.patient_controller import router as patient_router  # noqa: E402
from app.controllers.prescription_controller import router as prescription_router  # noqa: E402
from app.core.auth import ADMIN_ROLE  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models import document as _document_model  # noqa: E402,F401
from app.models import patient as _patient_model  # noqa: E402,F401
from app.models import prescription as _prescription_model  # noqa: E402,F401
from app.models.document import Document  # noqa: E402
from app.models.patient import Patient  # noqa: E402
from app.models.prescription import Prescription  # noqa: E402


def _seed_data(db):
    patient_1 = Patient(
        name="Asha",
        age=31,
        phone_no="8904613730",
        symptoms="Fever",
        address="Street 1",
    )
    patient_2 = Patient(
        name="Other",
        age=35,
        phone_no="9000000000",
        symptoms="Cough",
        address="Street 2",
    )
    db.add_all([patient_1, patient_2])
    db.flush()

    rx_1 = Prescription(
        patient_id=patient_1.id,
        doctor_id="doc-1",
        date="2030-01-15",
        title="Prescription",
        detail="Paracetamol",
        doctor_name="Dr One",
    )
    rx_2 = Prescription(
        patient_id=patient_2.id,
        doctor_id="doc-2",
        date="2030-01-16",
        title="Report",
        detail="CBC normal",
        doctor_name="Dr Two",
    )
    db.add_all([rx_1, rx_2])
    db.flush()

    db.add_all(
        [
            Document(
                prescription_id=rx_1.id,
                file_name="rx-1.pdf",
                file_url="https://cdn.example/rx-1.pdf",
            ),
            Document(
                prescription_id=rx_2.id,
                file_name="rx-2.pdf",
                file_url="https://cdn.example/rx-2.pdf",
            ),
        ]
    )
    db.commit()
    return patient_1.id, patient_2.id, rx_1.id, rx_2.id


def _admin_header() -> dict[str, str]:
    token = create_access_token(subject_id="admin", role=ADMIN_ROLE)
    return {"Authorization": f"Bearer {token}"}


def _build_client() -> TestClient:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    app = FastAPI()
    app.include_router(patient_router, prefix="/api")
    app.include_router(prescription_router, prefix="/api")
    app.include_router(document_router, prefix="/api")

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestingSession() as db:
        app.state.seeded_ids = _seed_data(db)

    client = TestClient(app)
    client.app.state._engine = engine
    return client


def test_prescriptions_require_identity_claim_for_non_admin():
    client = _build_client()
    try:
        no_claim = client.get("/api/prescriptions")
        assert no_claim.status_code == 200
        assert no_claim.json() == []

        asha_claim = client.get("/api/prescriptions", params={"phone": "8904613730"})
        assert asha_claim.status_code == 200
        assert len(asha_claim.json()) == 1
        assert asha_claim.json()[0]["doctor_name"] == "Dr One"

        normalized_claim = client.get("/api/prescriptions", params={"phone": "+91 89046 13730"})
        assert normalized_claim.status_code == 200
        assert len(normalized_claim.json()) == 1

        wrong_claim = client.get("/api/prescriptions", params={"phone": "9999999999"})
        assert wrong_claim.status_code == 200
        assert wrong_claim.json() == []
    finally:
        client.close()


def test_documents_require_matching_identity_for_non_admin():
    client = _build_client()
    try:
        _, _, rx_1_id, _ = client.app.state.seeded_ids

        no_claim = client.get(f"/api/documents/prescription/{rx_1_id}")
        assert no_claim.status_code == 200
        assert no_claim.json() == []

        match = client.get(
            f"/api/documents/prescription/{rx_1_id}",
            params={"phone": "8904613730"},
        )
        assert match.status_code == 200
        assert len(match.json()) == 1
        assert match.json()[0]["file_name"] == "rx-1.pdf"

        mismatch = client.get(
            f"/api/documents/prescription/{rx_1_id}",
            params={"phone": "9000000000"},
        )
        assert mismatch.status_code == 200
        assert mismatch.json() == []
    finally:
        client.close()


def test_admin_can_access_full_sensitive_datasets():
    client = _build_client()
    try:
        patient_1_id, _, rx_1_id, _ = client.app.state.seeded_ids
        headers = _admin_header()

        patients = client.get("/api/patients", headers=headers)
        assert patients.status_code == 200
        assert len(patients.json()) == 2

        patient = client.get(f"/api/patients/{patient_1_id}", headers=headers)
        assert patient.status_code == 200

        rx = client.get("/api/prescriptions", headers=headers)
        assert rx.status_code == 200
        assert len(rx.json()) == 2

        rx_by_patient = client.get(f"/api/prescriptions/patient/{patient_1_id}", headers=headers)
        assert rx_by_patient.status_code == 200
        assert len(rx_by_patient.json()) == 1

        docs = client.get(f"/api/documents/prescription/{rx_1_id}", headers=headers)
        assert docs.status_code == 200
        assert len(docs.json()) == 1
    finally:
        client.close()


def test_sensitive_listing_endpoints_reject_non_admin_on_admin_routes():
    client = _build_client()
    try:
        patient_1_id, _, _, _ = client.app.state.seeded_ids

        assert client.get("/api/patients").status_code == 401
        assert client.get(f"/api/patients/{patient_1_id}").status_code == 401
        assert client.get(f"/api/prescriptions/patient/{patient_1_id}").status_code == 401
    finally:
        client.close()
