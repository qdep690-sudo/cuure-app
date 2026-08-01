from datetime import datetime
from typing import List

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from ..db.database import get_db
from ..models.doctor import Doctor
from ..models.AppointmentRequest import AppointmentRequest
from ..schemas.Appointment import AppointmentRequestCreate, AppointmentRequestOut
from ..services.mailer import send_booking_confirmation_emails

router = APIRouter(prefix="/api", tags=["bookings"])
logger = get_logger("bookings")


def _parse_slot_label(slot: str):
    try:
        return datetime.strptime(slot.strip().upper(), "%I:%M %p").time()
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid slot format. Expected format like '10:00 AM'.",
        )


def _slot_within_doctor_availability(doctor: Doctor, slot: str) -> bool:
    slot_time = _parse_slot_label(slot)
    return doctor.available_from <= slot_time < doctor.available_to


def _slot_is_free(db: Session, doctor_id: str, d, slot: str) -> bool:
    existing = (
        db.query(AppointmentRequest)
        .filter(
            AppointmentRequest.doctor_id == doctor_id,
            AppointmentRequest.date == d,
            AppointmentRequest.slot == slot,
            AppointmentRequest.status != "cancelled",
        )
        .first()
    )
    return existing is None


@router.post(
    "/bookings",
    response_model=AppointmentRequestOut,
    status_code=status.HTTP_201_CREATED,
)
def create_booking(
    payload: AppointmentRequestCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    logger.info(
        "Create booking doctor=%s date=%s slot=%s mode=%s patient=%s",
        payload.doctor_id,
        payload.date,
        payload.slot,
        payload.mode,
        payload.patient_email,
    )

    doctor = db.get(Doctor, payload.doctor_id)
    if not doctor:
        logger.warning("Booking failed — doctor not found: %s", payload.doctor_id)
        raise HTTPException(status_code=404, detail="Doctor not found")

    if not _slot_within_doctor_availability(doctor, payload.slot):
        logger.warning(
            "Booking failed — slot outside availability doctor=%s slot=%s",
            payload.doctor_id,
            payload.slot,
        )
        raise HTTPException(status_code=400, detail="Doctor not available at this time")

    if not _slot_is_free(db, payload.doctor_id, payload.date, payload.slot):
        logger.warning(
            "Booking failed — slot already taken doctor=%s date=%s slot=%s",
            payload.doctor_id,
            payload.date,
            payload.slot,
        )
        raise HTTPException(status_code=409, detail="This slot is already booked")

    patient_email = payload.patient_email.strip()
    if not patient_email:
        logger.warning("Booking failed — missing patient email")
        raise HTTPException(status_code=400, detail="Patient email is required for confirmation")

    booking = AppointmentRequest(
        doctor_id=payload.doctor_id,
        patient_name=payload.patient_name.strip(),
        patient_phone=payload.patient_phone.strip(),
        patient_email=patient_email,
        date=payload.date,
        slot=payload.slot,
        mode=payload.mode,
        symptoms=(payload.symptoms or "").strip(),
        status="confirmed",
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)

    symptoms = (payload.symptoms or "").strip()
    mode_label = payload.mode + (f" · Symptoms: {symptoms}" if symptoms else "")
    logger.info("Booking created id=%s — queueing confirmation emails", booking.id)
    background_tasks.add_task(
        send_booking_confirmation_emails,
        doctor_email=(doctor.email or "").strip(),
        doctor_name=doctor.name,
        patient_email=patient_email,
        patient_name=payload.patient_name.strip(),
        date=str(payload.date),
        slot=payload.slot,
        mode=mode_label,
    )
    return booking


@router.get("/bookings/doctor/{doctor_id}", response_model=List[AppointmentRequestOut])
def list_bookings_for_doctor(doctor_id: str, db: Session = Depends(get_db)):
    logger.info("Listing bookings for doctor=%s", doctor_id)
    if not db.get(Doctor, doctor_id):
        logger.warning("Doctor not found: %s", doctor_id)
        raise HTTPException(status_code=404, detail="Doctor not found")
    rows = (
        db.query(AppointmentRequest)
        .filter(AppointmentRequest.doctor_id == doctor_id)
        .order_by(AppointmentRequest.created_at.desc())
        .all()
    )
    logger.info("Found %s bookings for doctor=%s", len(rows), doctor_id)
    return rows
