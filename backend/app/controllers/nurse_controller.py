from datetime import date as date_cls, datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.auth import ADMIN_ROLE, PATIENT_ROLE, CARE_ROLE, CurrentProvider, get_current_provider, get_optional_current_admin, get_optional_current_provider, require_provider_self
from app.core.logging_config import get_logger
from app.core.timeutils import ensure_not_past_date
from app.db.database import get_db
from app.models.nurse import Nurse
from app.models.patient import Patient
from app.models.nurse_booking import NurseBooking
from app.schemas.nurse import (
    NursesResponse,
    NurseBookingCreate,
    NurseBookingOut,
    NurseAvailableSlotsResponse,
)
from app.services.mailer import send_booking_confirmation_emails

router = APIRouter(prefix="/api", tags=["nurses"])
logger = get_logger("nurses")


def _phone_digits(value: str) -> str:
    return "".join(ch for ch in str(value or "") if ch.isdigit())


def _map_nurse(n: Nurse) -> dict:
    years = int(n.experience_years or 0)
    months = n.experience_months or 0
    return {
        "id": n.id,
        "name": n.name,
        "role": n.role,
        "rating": n.rating,
        "fee": n.fee,
        "clinic": n.clinic,
        "initials": n.initials,
        "email": n.email,
        "available_from": n.available_from,
        "available_to": n.available_to,
        "recommendation": n.recommendation,
        "photo": n.photo,
        "about": n.about,
        "experience": {"years": years, "months": months},
    }


def _parse_slot_label(slot: str):
    try:
        return datetime.strptime(slot.strip().upper(), "%I:%M %p").time()
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid slot format. Expected format like '10:00 AM'.",
        )


@router.get("/nurses", response_model=NursesResponse)
def list_nurses(
    role: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    logger.info("Listing nurses (role=%s)", role)
    q = (
    db.query(Nurse)
    .filter(Nurse.verification_status == "approved")
    .order_by(Nurse.name.asc())
)
    if role:
        q = q.filter(Nurse.role == role)
    rows = q.all()
    nurses = [_map_nurse(n) for n in rows]
    logger.info("Returning %s nurses", len(nurses))
    return {"nurses": nurses}


@router.get("/nurses/{nurse_id}/available-slots", response_model=NurseAvailableSlotsResponse)
def get_nurse_available_slots(
    nurse_id: str,
    date: date_cls = Query(...),
    db: Session = Depends(get_db),
):
    logger.info("Fetching nurse slots nurse_id=%s date=%s", nurse_id, date)
    nurse = db.get(Nurse, nurse_id)
    if not nurse:
        raise HTTPException(status_code=404, detail="Nurse not found")
    if (nurse.verification_status or "pending").strip().lower() != "approved":
        raise HTTPException(status_code=404, detail="Nurse not found")
    if not nurse.available_from or not nurse.available_to:
        raise HTTPException(status_code=400, detail="Nurse availability not configured")

    booked_slots = {
        row.slot
        for row in db.query(NurseBooking)
        .filter(
            NurseBooking.nurse_id == nurse_id,
            NurseBooking.date == date,
            NurseBooking.status != "cancelled",
        )
        .all()
    }

    start_dt = datetime.combine(date, nurse.available_from)
    end_dt = datetime.combine(date, nurse.available_to)
    slots = []
    current = start_dt
    while current < end_dt:
        slot_label = current.strftime("%I:%M %p")
        if slot_label not in booked_slots:
            slots.append(slot_label)
        current += timedelta(hours=1)

    logger.info("Nurse slots for %s on %s: %s free", nurse_id, date, len(slots))
    return {"nurse_id": nurse_id, "date": date, "slots": slots}


@router.post(
    "/nurse-bookings",
    response_model=NurseBookingOut,
    status_code=status.HTTP_201_CREATED,
)
def create_nurse_booking(
    payload: NurseBookingCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current: Optional[CurrentProvider] = Depends(get_optional_current_provider),
):
    logger.info(
        "Create nurse booking nurse=%s date=%s slot=%s mode=%s",
        payload.nurse_id,
        payload.date,
        payload.slot,
        payload.mode,
    )

    nurse = db.get(Nurse, payload.nurse_id)

    if not nurse:
        raise HTTPException(status_code=404, detail="Nurse not found")

    # Only approved nurses and caretakers can receive bookings
    if (nurse.verification_status or "pending").strip().lower() != "approved":
        raise HTTPException(
            status_code=403,
            detail="This nurse is not approved to receive bookings",
        )

    ensure_not_past_date(payload.date)

    slot_time = _parse_slot_label(payload.slot)
    if not (nurse.available_from and nurse.available_to and nurse.available_from <= slot_time < nurse.available_to):
        raise HTTPException(status_code=400, detail="Nurse not available at this time")

    existing = (
        db.query(NurseBooking)
        .filter(
            NurseBooking.nurse_id == payload.nurse_id,
            NurseBooking.date == payload.date,
            NurseBooking.slot == payload.slot,
            NurseBooking.status != "cancelled",
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="This slot is already booked")

    patient_email = (payload.patient_email or "").strip().lower()
    patient_name = payload.patient_name.strip()
    patient_phone = payload.patient_phone.strip()
    if not current or current.role != PATIENT_ROLE:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Please log in as a patient to book",
            headers={"WWW-Authenticate": "Bearer"},
        )
    patient = db.get(Patient, current.id)
    if patient is None:
        try:
            patient = db.get(Patient, int(current.id))
        except (TypeError, ValueError):
            patient = None
    if not patient:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Patient account not found")
    patient_name = patient.name.strip()
    patient_phone = (patient.phone_no or "").strip()
    patient_email = (patient.email or "").strip().lower()

    booking = NurseBooking(
        nurse_id=payload.nurse_id,
        patient_name=patient_name,
        patient_phone=patient_phone,
        patient_email=patient_email,
        date=payload.date,
        slot=payload.slot,
        mode=payload.mode,
        care_needs=(payload.care_needs or "").strip(),
        care_package=(payload.care_package or "Single visit").strip(),
        patient_age=(payload.patient_age or "").strip(),
        patient_address=(payload.patient_address or "").strip(),
        patient_notes=(payload.patient_notes or "").strip(),
        status="confirmed",
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)

    package_label = (payload.care_package or "Single visit").strip()
    notes_bit = ""
    if payload.patient_notes:
        notes_bit = f" · Notes: {payload.patient_notes.strip()[:120]}"
    if patient_email or (nurse.email or "").strip():
        background_tasks.add_task(
            send_booking_confirmation_emails,
            doctor_email=(nurse.email or "").strip(),
            doctor_name=f"{nurse.name} ({nurse.role})",
            patient_email=patient_email,
            patient_name=patient_name,
            date=str(payload.date),
            slot=payload.slot,
            mode=f"{payload.mode} · {package_label}"
            + (f" · {payload.care_needs}" if payload.care_needs else "")
            + notes_bit,
        )
    logger.info("Nurse booking created id=%s", booking.id)
    return booking


@router.get(
    "/nurse-bookings/nurse/{nurse_id}",
    response_model=List[NurseBookingOut],
)
def list_bookings_for_nurse(
    nurse_id: str,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_provider),
):
    logger.info("Listing nurse bookings nurse=%s", nurse_id)
    require_provider_self(current, CARE_ROLE, nurse_id)
    if not db.get(Nurse, nurse_id):
        raise HTTPException(status_code=404, detail="Nurse not found")
    rows = (
        db.query(NurseBooking)
        .filter(NurseBooking.nurse_id == nurse_id)
        .order_by(NurseBooking.date.desc(), NurseBooking.created_at.desc())
        .all()
    )
    logger.info("Found %s bookings for nurse=%s", len(rows), nurse_id)
    return [
        {
            **{c.name: getattr(row, c.name) for c in row.__table__.columns},
            "nurse_name": row.nurse.name if row.nurse else "",
        }
        for row in rows
    ]


