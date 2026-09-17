"""Create demo login accounts for patient, doctor, nurse, and caretaker.

Usage (from backend/):
  .venv/bin/python seed_demo_accounts.py
"""

from __future__ import annotations

from datetime import time
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.logging_config import get_logger, setup_logging
from app.core.security import hash_password
from app.db.database import SessionLocal, Base, engine
from app.models.doctor import Doctor
from app.models.nurse import Nurse
from app.models.patient import Patient

# Ensure nurse_bookings mapper is loaded
import app.models.nurse  # noqa: F401

DEMO_PASSWORD = "Test@123"

# Default demo map center: Bengaluru (Indiranagar)
DEMO_CENTER = {"lat": 12.9784, "lng": 77.6408, "label": "Indiranagar, Bengaluru"}

DEMO_ACCOUNTS = {
    "patient": {
        "name": "Demo Patient",
        "email": "patient.demo@cuure.health",
        "phone": "9876543210",
    },
    "doctor": {
        "id": "doc-demo",
        "name": "Dr Demo",
        "email": "doctor.demo@cuure.health",
        "specialization": "General Physician",
        "qualification": "MBBS, MD",
        "clinic": "Cuure Demo Clinic",
        "initials": "DD",
        "fee": 500,
        "latitude": 12.9716,
        "longitude": 77.5946,
        "location_label": "MG Road, Bengaluru",
        "review_count": 128,
    },
    "nurse": {
        "id": "nurse-demo",
        "name": "Demo Nurse",
        "email": "nurse.demo@cuure.health",
        "role": "Nurse",
        "qualification": "Registered Nurse (BSc Nursing)",
        "clinic": "Cuure Home Care",
        "initials": "DN",
        "fee": 400,
        "latitude": 12.9352,
        "longitude": 77.6245,
        "location_label": "Koramangala, Bengaluru",
        "review_count": 86,
    },
    "caretaker": {
        "id": "care-demo",
        "name": "Demo Caretaker",
        "email": "care.demo@cuure.health",
        "role": "Caretaker",
        "qualification": "Certified Home Care Aide",
        "clinic": "Cuure Home Care",
        "initials": "DC",
        "fee": 350,
        "latitude": 13.0358,
        "longitude": 77.5970,
        "location_label": "Hebbal, Bengaluru",
        "review_count": 54,
    },
}

# Extra nearby providers (no login required) so the discovery list feels populated
EXTRA_NEARBY = [
    {
        "kind": "doctor",
        "id": "doc-nearby-1",
        "name": "Dr Ananya Rao",
        "email": "ananya.rao@cuure.health",
        "specialization": "Cardiologist",
        "qualification": "MBBS, DM Cardiology",
        "clinic": "HeartCare Clinic",
        "initials": "AR",
        "fee": 800,
        "latitude": 12.9850,
        "longitude": 77.6500,
        "location_label": "Indiranagar, Bengaluru",
        "rating": 4.9,
        "review_count": 210,
    },
    {
        "kind": "doctor",
        "id": "doc-nearby-2",
        "name": "Dr Vikram Shah",
        "email": "vikram.shah@cuure.health",
        "specialization": "Orthopedics",
        "qualification": "MBBS, MS Ortho",
        "clinic": "Bone & Joint Centre",
        "initials": "VS",
        "fee": 700,
        "latitude": 12.9600,
        "longitude": 77.5800,
        "location_label": "Jayanagar, Bengaluru",
        "rating": 4.6,
        "review_count": 97,
    },
    {
        "kind": "nurse",
        "id": "nurse-nearby-1",
        "name": "Priya Nair",
        "email": "priya.nair@cuure.health",
        "role": "Nurse",
        "qualification": "GNM, Wound Care Specialist",
        "clinic": "City Home Nursing",
        "initials": "PN",
        "fee": 450,
        "latitude": 12.9900,
        "longitude": 77.6100,
        "location_label": "Ulsoor, Bengaluru",
        "rating": 4.8,
        "review_count": 142,
    },
]


