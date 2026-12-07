"""Integration tests for the Google OAuth callback and Cuure session issuance."""

import os
import sys
from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.controllers.identity_controller import router as identity_router  # noqa: E402
from app.core.google_oauth import GoogleIdentity, GoogleOAuthError  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models import doctor as _doctor_model  # noqa: E402,F401
from app.models import nurse as _nurse_model  # noqa: E402,F401
from app.models import patient as _patient_model  # noqa: E402,F401
from app.models.doctor import Doctor  # noqa: E402
from app.models.patient import Patient  # noqa: E402


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    testing_session = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    app = FastAPI()
    app.include_router(identity_router)

    def override_get_db():
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.state.testing_session = testing_session
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(bind=engine)


def callback_payload(role: str = "patient") -> dict:
    return {
        "code": "one-time-google-code",
        "codeVerifier": "v" * 43,
        "platform": "android",
        "role": role,
    }


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_creates_patient_and_returns_cuure_jwt(exchange, client):
    exchange.return_value = GoogleIdentity(
        google_id="google-subject-1",
        email="member@example.com",
        name="Cuure Member",
        email_verified=True,
    )

    response = client.post("/api/auth/google/callback", json=callback_payload())

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["role"] == "patient"
    assert body["email"] == "member@example.com"
    assert body["access_token"]
    assert body["access_token"] != "one-time-google-code"


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_returns_existing_google_account(exchange, client):
    exchange.return_value = GoogleIdentity(
        google_id="google-subject-2",
        email="member@example.com",
        name="Cuure Member",
        email_verified=True,
    )

    first = client.post("/api/auth/google/callback", json=callback_payload())
    second = client.post("/api/auth/google/callback", json=callback_payload())

    assert first.status_code == 200
    assert second.status_code == 200
    assert second.json()["id"] == first.json()["id"]


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_links_existing_same_role_patient(exchange, client):
    db = client.app.state.testing_session()
    patient = Patient(
        name="Existing Patient",
        email="member@example.com",
        age=30,
        phone_no="9000000000",
        auth_provider="password",
    )
    db.add(patient)
    db.commit()
    patient_id = patient.id
    db.close()

    exchange.return_value = GoogleIdentity(
        google_id="google-subject-existing-patient",
        email="member@example.com",
        name="Existing Patient",
        email_verified=True,
    )

    response = client.post("/api/auth/google/callback", json=callback_payload())

    assert response.status_code == 200, response.text
    assert response.json()["id"] == str(patient_id)

    db = client.app.state.testing_session()
    linked_patient = db.get(Patient, patient_id)
    assert linked_patient.google_id == "google-subject-existing-patient"
    assert linked_patient.auth_provider == "google"
    assert linked_patient.google_email_verified == 1
    db.close()


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_links_sushmita_patient_despite_cross_role_email_duplicate(exchange, client):
    email = "sushmithagowda712@gmail.com"
    db = client.app.state.testing_session()
    patient = Patient(
        name="Sushmita",
        email=f" {email.upper()} ",
        age=30,
        phone_no="9000000000",
        auth_provider="password",
    )
    doctor = Doctor(
        id="doc-sushmita-duplicate",
        name="Dr Duplicate",
        email=email,
        specialization="General Physician",
    )
    db.add_all([patient, doctor])
    db.commit()
    patient_id = patient.id
    db.close()

    exchange.return_value = GoogleIdentity(
        google_id="google-subject-sushmita",
        email=email,
        name="Sushmita",
        email_verified=True,
    )

    response = client.post("/api/auth/google/callback", json=callback_payload("patient"))

    assert response.status_code == 200, response.text
    assert response.json()["id"] == str(patient_id)

    db = client.app.state.testing_session()
    linked_patient = db.get(Patient, patient_id)
    assert linked_patient.google_id == "google-subject-sushmita"
    db.close()


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_rejects_google_id_linked_to_different_role(exchange, client):
    db = client.app.state.testing_session()
    doctor = Doctor(
        id="doc-google-owner",
        name="Dr Google",
        email="doctor@example.com",
        specialization="General Physician",
        google_id="google-subject-doctor",
    )
    db.add(doctor)
    db.commit()
    db.close()

    exchange.return_value = GoogleIdentity(
        google_id="google-subject-doctor",
        email="member@example.com",
        name="Cuure Member",
        email_verified=True,
    )

    response = client.post("/api/auth/google/callback", json=callback_payload("patient"))

    assert response.status_code == 409
    assert "different account role" in response.json()["detail"]


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_rejects_password_email_conflict(exchange, client):
    registered = client.post(
        "/api/doctors/register",
        json={
            "name": "Dr Existing",
            "email": "member@example.com",
            "password": "secret123",
            "specialization": "Cardiology",
        },
    )
    assert registered.status_code == 201, registered.text
    exchange.return_value = GoogleIdentity(
        google_id="google-subject-3",
        email="member@example.com",
        name="Cuure Member",
        email_verified=True,
    )

    response = client.post("/api/auth/google/callback", json=callback_payload())

    assert response.status_code == 409
    assert "existing method" in response.json()["detail"]


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_maps_invalid_or_replayed_codes_to_unauthorized(exchange, client):
    exchange.side_effect = GoogleOAuthError("Authorization code was rejected", "invalid_grant")

    response = client.post("/api/auth/google/callback", json=callback_payload())

    assert response.status_code == 401
    assert response.json()["detail"] == "Google authentication failed"


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_creates_doctor_with_verified_identity(exchange, client):
    exchange.return_value = GoogleIdentity(
        google_id="google-subject-4",
        email="doctor@example.com",
        name="Dr Google",
        email_verified=True,
    )
    payload = callback_payload("doctor")
    payload["specialization"] = "Dermatology"

    response = client.post("/api/auth/google/callback", json=payload)

    assert response.status_code == 200, response.text
    assert response.json()["role"] == "doctor"
    assert response.json()["title"] == "Dermatology"
    assert response.json()["verification_status"] == "unsubmitted"


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_creates_nurse_with_verified_identity(exchange, client):
    exchange.return_value = GoogleIdentity(
        google_id="google-subject-5",
        email="nurse@example.com",
        name="Care Google",
        email_verified=True,
    )
    payload = callback_payload("care")
    payload["careRole"] = "Nurse"

    response = client.post("/api/auth/google/callback", json=payload)

    assert response.status_code == 200, response.text
    assert response.json()["role"] == "care"
    assert response.json()["title"] == "Nurse"


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_creates_doctor_without_specialization(exchange, client):
    exchange.return_value = GoogleIdentity(
        google_id="google-subject-6",
        email="doctor@example.com",
        name="Dr Google",
        email_verified=True,
    )

    response = client.post("/api/auth/google/callback", json=callback_payload("doctor"))

    assert response.status_code == 200, response.text
    assert response.json()["role"] == "doctor"
    assert response.json()["verification_status"] == "unsubmitted"


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_uses_allow_listed_redirect_uri(exchange, client, monkeypatch):
    from app.controllers import identity_controller as ic

    monkeypatch.setattr(ic.settings, "DEBUG", True)
    monkeypatch.setattr(ic.settings, "GOOGLE_WEB_CLIENT_ID", "web-client")
    monkeypatch.setattr(ic.settings, "GOOGLE_WEB_REDIRECT_URI", "https://cuurehealth.co.in/oauthredirect")
    exchange.return_value = GoogleIdentity(
        google_id="google-subject-redirect",
        email="redirect@example.com",
        name="Redirect User",
        email_verified=True,
    )

    payload = {**callback_payload(), "platform": "web", "redirectUri": "http://localhost:8081/oauthredirect"}
    assert client.post("/api/auth/google/callback", json=payload).status_code == 200
    assert exchange.call_args.args[2].redirect_uri == "http://localhost:8081/oauthredirect"

    # A redirect URI that is not allow-listed falls back to the configured one.
    payload["redirectUri"] = "https://evil.example/steal"
    assert client.post("/api/auth/google/callback", json=payload).status_code == 200
    assert exchange.call_args.args[2].redirect_uri == "https://cuurehealth.co.in/oauthredirect"


