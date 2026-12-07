from datetime import datetime
from typing import List, Optional
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.auth import ADMIN_ROLE, PATIENT_ROLE, CurrentProvider, DOCTOR_ROLE, get_current_approved_doctor, get_current_provider, get_optional_current_admin, get_optional_current_provider, require_provider_self
from app.core.config import settings
from app.core.doctor_verification import is_approved, require_approved_doctor
from app.core.logging_config import get_logger
from app.core.timeutils import ensure_not_past_date
from app.core.medical_storage import approved_response, quarantine, validate_upload
from app.services import availability_matching, schedule_service, service_zones
from ..db.database import get_db
from ..models.doctor import Doctor
from ..models.patient import Patient
from ..models.AppointmentRequest import AppointmentRequest
from ..schemas.Appointment import (
    ALLOWED_OUTCOMES,
    AppointmentRequestCreate,
    AppointmentRequestOut,
    AppointmentUpdate,
    FindAvailabilityRequest,
    FindAvailabilityResponse,
)
from ..services.mailer import send_booking_confirmation_emails

router = APIRouter(prefix="/api", tags=["bookings"])
logger = get_logger("bookings")

MISSED_OUTCOMES = ("doctor_unavailable", "patient_no_show", "not_consulted")


def _phone_digits(value: str) -> str:
    return "".join(ch for ch in str(value or "") if ch.isdigit())


def _normalized_email(value: str) -> str:
    return (value or "").strip().lower()


def _same_patient_identity(row: AppointmentRequest, phone: str | None, email: str | None) -> bool:
    phone_claim = _phone_digits(phone or "")
    email_claim = _normalized_email(email or "")

    row_phone = _phone_digits(row.patient_phone or "")
    row_email = _normalized_email(row.patient_email or "")

    if phone_claim and row_phone and phone_claim[-10:] == row_phone[-10:]:
        return True
    if email_claim and row_email and email_claim == row_email:
        return True
    return False


def _patient_booking_identity(patient: Patient) -> tuple[str, str, str]:
    return (
        patient.name.strip(),
        (patient.phone_no or "").strip(),
        _normalized_email(patient.email or ""),
    )


def _to_booking_out(row: AppointmentRequest) -> AppointmentRequestOut:
    doctor = getattr(row, "doctor", None)
    doctor_name = (doctor.name or "") if doctor is not None else ""
    doctor_specialization = (doctor.specialization or "") if doctor is not None else ""
    return AppointmentRequestOut(
        id=row.id,
        doctor_id=row.doctor_id,
        patient_name=row.patient_name,
        patient_phone=row.patient_phone,
        patient_email=row.patient_email,
        date=row.date,
        slot=row.slot,
        mode=row.mode,
        symptoms=row.symptoms or "",
        status=row.status,
        created_at=row.created_at,
        doctor_name=doctor_name,
        doctor_specialization=doctor_specialization,
        outcome=getattr(row, "outcome", "") or "",
        outcome_note=getattr(row, "outcome_note", "") or "",
        outcome_marked_by=getattr(row, "outcome_marked_by", "") or "",
        doctor_note=getattr(row, "doctor_note", "") or "",
        doctor_media_url=getattr(row, "doctor_media_url", "") or "",
        doctor_media_name=getattr(row, "doctor_media_name", "") or "",
        reschedule_notice=getattr(row, "reschedule_notice", "") or "",
    )