def _upsert_patient(db: Session, logger) -> None:
    data = DEMO_ACCOUNTS["patient"]
    email = data["email"]
    phone = data["phone"]
    row = (
        db.query(Patient)
        .filter((Patient.email == email) | (Patient.phone_no == phone))
        .first()
    )
    if row:
        row.name = data["name"]
        row.email = email
        row.phone_no = phone
        row.password_hash = hash_password(DEMO_PASSWORD)
        row.auth_provider = "password"
        logger.info("Updated patient demo %s", email)
    else:
        db.add(
            Patient(
                name=data["name"],
                email=email,
                age=30,
                phone_no=phone,
                password_hash=hash_password(DEMO_PASSWORD),
                auth_provider="password",
            )
        )
        logger.info("Created patient demo %s", email)


def _apply_geo(row, data: dict) -> None:
    row.latitude = data.get("latitude")
    row.longitude = data.get("longitude")
    row.location_label = data.get("location_label", "")
    row.qualification = data.get("qualification", "")
    if "review_count" in data:
        row.review_count = data["review_count"]


def _upsert_doctor(db: Session, logger) -> None:
    data = DEMO_ACCOUNTS["doctor"]
    email = data["email"]
    row = db.query(Doctor).filter(Doctor.email == email).first()
    if not row:
        row = db.query(Doctor).filter(Doctor.id == data["id"]).first()
    if row:
        row.name = data["name"]
        row.email = email
        row.password_hash = hash_password(DEMO_PASSWORD)
        row.auth_provider = "password"
        row.specialization = data["specialization"]
        row.clinic = data["clinic"]
        _apply_geo(row, data)
        logger.info("Updated doctor demo %s (%s)", email, row.id)
    else:
        row = Doctor(
            id=data["id"],
            name=data["name"],
            email=email,
            password_hash=hash_password(DEMO_PASSWORD),
            auth_provider="password",
            specialization=data["specialization"],
            clinic=data["clinic"],
            initials=data["initials"],
            fee=data["fee"],
            experience_years=5,
            experience_months=0,
            rating=4.8,
            recommendation=95,
            about="Demo doctor account for local testing.",
            available_from=time(9, 0),
            available_to=time(18, 0),
        )
        _apply_geo(row, data)
        db.add(row)
        logger.info("Created doctor demo %s", email)

    # Keep the older test doctor usable too
    legacy = db.query(Doctor).filter(Doctor.email == "doctor.test@cuure.health").first()
    if legacy:
        legacy.password_hash = hash_password(DEMO_PASSWORD)
        legacy.auth_provider = "password"
        if legacy.latitude is None:
            legacy.latitude = 12.9698
            legacy.longitude = 77.7500
            legacy.location_label = "Whitefield, Bengaluru"
            legacy.qualification = legacy.qualification or "MBBS"
            legacy.review_count = legacy.review_count or 40
        logger.info("Reset password for doctor.test@cuure.health")


def _upsert_care(db: Session, key: str, logger) -> None:
    data = DEMO_ACCOUNTS[key]
    email = data["email"]
    row = db.query(Nurse).filter(Nurse.email == email).first()
    if not row:
        row = db.query(Nurse).filter(Nurse.id == data["id"]).first()
    if row:
        row.name = data["name"]
        row.email = email
        row.role = data["role"]
        row.password_hash = hash_password(DEMO_PASSWORD)
        row.auth_provider = "password"
        row.clinic = data["clinic"]
        _apply_geo(row, data)
        logger.info("Updated %s demo %s (%s)", data["role"], email, row.id)
    else:
        row = Nurse(
            id=data["id"],
            name=data["name"],
            email=email,
            password_hash=hash_password(DEMO_PASSWORD),
            auth_provider="password",
            role=data["role"],
            clinic=data["clinic"],
            initials=data["initials"],
            fee=data["fee"],
            experience_years=4,
            experience_months=0,
            rating=4.7,
            recommendation=92,
            about=f"Demo {data['role'].lower()} account for local testing.",
            available_from=time(8, 0),
            available_to=time(20, 0),
        )
        _apply_geo(row, data)
        db.add(row)
        logger.info("Created %s demo %s", data["role"], email)


