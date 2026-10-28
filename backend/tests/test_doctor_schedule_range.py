"""Tests for POST /api/doctors/{id}/schedule/day/range (bulk day-range slot add)."""

from __future__ import annotations

import os
import sys
from datetime import date, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.controllers.doctor_schedule_controller import router as schedule_router  # noqa: E402
from app.controllers.identity_controller import router as identity_router  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.models import AppointmentRequest as _appointment_request_model  # noqa: E402,F401
from app.models import doctor as _doctor_model  # noqa: E402,F401
from app.models import doctor_day_override as _day_override_model  # noqa: E402,F401
from app.models import doctor_slot as _doctor_slot_model  # noqa: E402,F401
from app.models import doctor_weekly_slot as _weekly_slot_model  # noqa: E402,F401
from tests.db_helpers import approve_doctor_row  # noqa: E402

pytestmark = pytest.mark.e2e


@pytest.fixture()
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    testing_session = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    app = FastAPI()
    app.include_router(identity_router)
    app.include_router(schedule_router)
    app.state.session_factory = testing_session

    def override_get_db():
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(bind=engine)


def future_date(days: int = 10) -> str:
    return str(date.today() + timedelta(days=days))


def register_doctor(client: TestClient) -> dict:
    response = client.post(
        "/api/doctors/register",
        json={
            "name": "Dr Range",
            "email": "dr-range@example.com",
            "password": "secret123",
            "specialization": "General Physician",
            "clinic": "Cuure Clinic",
            "available_from": "09:00",
            "available_to": "12:00",
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    approve_doctor_row(client.app.state.session_factory, body["id"])
    return body


def test_add_day_range_creates_stepped_slots(client: TestClient):
    doctor = register_doctor(client)
    visit_date = future_date()

    res = client.post(
        f"/api/doctors/{doctor['id']}/schedule/day/range",
        json={"date": visit_date, "from_time": "2:00 PM", "to_time": "4:00 PM", "step_minutes": 30},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert res.status_code == 200, res.text
    times = [s["time"] for s in res.json()]
    assert times == ["02:00 PM", "02:30 PM", "03:00 PM", "03:30 PM"]
    assert all(s["status"] == "available" for s in res.json())


def test_add_day_range_skips_weekly_template_times(client: TestClient):
    doctor = register_doctor(client)
    visit_date = future_date()

    # 09:00/10:00/11:00 AM already exist from the available_from/available_to seed.
    res = client.post(
        f"/api/doctors/{doctor['id']}/schedule/day/range",
        json={"date": visit_date, "from_time": "9:00 AM", "to_time": "12:00 PM", "step_minutes": 60},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert res.status_code == 200, res.text
    times = [s["time"] for s in res.json()]
    assert times == ["09:00 AM", "10:00 AM", "11:00 AM"]
    assert all(s["source"] == "weekly" for s in res.json())

    day = client.get(
        f"/api/doctors/{doctor['id']}/schedule/day",
        params={"date": visit_date},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    custom_rows = [s for s in day.json()["slots"] if s["source"] == "custom"]
    assert custom_rows == [], "weekly-covered times should not create duplicate custom rows"


def test_add_day_range_rejects_past_date(client: TestClient):
    doctor = register_doctor(client)
    past_date = str(date.today() - timedelta(days=1))

    res = client.post(
        f"/api/doctors/{doctor['id']}/schedule/day/range",
        json={"date": past_date, "from_time": "2:00 PM", "to_time": "4:00 PM"},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert res.status_code == 400, res.text


def test_add_day_range_rejects_end_before_start(client: TestClient):
    doctor = register_doctor(client)
    visit_date = future_date()

    res = client.post(
        f"/api/doctors/{doctor['id']}/schedule/day/range",
        json={"date": visit_date, "from_time": "4:00 PM", "to_time": "2:00 PM"},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert res.status_code == 400, res.text


def test_add_day_range_is_idempotent_for_custom_slots(client: TestClient):
    doctor = register_doctor(client)
    visit_date = future_date()

    first = client.post(
        f"/api/doctors/{doctor['id']}/schedule/day/range",
        json={"date": visit_date, "from_time": "2:00 PM", "to_time": "3:00 PM", "step_minutes": 30},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert first.status_code == 200, first.text

    second = client.post(
        f"/api/doctors/{doctor['id']}/schedule/day/range",
        json={"date": visit_date, "from_time": "2:00 PM", "to_time": "3:00 PM", "step_minutes": 30},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert second.status_code == 200, second.text
    assert [s["time"] for s in second.json()] == ["02:00 PM", "02:30 PM"]

    day = client.get(
        f"/api/doctors/{doctor['id']}/schedule/day",
        params={"date": visit_date},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    matching = [s for s in day.json()["slots"] if s["time"] in ("02:00 PM", "02:30 PM")]
    assert len(matching) == 2, "range add must not create duplicate rows when called twice"


def test_night_group_bucket(client: TestClient):
    doctor = register_doctor(client)
    visit_date = future_date()

    res = client.post(
        f"/api/doctors/{doctor['id']}/schedule/day/range",
        json={"date": visit_date, "from_time": "10:00 PM", "to_time": "11:59 PM", "step_minutes": 30},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert res.status_code == 200, res.text
    groups = {s["group"] for s in res.json()}
    assert groups == {"Night"}


def _day_times(client: TestClient, doctor: dict, visit_date: str) -> list[str]:
    day = client.get(
        f"/api/doctors/{doctor['id']}/schedule/day",
        params={"date": visit_date},
        headers={"Authorization": f"Bearer {doctor['access_token']}"},
    )
    assert day.status_code == 200, day.text
    return [s["time"] for s in day.json()["slots"]]


def test_add_day_range_replace_swaps_day_hours(client: TestClient):
    doctor = register_doctor(client)
    visit_date = future_date()
    headers = {"Authorization": f"Bearer {doctor['access_token']}"}
    url = f"/api/doctors/{doctor['id']}/schedule/day/range"

    # Weekly template gives 09:00-11:00 AM; replace with an afternoon block.
    res = client.post(
        url,
        json={"date": visit_date, "from_time": "2:00 PM", "to_time": "4:00 PM", "replace": True},
        headers=headers,
    )
    assert res.status_code == 200, res.text
    assert _day_times(client, doctor, visit_date) == ["02:00 PM", "02:30 PM", "03:00 PM", "03:30 PM"]

    # Switching to a block that overlaps the weekly template restores it and drops the afternoon.
    res = client.post(
        url,
        json={"date": visit_date, "from_time": "9:00 AM", "to_time": "11:00 AM", "step_minutes": 60, "replace": True},
        headers=headers,
    )
    assert res.status_code == 200, res.text
    assert _day_times(client, doctor, visit_date) == ["09:00 AM", "10:00 AM"]

    # Other weeks keep the template untouched.
    other_week = str(date.today() + timedelta(days=17))
    assert _day_times(client, doctor, other_week) == ["09:00 AM", "10:00 AM", "11:00 AM"]
