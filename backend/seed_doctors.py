from __future__ import annotations

from datetime import date, timedelta, time
from sqlalchemy.orm import Session

from app.db.database import SessionLocal
from app.models.doctor import Doctor
from app.models.doctor_slot import DoctorSlot
from app.models.nurse import Nurse


# ---------------- Helper ----------------

def parse_time(t: str) -> time:
    h, m = map(int, t.split(":"))
    return time(h, m)


def _upcoming_key(d: date) -> str:
    return d.isoformat()


# ---------------- Seed Doctors ----------------

def seed(db: Session) -> None:
    today = date.today()
    d0 = today
    d1 = today + timedelta(days=1)
    d2 = today + timedelta(days=2)

    doctors = [
        {
            "id": "doc-1",
            "name": "Dr Shreyas",
            "specialization": "General Physician",
            "rating": 4.8,
            "fee": 500,
            "clinic": "Care Clinic",
            "initials": "DS",
            "email": "udbhavinm@gmail.com",
            "available_from": "09:00",
            "available_to": "19:00",
            "recommendation": 96,
            "experience_years": 4,
            "experience_months": 6,
            "about": "General Physician focused on preventive care.",
            "resume_image": "https://via.placeholder.com/300x400",
            "certificate_image": "https://via.placeholder.com/300x200",
            "service_areas": '["mysuru-city-center", "mandi-mohalla", "vijayanagar", "vidyaranyapuram"]',
            "latitude": 12.2958,
            "longitude": 76.6394,
            "location_label": "Mysuru City Center",
        },
        {
            "id": "doc-2",
            "name": "Dr Rohit",
            "specialization": "Dermatologist",
            "rating": 4.6,
            "fee": 600,
            "clinic": "Care Clinic",
            "initials": "RO",
            "email": "rohit@careclinic.com",
            "available_from": "10:00",
            "available_to": "17:00",
            "recommendation": 92,
            "experience_years": 2,
            "experience_months": 6,
            "about": "Dermatologist specializing in acne.",
            "resume_image": "https://via.placeholder.com/300x400",
            "certificate_image": "https://via.placeholder.com/300x200",
            "service_areas": '["vijayanagar", "jp-nagar", "dattagalli", "kuvempu-nagar"]',
            "latitude": 12.3016,
            "longitude": 76.6421,
            "location_label": "Vijayanagar",
        },
        {
            "id": "doc-3",
            "name": "Dr Bharath",
            "specialization": "Dermatologist",
            "rating": 4.6,
            "fee": 400,
            "clinic": "Care Clinic",
            "initials": "BH",
            "email": "bharath@careclinic.com",
            "available_from": "07:00",
            "available_to": "13:00",
            "recommendation": 94,
            "experience_years": 10,
            "experience_months": 0,
            "about": "Senior dermatologist.",
            "resume_image": "https://via.placeholder.com/300x400",
            "certificate_image": "https://via.placeholder.com/300x200",
            "service_areas": '["mandi-mohalla", "kuvempu-nagar", "siddhartha-layout", "jayalakshmipuram"]',
            "latitude": 12.2954,
            "longitude": 76.6340,
            "location_label": "Mandi Mohalla",
        },
        {
            "id": "doc-4",
            "name": "Dr Chandrashekar",
            "specialization": "Cardiologist",
            "rating": 4.6,
            "fee": 800,
            "clinic": "HeartWell",
            "initials": "CH",
            "email": "chandra@heartwell.com",
            "available_from": "12:00",
            "available_to": "20:00",
            "recommendation": 95,
            "experience_years": 8,
            "experience_months": 6,
            "about": "Cardiologist experienced in heart care.",
            "resume_image": "https://via.placeholder.com/300x400",
            "certificate_image": "https://via.placeholder.com/300x200",
            "service_areas": '["mysuru-city-center", "saraswathipuram", "hebbal", "bannur-road"]',
            "latitude": 12.2750,
            "longitude": 76.6150,
            "location_label": "Saraswathipuram",
        },
        {
            "id": "doc-5",
            "name": "Dr Soujanya",
            "specialization": "General Physician",
            "rating": 4.6,
            "fee": 800,
            "clinic": "Care Clinic",
            "initials": "SO",
            "email": "soujanya@careclinic.com",
            "available_from": "09:00",
            "available_to": "15:00",
            "recommendation": 93,
            "experience_years": 10,
            "experience_months": 6,
            "about": "General Physician with focus on wellness.",
            "resume_image": "https://via.placeholder.com/300x400",
            "certificate_image": "https://via.placeholder.com/300x200",
            "service_areas": '["jayalakshmipuram", "saraswathipuram", "bogadi", "hootagalli"]',
            "latitude": 12.2800,
            "longitude": 76.6200,
            "location_label": "Jayalakshmipuram",
        },
        {
            "id": "doc-6",
            "name": "Dr Neha Naidu",
            "specialization": "General Physician",
            "rating": 4.6,
            "fee": 700,
            "clinic": "Care Clinic",
            "initials": "NN",
            "email": "neha@careclinic.com",
            "available_from": "08:00",
            "available_to": "18:00",
            "recommendation": 90,
            "experience_years": 12,
            "experience_months": 6,
            "about": "Experienced General Physician with expertise in preventive medicine.",
            "resume_image": "https://via.placeholder.com/300x400",
            "certificate_image": "https://via.placeholder.com/300x200",
            "service_areas": '["vidyaranyapuram", "bogadi", "hebbal-industrial-area", "dattagalli"]',
            "latitude": 12.3050,
            "longitude": 76.6450,
            "location_label": "Vidyaranyapuram",
        },
        {
            "id": "doc-7",
            "name": "Dr Hemanth",
            "specialization": "General Physician",
            "rating": 4.6,
            "fee": 500,
            "clinic": "Care Clinic",
            "initials": "HM",
            "email": "hemanth@careclinic.com",
            "available_from": "09:00",
            "available_to": "17:00",
            "recommendation": 91,
            "experience_years": 8,
            "experience_months": 6,
            "about": "General Physician specializing in family medicine.",
            "resume_image": "https://via.placeholder.com/300x400",
            "certificate_image": "https://via.placeholder.com/300x200",
            "service_areas": '["jp-nagar", "hebbal", "hootagalli", "mysuru-city-center"]',
            "latitude": 12.3100,
            "longitude": 76.6500,
            "location_label": "JP Nagar",
        },
        {
            "id": "doc-8",
            "name": "Dr Anudeep",
            "specialization": "General Physician",
            "rating": 4.6,
            "fee": 600,
            "clinic": "Care Clinic",
            "initials": "AD",
            "email": "anudeep@careclinic.com",
            "available_from": "10:00",
            "available_to": "18:00",
            "recommendation": 89,
            "experience_years": 6,
            "experience_months": 6,
            "about": "General Physician with focus on patient education.",
            "resume_image": "https://via.placeholder.com/300x400",
            "certificate_image": "https://via.placeholder.com/300x200",
            "service_areas": '["bannur-road", "hebbal-industrial-area", "vijayanagar", "siddhartha-layout"]',
            "latitude": 12.2650,
            "longitude": 76.6000,
            "location_label": "Bannur Road",
        },
    ]

    for payload in doctors:
        # convert time strings → time objects
        payload["available_from"] = parse_time(payload["available_from"])
        payload["available_to"] = parse_time(payload["available_to"])

        existing = db.query(Doctor).filter(Doctor.id == payload["id"]).first()

        if existing:
            for k, v in payload.items():
                setattr(existing, k, v)
        else:
            db.add(Doctor(**payload))

    # Backfill certificate links for already-existing doctors from older seed runs.
    all_doctors = db.query(Doctor).all()
    for doc in all_doctors:
        if not (doc.certificate_image or "").strip():
            doc.certificate_image = "https://via.placeholder.com/300x200?text=Certificate"
        if not (doc.resume_image or "").strip():
            doc.resume_image = "https://via.placeholder.com/300x400?text=Resume"

    # ---------------- Seed Slots ----------------

    slots = [
        ("doc-1", d0, "09:00 AM", "available", "Morning"),
        ("doc-1", d0, "02:00 PM", "available", "Afternoon"),
        ("doc-1", d1, "10:00 AM", "available", "Morning"),
        ("doc-2", d0, "08:30 AM", "available", "Morning"),
        ("doc-2", d2, "05:30 PM", "available", "Evening"),
        ("doc-3", d0, "08:30 AM", "available", "Morning"),
    ]

    for doctor_id, slot_date, time_label, status, group in slots:
        slot_id = f"{doctor_id}:{_upcoming_key(slot_date)}:{time_label}"

        existing = db.query(DoctorSlot).filter(DoctorSlot.id == slot_id).first()

        if existing:
            existing.date = slot_date
            existing.time = time_label
            existing.status = status
            existing.group = group
        else:
            db.add(
                DoctorSlot(
                    id=slot_id,
                    doctor_id=doctor_id,
                    date=slot_date,
                    time=time_label,
                    status=status,
                    group=group,
                )
            )

    db.commit()