def _load_booking(db: Session, booking_id: int) -> AppointmentRequest:
    row = (
        db.query(AppointmentRequest)
        .options(joinedload(AppointmentRequest.doctor))
        .filter(AppointmentRequest.id == booking_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Booking not found")
    return row


def _parse_slot_label(slot: str):
    try:
        return datetime.strptime(slot.strip().upper(), "%I:%M %p").time()
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid slot format. Expected format like '10:00 AM'.",
        )


def _slot_within_doctor_availability(
    db: Session, doctor_id: str, d, slot: str, exclude_booking_id: Optional[int] = None
) -> bool:
    """Whether this exact date+time is open per the doctor's calendar (weekly
    template + date overrides), not already booked, and not busy/off."""
    _parse_slot_label(slot)  # format validation, matches prior behavior
    return schedule_service.is_slot_bookable(db, doctor_id, d, slot, exclude_booking_id=exclude_booking_id)


def _slot_is_free(
    db: Session,
    doctor_id: str,
    d,
    slot: str,
    exclude_booking_id: Optional[int] = None,
) -> bool:
    q = db.query(AppointmentRequest).filter(
        AppointmentRequest.doctor_id == doctor_id,
        AppointmentRequest.date == d,
        AppointmentRequest.slot == slot,
        AppointmentRequest.status != "cancelled",
    )
    if exclude_booking_id is not None:
        q = q.filter(AppointmentRequest.id != exclude_booking_id)
    existing = q.first()
    return existing is None


def _enforce_booking_location(payload: AppointmentRequestCreate) -> None:
    """Backend is authoritative for serviceability: a booking carrying a location must be inside a zone.

    Coordinates that are present but unusable are rejected, not ignored. A booking with no
    coordinates at all is only refused when REQUIRE_BOOKING_LOCATION is on (off by default so
    existing clients without a location picker keep working until that is decided).
    """
    raw_lat = (payload.location_lat or "").strip()
    raw_lng = (payload.location_lng or "").strip()
    if not raw_lat and not raw_lng:
        if settings.REQUIRE_BOOKING_LOCATION:
            raise HTTPException(status_code=400, detail="Please select your location to book.")
        return
    try:
        result = service_zones.evaluate_serviceability(raw_lat, raw_lng)
    except service_zones.CoordinateError as exc:
        raise HTTPException(status_code=400, detail=f"Please select a valid location. ({exc})")
    except service_zones.ServiceZoneConfigError:
        logger.exception("Serviceability configuration unusable during booking")
        raise HTTPException(status_code=503, detail="We couldn't verify this location right now. Please try again.")
    if not result.serviceable:
        raise HTTPException(status_code=400, detail="We are not serving in this area yet.")


@router.post("/bookings/find-availability", response_model=FindAvailabilityResponse)
def find_availability(
    payload: FindAvailabilityRequest,
    db: Session = Depends(get_db),
):
    """Cross-doctor availability search for a patient-requested date/time/location.

    Public and unauthenticated, same as /doctors/{id}/available-slots and
    /providers/by-area — a patient may search before logging in.
    """
    try:
        result = availability_matching.find_availability(
            db,
            target_date=payload.date,
            requested_time=payload.requested_time,
            lat=payload.latitude,
            lng=payload.longitude,
            doctor_id=payload.doctor_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except service_zones.ServiceZoneConfigError:
        logger.exception("Serviceability configuration unusable during find-availability")
        raise HTTPException(status_code=503, detail="We couldn't verify this location right now. Please try again.")
    return result


@router.post(
    "/bookings",
    response_model=AppointmentRequestOut,
    status_code=status.HTTP_201_CREATED,
)
def create_booking(
    payload: AppointmentRequestCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current: Optional[CurrentProvider] = Depends(get_optional_current_provider),
):
    logger.info(
        "Create booking doctor=%s date=%s slot=%s mode=%s patient=%s",
        payload.doctor_id,
        payload.date,
        payload.slot,
        payload.mode,
        payload.patient_email or "(none)",
    )

    doctor = db.get(Doctor, payload.doctor_id)
    if not doctor:
        logger.warning("Booking failed - doctor not found: %s", payload.doctor_id)
        raise HTTPException(status_code=404, detail="Doctor not found")
    if not is_approved(doctor):
        raise HTTPException(status_code=400, detail="This doctor is not available for booking")

    ensure_not_past_date(payload.date)
    _enforce_booking_location(payload)

    if not _slot_within_doctor_availability(db, payload.doctor_id, payload.date, payload.slot):
        logger.warning(
            "Booking failed - slot outside availability doctor=%s slot=%s",
            payload.doctor_id,
            payload.slot,
        )
        raise HTTPException(status_code=400, detail="Doctor not available at this time")

    if not _slot_is_free(db, payload.doctor_id, payload.date, payload.slot):
        logger.warning(
            "Booking failed - slot already taken doctor=%s date=%s slot=%s",
            payload.doctor_id,
            payload.date,
            payload.slot,
        )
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
    patient_name, patient_phone, patient_email = _patient_booking_identity(patient)

    booking = AppointmentRequest(
        doctor_id=payload.doctor_id,
        patient_name=patient_name,
        patient_phone=patient_phone,
        patient_email=patient_email,
        date=payload.date,
        slot=payload.slot,
        mode=payload.mode,
        symptoms=(payload.symptoms or "").strip(),
        status="confirmed",
        location_lat=(payload.location_lat or "").strip(),
        location_lng=(payload.location_lng or "").strip(),
        location_label=(payload.location_label or "").strip(),
    )
    db.add(booking)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        logger.warning(
            "Booking failed - concurrent slot conflict doctor=%s date=%s slot=%s",
            payload.doctor_id,
            payload.date,
            payload.slot,
        )
        raise HTTPException(status_code=409, detail="This slot is already booked")
    booking = _load_booking(db, booking.id)

    symptoms = (payload.symptoms or "").strip()
    mode_label = payload.mode + (f" · Symptoms: {symptoms}" if symptoms else "")
    if patient_email or (doctor.email or "").strip():
        logger.info("Booking created id=%s - queueing confirmation emails", booking.id)
        background_tasks.add_task(
            send_booking_confirmation_emails,
            doctor_email=(doctor.email or "").strip(),
            doctor_name=doctor.name,
            patient_email=patient_email,
            patient_name=patient_name,
            date=str(payload.date),
            slot=payload.slot,
            mode=mode_label,
        )
    return _to_booking_out(booking)


@router.get("/bookings", response_model=List[AppointmentRequestOut])
def list_bookings(
    db: Session = Depends(get_db),
    admin: Optional[CurrentProvider] = Depends(get_optional_current_admin),
    current: Optional[CurrentProvider] = Depends(get_optional_current_provider),
):
    """List appointments for authenticated patient or admin.
    
    - Admin (with valid token): Returns all bookings for all patients
    - Authenticated patient: Returns only their own bookings
    - Unauthenticated: Returns 401 Unauthorized
    
    Patient identity derived from JWT, never from query parameters.
    """
    logger.info("Listing bookings admin=%s current=%s", admin.id if admin else "none", f"{current.role}:{current.id}" if current else "none")
    
    # Admin can list all bookings
    if admin and admin.role == ADMIN_ROLE:
        logger.info("Admin user %s listing all bookings", admin.id)
        q = db.query(AppointmentRequest).options(joinedload(AppointmentRequest.doctor))
        rows = q.order_by(AppointmentRequest.date.desc(), AppointmentRequest.created_at.desc()).all()
        logger.info("Found %s bookings (admin access)", len(rows))
        return [_to_booking_out(r) for r in rows]
    
    # Non-admin MUST be authenticated as a patient
    if not current or current.role != PATIENT_ROLE:
        logger.warning("Booking list requested without patient authentication")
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
    
    # Query bookings for this authenticated patient only
    logger.info("Authenticated patient %s (%s / %s) requesting bookings", 
                current.id, patient.phone_no or "-", patient.email or "-")
    
    q = db.query(AppointmentRequest).options(joinedload(AppointmentRequest.doctor))
    filters = []
    
    # Match by phone (last 10 digits) or email
    if patient.phone_no:
        digits = _phone_digits(patient.phone_no)
        if digits:
            filters.append(AppointmentRequest.patient_phone.like(f"%{digits[-10:]}"))
    if patient.email:
        filters.append(
            func.lower(func.trim(AppointmentRequest.patient_email))
            == patient.email.strip().lower()
        )
    
    if not filters:
        logger.warning("Patient %s has no booking identifiers", current.id)
        return []

    q = q.filter(or_(*filters))
    
    rows = q.order_by(AppointmentRequest.date.desc(), AppointmentRequest.created_at.desc()).all()
    logger.info("Found %s bookings for patient %s", len(rows), current.id)
    return [_to_booking_out(r) for r in rows]


@router.get("/bookings/doctor/{doctor_id}", response_model=List[AppointmentRequestOut])
def list_bookings_for_doctor(
    doctor_id: str,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    logger.info("Listing bookings for doctor=%s", doctor_id)
    require_provider_self(current, DOCTOR_ROLE, doctor_id)
    if not db.get(Doctor, doctor_id):
        logger.warning("Doctor not found: %s", doctor_id)
        raise HTTPException(status_code=404, detail="Doctor not found")
    rows = (
        db.query(AppointmentRequest)
        .options(joinedload(AppointmentRequest.doctor))
        .filter(AppointmentRequest.doctor_id == doctor_id)
        .order_by(AppointmentRequest.created_at.desc())
        .all()
    )
    logger.info("Found %s bookings for doctor=%s", len(rows), doctor_id)
    return [_to_booking_out(r) for r in rows]


@router.patch("/bookings/{booking_id}", response_model=AppointmentRequestOut)
def update_booking(
    booking_id: int,
    payload: AppointmentUpdate,
    current: CurrentProvider | None = Depends(get_optional_current_provider),
    db: Session = Depends(get_db),
):
    """Mark visit outcome and/or add doctor notes - visible on patient and doctor sides."""
    booking = _load_booking(db, booking_id)
    logger.info(
        "Update booking id=%s outcome=%s marked_by=%s",
        booking_id,
        payload.outcome,
        payload.marked_by,
    )

    provider_only_change = any(
        getattr(payload, field) is not None
        for field in (
            "outcome_note",
            "doctor_note",
            "doctor_media_url",
            "doctor_media_name",
        )
    ) or payload.marked_by == "doctor"

    if provider_only_change:
        if not current or current.role != DOCTOR_ROLE or current.id != booking.doctor_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the assigned doctor can add clinical updates",
            )
        doctor = db.get(Doctor, current.id)
        require_approved_doctor(doctor)
    else:
        if current and current.role == PATIENT_ROLE:
            patient = db.get(Patient, current.id)
            if patient is None:
                try:
                    patient = db.get(Patient, int(current.id))
                except (TypeError, ValueError):
                    patient = None
            owns_booking = patient is not None and _same_patient_identity(
                booking, patient.phone_no, patient.email
            )
        else:
            # Legacy unauthenticated patient actions must prove ownership by supplied identity.
            owns_booking = not current and _same_patient_identity(
                booking, payload.patient_phone, payload.patient_email
            )
        if not owns_booking:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only modify your own appointment",
            )

    # Snapshot before mutations — cancel payloads also send patient_phone for ownership,
    # which must not be treated as a reschedule after outcome is already applied.
    prior_outcome = (booking.outcome or "").strip()

    if payload.outcome is not None:
        if payload.outcome not in ALLOWED_OUTCOMES:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid outcome. Allowed: {', '.join(o for o in ALLOWED_OUTCOMES if o)}",
            )
        # Cancel always allowed; Consulted may be set via note/upload on any date.
        booking.outcome = payload.outcome
        if payload.marked_by:
            booking.outcome_marked_by = payload.marked_by
        if payload.outcome_note is not None:
            booking.outcome_note = payload.outcome_note.strip()
        if payload.outcome in MISSED_OUTCOMES and payload.status is None:
            booking.status = "cancelled"

    if payload.outcome_note is not None and payload.outcome is None:
        booking.outcome_note = payload.outcome_note.strip()

    if payload.doctor_note is not None:
        if (booking.outcome or "") in MISSED_OUTCOMES:
            raise HTTPException(
                status_code=400,
                detail="Cannot add notes after a cancelled visit",
            )
        booking.doctor_note = payload.doctor_note.strip()
        # Clinical note auto-marks Consulted for both sides (any appointment date).
        if booking.doctor_note:
            booking.outcome = "completed"
            booking.outcome_marked_by = payload.marked_by or "doctor"

    if payload.doctor_media_url is not None:
        if (booking.outcome or "") in MISSED_OUTCOMES:
            raise HTTPException(
                status_code=400,
                detail="Cannot attach files after a cancelled visit",
            )
        booking.doctor_media_url = payload.doctor_media_url.strip()
        if booking.doctor_media_url:
            booking.outcome = "completed"
            booking.outcome_marked_by = payload.marked_by or "doctor"

    if payload.doctor_media_name is not None:
        booking.doctor_media_name = payload.doctor_media_name.strip()

    if payload.status is not None:
        booking.status = payload.status.strip()

    # Reschedule / edit core appointment fields.
    # patient_phone / patient_email are often sent only as ownership proof on cancel —
    # they must not alone trigger the reschedule path.
    schedule_changing = any(
        getattr(payload, field) is not None
        for field in ("doctor_id", "date", "slot", "mode", "symptoms", "patient_name")
    )
    if schedule_changing:
        if prior_outcome in MISSED_OUTCOMES or prior_outcome == "completed":
            raise HTTPException(
                status_code=400,
                detail="Cannot reschedule a cancelled or consulted visit",
            )

        new_doctor_id = payload.doctor_id or booking.doctor_id
        new_date = payload.date if payload.date is not None else booking.date
        new_slot = payload.slot.strip() if payload.slot is not None else booking.slot
        new_mode = payload.mode.strip() if payload.mode is not None else booking.mode

        doctor = db.get(Doctor, new_doctor_id)
        if not doctor:
            raise HTTPException(status_code=404, detail="Doctor not found")

        if payload.date is not None:
            ensure_not_past_date(new_date)

        if not _slot_within_doctor_availability(
            db, new_doctor_id, new_date, new_slot, exclude_booking_id=booking.id
        ):
            raise HTTPException(status_code=400, detail="Doctor not available at this time")

        if not _slot_is_free(db, new_doctor_id, new_date, new_slot, exclude_booking_id=booking.id):
            raise HTTPException(status_code=400, detail="That slot is already booked")

        old_summary = f"{booking.date} | {booking.slot} | {booking.mode}"
        if booking.doctor_id != new_doctor_id and booking.doctor:
            old_summary = f"{booking.doctor.name} | {old_summary}"

        booking.doctor_id = new_doctor_id
        booking.date = new_date
        booking.slot = new_slot
        booking.mode = new_mode
        if payload.symptoms is not None:
            booking.symptoms = payload.symptoms.strip()
        if payload.patient_name is not None:
            booking.patient_name = payload.patient_name.strip()
        if payload.patient_phone is not None:
            booking.patient_phone = payload.patient_phone.strip()
        if payload.patient_email is not None:
            booking.patient_email = payload.patient_email.strip()
        booking.status = "confirmed"
        booking.reschedule_notice = (
            f"Patient rescheduled | was {old_summary} | now {new_date} | {new_slot} | {new_mode}"
        )
        logger.info(
            "Rescheduled booking id=%s doctor=%s date=%s slot=%s",
            booking_id,
            new_doctor_id,
            new_date,
            new_slot,
        )

    if payload.reschedule_notice is not None:
        booking.reschedule_notice = payload.reschedule_notice.strip()

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        logger.warning("Update booking failed - concurrent slot conflict id=%s", booking_id)
        raise HTTPException(status_code=409, detail="That slot is already booked")
    booking = _load_booking(db, booking_id)
    return _to_booking_out(booking)


