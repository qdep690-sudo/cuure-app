"""Authorization tests for provider profile updates.

Covers the fix for the IDOR on PUT /api/doctors/{doctor_id} and PUT /doctors/{doctor_id}:
authorization is derived from the bearer token, never from the URL or request body.
"""

import os
import sys

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.controllers.doctor_controller import router as doctor_crud_router  # noqa: E402
from app.controllers.identity_controller import router as identity_router  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models import doctor as _doctor_model  # noqa: E402,F401
from app.models import doctor_slot as _doctor_slot_model  # noqa: E402,F401
from app.models import nurse as _nurse_model  # noqa: E402,F401
from app.models import nurse_booking as _nurse_booking_model  # noqa: E402,F401
from tests.db_helpers import approve_doctor_row  # noqa: E402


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
    app.include_router(doctor_crud_router)
    app.state.session_factory = TestingSession

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(bind=engine)


def register_doctor(client, email, name="Dr Test", password="secret123"):
    res = client.post(
        "/api/doctors/register",
        json={
            "name": name,
            "email": email,
            "password": password,
            "specialization": "Cardiologist",
            "clinic": "Cuure Clinic",
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    approve_doctor_row(client.app.state.session_factory, body["id"])
    return body


def current_name(client, email, password="secret123"):
    res = client.post("/api/doctors/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["name"]


def test_login_returns_access_token(client):
    register_doctor(client, "alice@example.com")
    res = client.post(
        "/api/doctors/login",
        json={"email": "alice@example.com", "password": "secret123"},
    )
    assert res.status_code == 200
    assert res.json()["access_token"]


def test_doctor_can_update_own_profile(client):
    doctor = register_doctor(client, "alice@example.com")
    res = client.put(
        f"/api/doctors/{doctor['id']}",
        json={"name": "Dr Alice", "specialization": "Neurologist", "fee": 750},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["name"] == "Dr Alice"
    assert body["title"] == "Neurologist"

    # Change is persisted, i.e. existing update functionality still works.
    fresh = client.post(
        "/api/doctors/login",
        json={"email": "alice@example.com", "password": "secret123"},
    ).json()
    assert fresh["name"] == "Dr Alice"


def test_update_supports_email_and_availability_changes(client):
    doctor = register_doctor(client, "alice@example.com")
    res = client.put(
        f"/api/doctors/{doctor['id']}",
        json={
            "email": "Alice.New@Example.com",
            "available_from": "10:00",
            "available_to": "16:00",
            "about": "Senior consultant",
        },
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["email"] == "alice.new@example.com"


def test_unauthenticated_update_is_rejected(client):
    doctor = register_doctor(client, "alice@example.com")
    res = client.put(f"/api/doctors/{doctor['id']}", json={"name": "Hacked"})
    assert res.status_code == 401

    res = client.put(
        f"/api/doctors/{doctor['id']}",
        json={"name": "Hacked"},
        headers={"Authorization": "Bearer not-a-real-token"},
    )
    assert res.status_code == 401

    assert current_name(client, "alice@example.com") == "Dr Test"


def test_doctor_cannot_update_another_doctor(client):
    victim = register_doctor(client, "victim@example.com", name="Dr Victim")
    attacker = register_doctor(client, "attacker@example.com", name="Dr Attacker")

    res = client.put(
        f"/api/doctors/{victim['id']}",
        json={"name": "Owned", "fee": 1},
        headers={"Authorization": f"Bearer {attacker['access_token']}"},
    )
    assert res.status_code == 403

    assert current_name(client, "victim@example.com") == "Dr Victim"


def test_crud_router_update_enforces_ownership(client):
    victim = register_doctor(client, "victim@example.com", name="Dr Victim")
    attacker = register_doctor(client, "attacker@example.com", name="Dr Attacker")

    assert client.put(f"/doctors/{victim['id']}", json={"name": "Owned"}).status_code == 401

    res = client.put(
        f"/doctors/{victim['id']}",
        json={"name": "Owned"},
        headers={"Authorization": f"Bearer {attacker['access_token']}"},
    )
    assert res.status_code == 403

    assert current_name(client, "victim@example.com") == "Dr Victim"

    # The owner passes the authorization layer (this legacy router has an unrelated
    # response-serialization bug, so only the auth outcome is asserted here).
    res = client.put(
        f"/doctors/{attacker['id']}",
        json={"name": "Dr Attacker Renamed"},
        headers={"Authorization": f"Bearer {attacker['access_token']}"},
    )
    assert res.status_code not in (401, 403)
    assert current_name(client, "attacker@example.com") == "Dr Attacker Renamed"


def test_nurse_token_cannot_update_doctor_profile(client):
    doctor = register_doctor(client, "alice@example.com")
    nurse = client.post(
        "/api/nurses/register",
        json={
    "name": "Nina",
    "email": "nina@example.com",
    "role": "Nurse",
    "password": "secret123",
},
    )
    assert nurse.status_code == 201, nurse.text

    res = client.put(
        f"/api/doctors/{doctor['id']}",
        json={"name": "Owned"},
        headers={"Authorization": f"Bearer {nurse.json()['access_token']}"},
    )
    assert res.status_code == 403


def test_nurse_can_update_own_profile(client):
    nurse = client.post(
        "/api/nurses/register",
        json={
    "name": "Nina",
    "email": "nina@example.com",
    "role": "Nurse",
    "password": "secret123",
},
    )
    assert nurse.status_code == 201, nurse.text
    identity = nurse.json()

    res = client.put(
        f"/api/nurses/{identity['id']}",
        json={"name": "Nina Updated", "role": "Caretaker", "fee": 650},
        headers={"Authorization": f"Bearer {identity['access_token']}"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["name"] == "Nina Updated"
    assert res.json()["title"] == "Caretaker"


def test_nurse_cannot_update_another_nurse(client):
    victim = client.post(
        "/api/nurses/register",
        json={
    "name": "Victim",
    "email": "victim@example.com",
    "password": "secret123",
},
    )
    attacker = client.post(
        "/api/nurses/register",
        json={
    "name": "Attacker",
    "email": "attacker@example.com",
    "password": "secret123",
},
    )
    assert victim.status_code == 201, victim.text
    assert attacker.status_code == 201, attacker.text

    res = client.put(
        f"/api/nurses/{victim.json()['id']}",
        json={"name": "Owned"},
        headers={"Authorization": f"Bearer {attacker.json()['access_token']}"},
    )
    assert res.status_code == 403
