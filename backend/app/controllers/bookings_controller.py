from datetime import datetime
from typing import List
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..db.database import get_db
from ..models.doctor import Doctor
from ..models.AppointmentRequest import AppointmentRequest
from ..schemas.Appointment import AppointmentRequestCreate, AppointmentRequestOut
from ..services.mailer import send_booking_confirmation_emails

router = APIRouter(prefix="/api", tags=["bookings"])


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
    """Direct booking endpoint with doctor-availability validation."""
    doctor = db.get(Doctor, payload.doctor_id)
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    if not _slot_within_doctor_availability(doctor, payload.slot):
        raise HTTPException(status_code=400, detail="Doctor not available at this time")

    if not _slot_is_free(db, payload.doctor_id, payload.date, payload.slot):
        raise HTTPException(status_code=409, detail="This slot is already booked")

    booking = AppointmentRequest(
        doctor_id=payload.doctor_id,
        patient_name=payload.patient_name.strip(),
        patient_phone=payload.patient_phone.strip(),
        patient_email=payload.patient_email.strip(),
        date=payload.date,
        slot=payload.slot,
        mode=payload.mode,
        status="confirmed",
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    background_tasks.add_task(
        send_booking_confirmation_emails,
        doctor_email=(doctor.email or "").strip(),
        doctor_name=doctor.name,
        patient_email=payload.patient_email.strip(),
        patient_name=payload.patient_name.strip(),
        date=str(payload.date),
        slot=payload.slot,
        mode=payload.mode,
    )
    return booking
    return booking


@router.get("/bookings/doctor/{doctor_id}", response_model=List[AppointmentRequestOut])
def list_bookings_for_doctor(doctor_id: str, db: Session = Depends(get_db)):
    """Dedicated endpoint for doctor's booking list."""
    if not db.get(Doctor, doctor_id):
        raise HTTPException(status_code=404, detail="Doctor not found")
    return (
        db.query(AppointmentRequest)
        .filter(AppointmentRequest.doctor_id == doctor_id)
        .order_by(AppointmentRequest.created_at.desc())
        .all()
    )