@router.post("/bookings/{booking_id}/media", response_model=AppointmentRequestOut)
async def upload_booking_media(
    booking_id: int,
    file: UploadFile = File(...),
    current: CurrentProvider = Depends(get_optional_current_provider),
    db: Session = Depends(get_db),
):
    """Doctor uploads image/PDF for an appointment - reflects on patient side."""
    booking = _load_booking(db, booking_id)
    if not current or current.role != DOCTOR_ROLE or current.id != booking.doctor_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the assigned doctor can upload appointment files",
        )
    doctor = db.get(Doctor, current.id)
    require_approved_doctor(doctor)
    if (booking.outcome or "") in MISSED_OUTCOMES:
        raise HTTPException(
            status_code=400,
            detail="Cannot upload files after a cancelled visit",
        )
    content = await file.read()
    original, file_type = validate_upload(file, content)
    quarantined = quarantine(content, original, file_type)
    booking.doctor_media_storage_key = quarantined.storage_key
    booking.doctor_media_scan_status = quarantined.scan_status
    booking.doctor_media_scanned_at = quarantined.scanned_at
    booking.doctor_media_scan_result = quarantined.scan_result
    booking.doctor_media_scanner_version = quarantined.scanner_version
    booking.doctor_media_encrypted_at_rest = 1 if settings.MEDICAL_STORAGE_ENCRYPTION_KEY else 0
    booking.doctor_media_url = f"/api/bookings/{booking_id}/media?key={booking_id}"
    booking.doctor_media_name = original
    # Upload auto-marks visit as consulted for patient + doctor.
    booking.outcome = "completed"
    booking.outcome_marked_by = "doctor"
    db.commit()
    booking = _load_booking(db, booking_id)
    logger.info("Media quarantined for booking=%s scan_status=%s", booking_id, quarantined.scan_status)
    return _to_booking_out(booking)


@router.get("/bookings/{booking_id}/media")
def download_booking_media(
    booking_id: int,
    key: str = Query(..., min_length=1, max_length=32),
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_optional_current_provider),
    admin: CurrentProvider | None = Depends(get_optional_current_admin),
):
    booking = _load_booking(db, booking_id)
    if key != str(booking_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    if not current and not admin:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    patient = db.query(Patient).filter(Patient.id == int(current.id)).first() if current and current.role == PATIENT_ROLE else None
    allowed = bool(admin) or (
        current is not None
        and (
            (current.role == DOCTOR_ROLE and current.id == booking.doctor_id)
            or (current.role == PATIENT_ROLE and patient is not None and _same_patient_identity(booking, patient.phone_no, patient.email))
        )
    )
    if not allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorised")
    if booking.doctor_media_scan_status != "approved" or not booking.doctor_media_storage_key.startswith("approved/"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not available")
    return approved_response(
        booking.doctor_media_storage_key,
        booking.doctor_media_name,
        "application/octet-stream",
    )