def _seed_extra_nearby(db: Session, logger) -> None:
    for item in EXTRA_NEARBY:
        if item["kind"] == "doctor":
            row = db.query(Doctor).filter(Doctor.id == item["id"]).first()
            if not row:
                row = Doctor(
                    id=item["id"],
                    name=item["name"],
                    email=item["email"],
                    specialization=item["specialization"],
                    clinic=item["clinic"],
                    initials=item["initials"],
                    fee=item["fee"],
                    rating=item["rating"],
                    experience_years=8,
                    experience_months=0,
                    recommendation=90,
                    about="Nearby demo doctor for location discovery.",
                    available_from=time(9, 0),
                    available_to=time(17, 30),
                )
                db.add(row)
                logger.info("Created nearby doctor %s", item["id"])
            _apply_geo(row, item)
            row.rating = item["rating"]
        else:
            row = db.query(Nurse).filter(Nurse.id == item["id"]).first()
            if not row:
                row = Nurse(
                    id=item["id"],
                    name=item["name"],
                    email=item["email"],
                    role=item["role"],
                    clinic=item["clinic"],
                    initials=item["initials"],
                    fee=item["fee"],
                    rating=item["rating"],
                    experience_years=6,
                    experience_months=0,
                    recommendation=88,
                    about="Nearby demo nurse for location discovery.",
                    available_from=time(8, 0),
                    available_to=time(20, 0),
                )
                db.add(row)
                logger.info("Created nearby nurse %s", item["id"])
            _apply_geo(row, item)
            row.rating = item["rating"]


def seed_demo_accounts(db: Session) -> None:
    logger = get_logger("seed_demo")
    _upsert_patient(db, logger)
    _upsert_doctor(db, logger)
    _upsert_care(db, "nurse", logger)
    _upsert_care(db, "caretaker", logger)
    _seed_extra_nearby(db, logger)
    db.commit()
    logger.info("Demo accounts ready. Shared password: %s", DEMO_PASSWORD)


def main() -> None:
    setup_logging("INFO")
    Base.metadata.create_all(bind=engine)
    # Ensure nurses.password_hash exists on older DBs
    from sqlalchemy import inspect, text

    with engine.begin() as conn:
        insp = inspect(conn)
        if "nurses" in insp.get_table_names():
            cols = {c["name"] for c in insp.get_columns("nurses")}
            if "password_hash" not in cols:
                conn.execute(text("ALTER TABLE nurses ADD COLUMN password_hash VARCHAR"))

    db = SessionLocal()
    try:
        seed_demo_accounts(db)
    finally:
        db.close()

    creds_path = Path(__file__).resolve().parent / "DEMO_CREDENTIALS.local"
    creds = f"""# Local demo login credentials — do not commit (gitignored).
# Regenerated by: .venv/bin/python seed_demo_accounts.py

Shared password (patient / doctor / nurse / caretaker): {DEMO_PASSWORD}

Patient
  email: {DEMO_ACCOUNTS["patient"]["email"]}
  phone: {DEMO_ACCOUNTS["patient"]["phone"]}

Doctor
  email: {DEMO_ACCOUNTS["doctor"]["email"]}

Nurse
  email: {DEMO_ACCOUNTS["nurse"]["email"]}

Caretaker
  email: {DEMO_ACCOUNTS["caretaker"]["email"]}

Doctor (alt)
  email: doctor.test@cuure.health

Admin portal (admin-web)
  username: Nikhil
  username: Sushmitha
  password: Admin@123
"""
    creds_path.write_text(creds)
    print(creds)
    print(f"Wrote {creds_path}\n")


if __name__ == "__main__":
    main()