@router.get("/nurse-bookings", response_model=List[NurseBookingOut])
def list_patient_nurse_bookings(
    db: Session = Depends(get_db),
    admin: Optional[CurrentProvider] = Depends(get_optional_current_admin),
    current: Optional[CurrentProvider] = Depends(get_optional_current_provider),
):
    """List nurse bookings for authenticated patient or admin.
    
    - Admin (with valid token): Returns all nurse bookings for all patients
    - Authenticated patient: Returns only their own nurse bookings
    - Unauthenticated: Returns 401 Unauthorized
    
    Patient identity derived from JWT, never from query parameters.
    """
    logger.info("Listing nurse bookings admin=%s current=%s", admin.id if admin else "none", f"{current.role}:{current.id}" if current else "none")
    
    # Admin can list all nurse bookings
    if admin and admin.role == ADMIN_ROLE:
        logger.info("Admin user %s listing all nurse bookings", admin.id)
        q = db.query(NurseBooking)
        rows = q.order_by(NurseBooking.date.desc(), NurseBooking.created_at.desc()).all()
        logger.info("Found %s nurse bookings (admin access)", len(rows))
        return [
            {
                **{c.name: getattr(row, c.name) for c in row.__table__.columns},
                "nurse_name": row.nurse.name if row.nurse else "",
            }
            for row in rows
        ]
    
    # Non-admin MUST be authenticated as a patient
    if not current or current.role != PATIENT_ROLE:
        logger.warning("Nurse booking list requested without patient authentication")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # Load patient from database to get their phone/email
    patient = db.query(Patient).filter(Patient.id == current.id).first()
    if patient is None:
        try:
            patient = db.query(Patient).filter(Patient.id == int(current.id)).first()
        except (TypeError, ValueError):
            patient = None
    if not patient:
        logger.warning("Patient %s not found in database", current.id)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Patient account not found",
        )
    
    # Query nurse bookings for this authenticated patient only
    logger.info("Authenticated patient %s (%s / %s) requesting nurse bookings", 
                current.id, patient.phone_no or "-", patient.email or "-")
    
    q = db.query(NurseBooking)
    filters = []
    
    # Match by phone or email
    if patient.phone_no:
        digits = _phone_digits(patient.phone_no)
        if digits:
            filters.append(NurseBooking.patient_phone.like(f"%{digits[-10:]}"))
    if patient.email:
        filters.append(
            func.lower(func.trim(NurseBooking.patient_email))
            == patient.email.strip().lower()
        )
    
    if not filters:
        logger.warning("Patient %s has no booking identifiers", current.id)
        return []

    q = q.filter(or_(*filters))
    
    rows = q.order_by(NurseBooking.date.desc(), NurseBooking.created_at.desc()).all()
    logger.info("Found %s nurse bookings for patient %s", len(rows), current.id)
    
    return [
        {
            **{c.name: getattr(row, c.name) for c in row.__table__.columns},
            "nurse_name": row.nurse.name if row.nurse else "",
        }
        for row in rows
    ]
