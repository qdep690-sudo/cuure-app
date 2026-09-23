from datetime import date as date_cls, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.doctor_verification import is_approved
from app.core.logging_config import get_logger
from app.services.service_areas import deserialize_service_areas
from ..db.database import get_db
from ..models.doctor import Doctor
from ..models.AppointmentRequest import AppointmentRequest
from ..schemas.doctor import DoctorsResponse
from ..schemas.Appointment import AvailableSlotsResponse

router = APIRouter(prefix="/api", tags=["doctors"])
logger = get_logger("doctors")


@router.get("/doctors", response_model=DoctorsResponse)
def list_doctors(
    date: Optional[str] = Query(None),
    mode: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    logger.info("Listing doctors (date=%s, mode=%s)", date, mode)
    rows = db.query(Doctor).order_by(Doctor.name.asc()).all()
    rows = [d for d in rows if is_approved(d)]

    def map_doctor(d: Doctor):
        years = int(d.experience_years)
        months = d.experience_months or 0

        if isinstance(d.experience_years, float):
            fractional = d.experience_years - years
            months = int(fractional * 12)

        return {
            "id": d.id,
            "name": d.name,
            "specialization": d.specialization,
            "rating": d.rating,
            "fee": d.fee,
            "clinic": d.clinic,
            "initials": d.initials,
            "email": d.email,
            "available_from": d.available_from,
            "available_to": d.available_to,
            "recommendation": d.recommendation,
            "photo": d.photo,
            "resume_image": d.resume_image,
            "certificate_image": d.certificate_image,
            "about": d.about,
            "service_areas": deserialize_service_areas(getattr(d, "service_areas", None)),
            "experience": {
                "years": years,
                "months": months,
            },
        }

    doctors = [map_doctor(d) for d in rows]
    logger.info("Returning %s doctors", len(doctors))
    return {"doctors": doctors}


@router.get("/doctors/{doctor_id}/available-slots", response_model=AvailableSlotsResponse)
def get_available_slots(
    doctor_id: str,
    date: date_cls = Query(...),
    exclude_booking_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    logger.info(
        "Fetching slots doctor_id=%s date=%s exclude=%s",
        doctor_id,
        date,
        exclude_booking_id,
    )
    doctor = db.get(Doctor, doctor_id)

    if not doctor:
        logger.warning("Doctor not found: %s", doctor_id)
        raise HTTPException(status_code=404, detail="Doctor not found")

    if not is_approved(doctor):
        logger.warning(
            "Doctor %s (%s) is not approved yet (status=%s); refusing to list slots",
            doctor_id,
            doctor.name,
            getattr(doctor, "verification_status", None),
        )
        raise HTTPException(status_code=404, detail="Doctor not found")

    if not doctor.available_from or not doctor.available_to:
        logger.warning(
            "Doctor %s (%s) has no availability window configured (from=%s, to=%s); returning no slots",
            doctor_id,
            doctor.name,
            doctor.available_from,
            doctor.available_to,
        )
        return {"doctor_id": doctor_id, "date": date, "slots": []}

    booked_q = db.query(AppointmentRequest).filter(
        AppointmentRequest.doctor_id == doctor_id,
        AppointmentRequest.date == date,
        AppointmentRequest.status != "cancelled",
    )
    if exclude_booking_id is not None:
        booked_q = booked_q.filter(AppointmentRequest.id != exclude_booking_id)
    booked_slots = {row.slot for row in booked_q.all()}

    start_dt = datetime.combine(date, doctor.available_from)
    end_dt = datetime.combine(date, doctor.available_to)

    slots = []
    current = start_dt

    while current < end_dt:
        slot_label = current.strftime("%I:%M %p")
        if slot_label not in booked_slots:
            slots.append(slot_label)
        current += timedelta(hours=1)

    logger.info(
        "Slots for %s on %s: %s free (%s booked)",
        doctor_id,
        date,
        len(slots),
        len(booked_slots),
    )
    return {
        "doctor_id": doctor_id,
        "date": date,
        "slots": slots,
    }
