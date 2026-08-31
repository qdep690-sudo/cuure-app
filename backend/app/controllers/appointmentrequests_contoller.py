from datetime import date as date_cls, datetime
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.timeutils import ensure_not_past_date
from ..db.database import get_db
from ..models.models import AppointmentRequest, Doctor
from ..schema.schemas import (
    AppointmentRequestCreate,
    AppointmentRequestOut,
    AvailabilityCheck,
)

router = APIRouter(prefix="/api", tags=["appointment-requests"])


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


def _slot_is_free(db: Session, doctor_id: str, d: date_cls, slot: str) -> bool:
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


@router.get("/appointment-requests/availability", response_model=AvailabilityCheck)
def check_availability(
    doctor_id: str = Query(...),
    date: date_cls = Query(...),
    slot: str = Query(...),
    db: Session = Depends(get_db),
):
    """Quick check a slot is still free."""
    if not db.get(Doctor, doctor_id):
        raise HTTPException(status_code=404, detail="Doctor not found")
    return AvailabilityCheck(
        doctor_id=doctor_id,
        date=date,
        slot=slot,
        available=_slot_is_free(db, doctor_id, date, slot),
    )


@router.post(
    "/appointment-requests",
    response_model=AppointmentRequestOut,
    status_code=status.HTTP_201_CREATED,
)
def create_appointment_request(
    payload: AppointmentRequestCreate,
    db: Session = Depends(get_db),
):
    """
    Flow:
      1. Validate doctor exists.
      2. Check the slot is still free.
      3. Create a 'pending' appointment request (this is what the doctor will see as a notification).
    """
    doctor = db.get(Doctor, payload.doctor_id)
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    ensure_not_past_date(payload.date)

    if not _slot_within_doctor_availability(doctor, payload.slot):
        raise HTTPException(status_code=400, detail="Doctor not available at this time")

    if not _slot_is_free(db, payload.doctor_id, payload.date, payload.slot):
        raise HTTPException(
            status_code=409,
            detail="This slot is no longer available. Please pick another one.",
        )

    req = AppointmentRequest(
        doctor_id=payload.doctor_id,
        patient_name=payload.patient_name.strip(),
        patient_phone=payload.patient_phone.strip(),
        patient_email=payload.patient_email.strip(),
        date=payload.date,
        slot=payload.slot,
        mode=payload.mode,
        symptoms=(getattr(payload, "symptoms", None) or "").strip(),
        status="confirmed",
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return req


@router.get(
    "/appointment-requests/doctor/{doctor_id}",
    response_model=List[AppointmentRequestOut],
)
def list_requests_for_doctor(doctor_id: str, db: Session = Depends(get_db)):
    """The doctor's notification feed."""
    if not db.get(Doctor, doctor_id):
        raise HTTPException(status_code=404, detail="Doctor not found")
    return (
        db.query(AppointmentRequest)
        .filter(AppointmentRequest.doctor_id == doctor_id)
        .order_by(AppointmentRequest.created_at.desc())
        .all()
    )