def seed_nurses(db: Session) -> None:
    nurses = [
        {
            "id": "nurse-1",
            "name": "Ananya Reddy",
            "role": "Nurse",
            "rating": 4.9,
            "fee": 450,
            "clinic": "Cuure Home Care",
            "initials": "AR",
            "email": "ananya.nurse@cuure.health",
            "available_from": "08:00",
            "available_to": "18:00",
            "recommendation": 97,
            "experience_years": 6,
            "experience_months": 0,
            "about": "Registered nurse for post-op care, wound dressing, and injections at home.",
        },
        {
            "id": "nurse-2",
            "name": "Priya Sharma",
            "role": "Nurse",
            "rating": 4.7,
            "fee": 400,
            "clinic": "Cuure Home Care",
            "initials": "PS",
            "email": "priya.nurse@cuure.health",
            "available_from": "09:00",
            "available_to": "17:00",
            "recommendation": 94,
            "experience_years": 4,
            "experience_months": 3,
            "about": "Skilled in elderly care, vitals monitoring, and IV therapy.",
        },
        {
            "id": "care-1",
            "name": "Ravi Kumar",
            "role": "Caretaker",
            "rating": 4.8,
            "fee": 350,
            "clinic": "Cuure Home Care",
            "initials": "RK",
            "email": "ravi.care@cuure.health",
            "available_from": "07:00",
            "available_to": "19:00",
            "recommendation": 95,
            "experience_years": 5,
            "experience_months": 0,
            "about": "Trusted caretaker for daily living support, mobility help, and companionship.",
        },
        {
            "id": "care-2",
            "name": "Lakshmi Devi",
            "role": "Caretaker",
            "rating": 4.6,
            "fee": 320,
            "clinic": "Cuure Home Care",
            "initials": "LD",
            "email": "lakshmi.care@cuure.health",
            "available_from": "08:00",
            "available_to": "16:00",
            "recommendation": 91,
            "experience_years": 3,
            "experience_months": 6,
            "about": "Compassionate caretaker specializing in senior care and meal assistance.",
        },
    ]

    for data in nurses:
        existing = db.get(Nurse, data["id"])
        payload = {
            **data,
            "available_from": parse_time(data["available_from"]),
            "available_to": parse_time(data["available_to"]),
        }
        if existing:
            for k, v in payload.items():
                if k != "id":
                    setattr(existing, k, v)
        else:
            db.add(Nurse(**payload))

    db.commit()


# ---------------- Run ----------------

def main() -> None:
    from app.core.logging_config import setup_logging, get_logger

    setup_logging("INFO")
    logger = get_logger("seed")
    logger.info("Starting database seed...")
    db = SessionLocal()
    try:
        seed(db)
        seed_nurses(db)
        logger.info("Seed complete: doctors + nurses + slots inserted")
    except Exception:
        logger.exception("Seed failed")
        raise
    finally:
        db.close()
        logger.info("Seed session closed")


if __name__ == "__main__":
    main()