@patch("app.controllers.identity_controller.exchange_and_verify_authorization_code")
def test_google_callback_accepts_local_expo_redirect_uri(exchange, client, monkeypatch):
    from app.controllers import identity_controller as ic

    monkeypatch.setattr(ic.settings, "DEBUG", True)
    monkeypatch.setattr(ic.settings, "GOOGLE_WEB_CLIENT_ID", "web-client")
    monkeypatch.setattr(ic.settings, "GOOGLE_WEB_REDIRECT_URI", "https://cuurehealth.co.in/oauthredirect")
    exchange.return_value = GoogleIdentity(
        google_id="google-subject-local",
        email="local@example.com",
        name="Local User",
        email_verified=True,
    )

    payload = {
        **callback_payload(),
        "platform": "web",
        "redirectUri": "http://localhost:8081/oauthredirect",
    }
    response = client.post("/api/auth/google/callback", json=payload)

    assert response.status_code == 200, response.text
    assert exchange.call_args.args[2].redirect_uri == "http://localhost:8081/oauthredirect"

@patch("app.controllers.identity_controller.verify_id_token")
def test_google_native_sign_in_creates_patient(verify_token, client):
    verify_token.return_value = GoogleIdentity(
        google_id="native-google-patient-1",
        email="native.patient@example.com",
        name="Native Patient",
        email_verified=True,
    )

    response = client.post(
        "/api/auth/google/native",
        json={"id_token": "mock-google-id-token", "role": "patient"},
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["role"] == "patient"
    assert body["email"] == "native.patient@example.com"
    assert body["access_token"]
    verify_token.assert_called_once()


@patch("app.controllers.identity_controller.verify_id_token")
def test_google_native_sign_in_rejects_invalid_token(verify_token, client):
    verify_token.side_effect = GoogleOAuthError(
        "Google identity token is invalid or expired",
        "invalid_token",
    )

    response = client.post(
        "/api/auth/google/native",
        json={"id_token": "invalid-token", "role": "patient"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Google authentication failed"

@patch("app.controllers.identity_controller.verify_id_token")
def test_google_native_sign_in_rejects_identity_linked_to_different_role(
    verify_token, client
):
    db = client.app.state.testing_session()
    doctor = Doctor(
        id="native-google-doctor",
        name="Dr Native",
        email="native.doctor@example.com",
        specialization="General Physician",
        google_id="native-google-shared-id",
    )
    db.add(doctor)
    db.commit()
    db.close()

    verify_token.return_value = GoogleIdentity(
        google_id="native-google-shared-id",
        email="another.patient@example.com",
        name="Native User",
        email_verified=True,
    )

    response = client.post(
        "/api/auth/google/native",
        json={"id_token": "mock-google-id-token", "role": "patient"},
    )

    assert response.status_code == 409
    assert "different account role" in response.json()["detail"]

@patch("app.controllers.identity_controller.verify_id_token")
def test_google_native_sign_in_creates_doctor(verify_token, client):
    verify_token.return_value = GoogleIdentity(
        google_id="native-google-doctor-new",
        email="native.doctor.new@example.com",
        name="Dr Native",
        email_verified=True,
    )

    response = client.post(
        "/api/auth/google/native",
        json={
            "id_token": "mock-google-id-token",
            "role": "doctor",
            "specialization": "Dermatology",
        },
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["role"] == "doctor"
    assert body["title"] == "Dermatology"
    assert body["verification_status"] == "unsubmitted"


@patch("app.controllers.identity_controller.verify_id_token")
def test_google_native_sign_in_creates_care_staff(verify_token, client):
    verify_token.return_value = GoogleIdentity(
        google_id="native-google-care-new",
        email="native.care.new@example.com",
        name="Native Care Staff",
        email_verified=True,
    )

    response = client.post(
        "/api/auth/google/native",
        json={
            "id_token": "mock-google-id-token",
            "role": "care",
            "care_role": "Nurse",
        },
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["role"] == "care"
    assert body["title"] == "Nurse"

@patch("app.controllers.identity_controller.verify_id_token")
def test_google_native_sign_in_links_existing_patient(verify_token, client):
    db = client.app.state.testing_session()
    patient = Patient(
        name="Existing Native Patient",
        email="existing.native@example.com",
        age=30,
        phone_no="9000000000",
        auth_provider="password",
    )
    db.add(patient)
    db.commit()
    patient_id = patient.id
    db.close()

    verify_token.return_value = GoogleIdentity(
        google_id="native-google-existing-patient",
        email="existing.native@example.com",
        name="Existing Native Patient",
        email_verified=True,
    )

    response = client.post(
        "/api/auth/google/native",
        json={"id_token": "mock-google-id-token", "role": "patient"},
    )

    assert response.status_code == 200, response.text
    assert response.json()["id"] == str(patient_id)

    db = client.app.state.testing_session()
    linked_patient = db.get(Patient, patient_id)
    assert linked_patient.google_id == "native-google-existing-patient"
    assert linked_patient.auth_provider == "google"
    db.close()
