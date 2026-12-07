"""Care staff verification submission and multipart service-area parsing."""

import io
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

from app.controllers.identity_controller import router as identity_router
from app.core.config import settings
from app.db.database import Base, get_db
from app.models.nurse import Nurse


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setattr(settings, "SUSHMITHA_ADMIN_PASSWORD", "admin-secret", raising=False)
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    db = session_factory()
    db.add(Nurse(
        id="nurse-1", name="Approved Nurse", role="Nurse", email="approved@example.com",
        available_from=time(9), available_to=time(18), verification_status="approved",
    ))
    db.commit()
    db.close()
    app = FastAPI()
    app.include_router(identity_router)
    app.state.session_factory = session_factory

    def override_get_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(bind=engine)


def register(client: TestClient, email: str = "newnurse@example.com") -> dict:
    response = client.post(
        "/api/nurses/register",
        json={"name": "New Nurse", "email": email, "password": "secret123"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def submit(client: TestClient, token: str, areas, filename="certificate.png", role=None):
    data = {
        "qualification": "GNM Nursing",
        "experience": "1 year",
        "service_areas": areas,
    }
    if role is not None:
        data["role"] = role
    return client.post(
        "/api/nurses/me/verification",
        data=data,
        files={"file": (filename, io.BytesIO(b"\x89PNG\r\n\x1a\ncertificate"), "image/png")},
        headers={"Authorization": f"Bearer {token}"},
    )


def test_registration_starts_unsubmitted_and_json_submission_becomes_pending(client):
    identity = register(client)
    assert identity["verification_status"] == "unsubmitted"
    response = submit(client, identity["access_token"], '["mysuru-city-center"]')
    assert response.status_code == 200, response.text
    assert response.json()["verification_status"] == "pending"
    assert response.json()["service_areas"] == ["mysuru-city-center"]


def test_repeated_service_area_fields_are_accepted(client):
    identity = register(client, "repeated@example.com")
    response = submit(
        client,
        identity["access_token"],
        ["mysuru-city-center", "hebbal"],
    )
    assert response.status_code == 200, response.text
    assert response.json()["service_areas"] == ["mysuru-city-center", "hebbal"]


def test_invalid_service_area_is_rejected(client):
    identity = register(client, "invalid-area@example.com")
    response = submit(client, identity["access_token"], "not-a-real-area")
    assert response.status_code == 400
    assert "Unknown service area" in response.json()["detail"]


def test_selected_caretaker_role_is_persisted(client):
    identity = register(client, "caretaker@example.com")
    response = submit(
        client,
        identity["access_token"],
        "mysuru-city-center",
        role="Caretaker",
    )
    assert response.status_code == 200, response.text
    assert response.json()["role"] == "Caretaker"


def test_unknown_care_role_is_rejected(client):
    identity = register(client, "unknown-role@example.com")
    response = submit(
        client,
        identity["access_token"],
        "mysuru-city-center",
        role="Unknown",
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "Role must be Nurse or Caretaker."
