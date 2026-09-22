"""Admin portal API — read-only aggregated views over the single application database.

There is no separate admin database: every endpoint here queries the same
doctors / nurses / appointment_requests / nurse_bookings tables used by the
patient-facing and provider-facing apps.
"""

from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.auth import ADMIN_ROLE, CurrentProvider, get_current_admin
from app.core.config import settings
from app.core.doctor_verification import (
    VERIFICATION_APPROVED,
    VERIFICATION_REJECTED,
    normalize_status,
)
from app.core.logging_config import get_logger
from app.core.security import create_access_token
from app.db.database import get_db
from app.models.AppointmentRequest import AppointmentRequest
from app.models.doctor import Doctor
from app.models.nurse import Nurse
from app.models.nurse_booking import NurseBooking
from app.schemas.admin import (
    AdminAppointmentOut,
    AdminDoctorOut,
    AdminDoctorVerificationAction,
    AdminLoginRequest,
    AdminLoginResponse,
    AdminNurseOut,
    AdminPatientOut,
    DashboardStats,
)

router = APIRouter(prefix="/api/admin", tags=["admin"])
logger = get_logger("admin")

CANCELLED_STATUSES = {"cancelled"}
COMPLETED_OUTCOMES = {"completed"}


@router.post("/login", response_model=AdminLoginResponse)
def admin_login(payload: AdminLoginRequest):
    credentials = settings.admin_credentials()
    if not credentials:
        logger.error("Admin login attempted but no admin credentials are configured")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin login is not configured on the server",
        )

    username = payload.username.strip()
    if username not in credentials or payload.password != credentials[username]:
        logger.warning("Admin login failed for username=%s", payload.username)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid admin credentials")

    token = create_access_token(username, ADMIN_ROLE, settings.ADMIN_TOKEN_TTL_SECONDS)
    logger.info("Admin login succeeded for username=%s", username)
    return AdminLoginResponse(access_token=token, username=username)


@router.get("/dashboard", response_model=DashboardStats)
def dashboard_stats(
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    total_patients = len(_collect_patient_keys(db))
    total_doctors = db.query(func.count(Doctor.id)).scalar() or 0
    total_nurses = db.query(func.count(Nurse.id)).scalar() or 0

    doctor_rows = db.query(AppointmentRequest.status, AppointmentRequest.outcome).all()
    nurse_rows = db.query(NurseBooking.status).all()

    pending = confirmed = completed = cancelled = 0
    for row_status, outcome in doctor_rows:
        s = (row_status or "").lower()
        o = (outcome or "").lower()
        if s in CANCELLED_STATUSES or o in {"doctor_unavailable", "patient_no_show", "not_consulted"}:
            cancelled += 1
        elif o in COMPLETED_OUTCOMES:
            completed += 1
        elif s == "pending":
            pending += 1
        else:
            confirmed += 1

    for (row_status,) in nurse_rows:
        s = (row_status or "").lower()
        if s in CANCELLED_STATUSES:
            cancelled += 1
        elif s == "completed":
            completed += 1
        elif s == "pending":
            pending += 1
        else:
            confirmed += 1

    total_appointments = len(doctor_rows) + len(nurse_rows)

    return DashboardStats(
        total_patients=total_patients,
        total_doctors=total_doctors,
        total_nurses=total_nurses,
        total_appointments=total_appointments,
        pending_appointments=pending,
        confirmed_appointments=confirmed,
        completed_appointments=completed,
        cancelled_appointments=cancelled,
        doctor_appointments=len(doctor_rows),
        nurse_appointments=len(nurse_rows),
    )


@router.get("/doctors", response_model=List[AdminDoctorOut])
def list_doctors(
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    rows = db.query(Doctor).order_by(Doctor.name.asc()).all()
    completed_counts = dict(
        db.query(AppointmentRequest.doctor_id, func.count(AppointmentRequest.id))
        .filter(AppointmentRequest.outcome == "completed")
        .group_by(AppointmentRequest.doctor_id)
        .all()
    )
    total_counts = dict(
        db.query(AppointmentRequest.doctor_id, func.count(AppointmentRequest.id))
        .group_by(AppointmentRequest.doctor_id)
        .all()
    )
    return [
        AdminDoctorOut(
            id=d.id,
            name=d.name,
            email=d.email or "",
            specialization=d.specialization,
            clinic=d.clinic or "",
            fee=d.fee or 0,
            rating=d.rating or 0,
            experience_years=d.experience_years or 0,
            experience_months=d.experience_months or 0,
            available_from=d.available_from,
            available_to=d.available_to,
            appointments_completed=completed_counts.get(d.id, 0),
            appointments_total=total_counts.get(d.id, 0),
            license_number=d.license_number or "",
            license_document_url=d.license_document_url or "",
            license_document_name=d.license_document_name or "",
            verification_status=normalize_status(d.verification_status),
            verification_submitted_at=d.verification_submitted_at or "",
            verification_reviewed_at=d.verification_reviewed_at or "",
            verification_rejection_reason=d.verification_rejection_reason or "",
        )
        for d in rows
    ]


@router.post("/doctors/{doctor_id}/verification", response_model=AdminDoctorOut)
def review_doctor_verification(
    doctor_id: str,
    payload: AdminDoctorVerificationAction,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    action = (payload.action or "").strip().lower()
    if action not in {VERIFICATION_APPROVED, VERIFICATION_REJECTED, "approve", "reject"}:
        raise HTTPException(status_code=400, detail="Action must be approve or reject")

    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    approved = action in {VERIFICATION_APPROVED, "approve"}
    if approved:
        if not (doctor.license_number or "").strip() or not (doctor.license_document_url or "").strip():
            raise HTTPException(
                status_code=400,
                detail="Cannot approve a doctor who has not submitted license details",
            )
        doctor.verification_status = VERIFICATION_APPROVED
        doctor.verification_rejection_reason = ""
    else:
        doctor.verification_status = VERIFICATION_REJECTED
        doctor.verification_rejection_reason = (payload.reason or "").strip()
    doctor.verification_reviewed_at = datetime.now(timezone.utc).isoformat()
    db.commit()
    db.refresh(doctor)
    logger.info("Admin %s doctor %s", doctor.verification_status, doctor.id)
    return AdminDoctorOut(
        id=doctor.id,
        name=doctor.name,
        email=doctor.email or "",
        specialization=doctor.specialization or "",
        clinic=doctor.clinic or "",
        fee=doctor.fee or 0,
        rating=doctor.rating or 0,
        experience_years=doctor.experience_years or 0,
        experience_months=doctor.experience_months or 0,
        available_from=doctor.available_from,
        available_to=doctor.available_to,
        license_number=doctor.license_number or "",
        license_document_url=doctor.license_document_url or "",
        license_document_name=doctor.license_document_name or "",
        verification_status=normalize_status(doctor.verification_status),
        verification_submitted_at=doctor.verification_submitted_at or "",
        verification_reviewed_at=doctor.verification_reviewed_at or "",
        verification_rejection_reason=doctor.verification_rejection_reason or "",
    )


@router.get("/doctors/{doctor_id}/license-document")
def download_doctor_license_document(
    doctor_id: str,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    from app.core.doctor_verification import LICENSE_DIR, UPLOADS_DIR

    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor or not (doctor.license_document_url or "").strip():
        raise HTTPException(status_code=404, detail="License document not found")

    relative = doctor.license_document_url.strip().lstrip("/")
    if relative.startswith("uploads/"):
        dest = UPLOADS_DIR / relative[len("uploads/") :]
    else:
        dest = LICENSE_DIR / Path(relative).name
    dest = dest.resolve()
    uploads_root = UPLOADS_DIR.resolve()
    if uploads_root not in dest.parents and dest != uploads_root:
        raise HTTPException(status_code=404, detail="License document not found")
    if not dest.is_file():
        raise HTTPException(status_code=404, detail="License document not found")
    return FileResponse(
        path=str(dest),
        filename=doctor.license_document_name or dest.name,
        media_type="application/octet-stream",
    )


@router.get("/nurses", response_model=List[AdminNurseOut])
def list_nurses(
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    rows = db.query(Nurse).order_by(Nurse.name.asc()).all()
    completed_counts = dict(
        db.query(NurseBooking.nurse_id, func.count(NurseBooking.id))
        .filter(NurseBooking.status == "completed")
        .group_by(NurseBooking.nurse_id)
        .all()
    )
    total_counts = dict(
        db.query(NurseBooking.nurse_id, func.count(NurseBooking.id))
        .group_by(NurseBooking.nurse_id)
        .all()
    )
    return [
        AdminNurseOut(
            id=n.id,
            name=n.name,
            role=n.role,
            email=n.email or "",
            clinic=n.clinic or "",
            fee=n.fee or 0,
            rating=n.rating or 0,
            experience_years=n.experience_years or 0,
            experience_months=n.experience_months or 0,
            available_from=n.available_from,
            available_to=n.available_to,
            bookings_completed=completed_counts.get(n.id, 0),
            bookings_total=total_counts.get(n.id, 0),
        )
        for n in rows
    ]


def _patient_key(phone: str, email: str) -> str:
    digits = "".join(ch for ch in str(phone or "") if ch.isdigit())
    if digits:
        return f"phone:{digits[-10:]}"
    normalized_email = (email or "").strip().lower()
    if normalized_email:
        return f"email:{normalized_email}"
    return ""


def _collect_patient_keys(db: Session) -> set[str]:
    keys: set[str] = set()
    for phone, email in db.query(AppointmentRequest.patient_phone, AppointmentRequest.patient_email).all():
        key = _patient_key(phone, email)
        if key:
            keys.add(key)
    for phone, email in db.query(NurseBooking.patient_phone, NurseBooking.patient_email).all():
        key = _patient_key(phone, email)
        if key:
            keys.add(key)
    return keys


@router.get("/patients", response_model=List[AdminPatientOut])
def list_patients(
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    """Real patients derived from actual booking activity — there is no separate
    patient signup flow in the app today, so booking records are the source of truth."""

    grouped: dict[str, dict] = {}

    doctor_rows = db.query(
        AppointmentRequest.patient_name,
        AppointmentRequest.patient_phone,
        AppointmentRequest.patient_email,
        AppointmentRequest.created_at,
    ).all()
    for name, phone, email, created_at in doctor_rows:
        key = _patient_key(phone, email)
        if not key:
            continue
        entry = grouped.setdefault(
            key,
            {
                "name": name,
                "phone": phone,
                "email": email or "",
                "total_doctor_appointments": 0,
                "total_nurse_bookings": 0,
                "first_seen": created_at,
                "last_seen": created_at,
            },
        )
        entry["total_doctor_appointments"] += 1
        if created_at:
            entry["first_seen"] = min(entry["first_seen"], created_at) if entry["first_seen"] else created_at
            entry["last_seen"] = max(entry["last_seen"], created_at) if entry["last_seen"] else created_at

    nurse_rows = db.query(
        NurseBooking.patient_name,
        NurseBooking.patient_phone,
        NurseBooking.patient_email,
        NurseBooking.created_at,
    ).all()
    for name, phone, email, created_at in nurse_rows:
        key = _patient_key(phone, email)
        if not key:
            continue
        entry = grouped.setdefault(
            key,
            {
                "name": name,
                "phone": phone,
                "email": email or "",
                "total_doctor_appointments": 0,
                "total_nurse_bookings": 0,
                "first_seen": created_at,
                "last_seen": created_at,
            },
        )
        entry["total_nurse_bookings"] += 1
        if created_at:
            entry["first_seen"] = min(entry["first_seen"], created_at) if entry["first_seen"] else created_at
            entry["last_seen"] = max(entry["last_seen"], created_at) if entry["last_seen"] else created_at

    out = [
        AdminPatientOut(
            key=key,
            name=entry["name"],
            phone=entry["phone"],
            email=entry["email"],
            total_doctor_appointments=entry["total_doctor_appointments"],
            total_nurse_bookings=entry["total_nurse_bookings"],
            total_appointments=entry["total_doctor_appointments"] + entry["total_nurse_bookings"],
            first_seen=entry["first_seen"],
            last_seen=entry["last_seen"],
        )
        for key, entry in grouped.items()
    ]
    out.sort(key=lambda p: p.last_seen or p.first_seen or "", reverse=True)
    logger.info("Admin listed %s patients derived from bookings", len(out))
    return out


@router.get("/appointments", response_model=List[AdminAppointmentOut])
def list_appointments(
    type: Optional[str] = Query(None, description="Filter by 'doctor' or 'nurse'"),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    """Unified, admin-only view of every real appointment across doctors and nurses."""
    results: List[AdminAppointmentOut] = []

    if type in (None, "doctor"):
        rows = db.query(AppointmentRequest).order_by(AppointmentRequest.created_at.desc()).all()
        for r in rows:
            doctor = r.doctor
            results.append(
                AdminAppointmentOut(
                    id=r.id,
                    type="doctor",
                    provider_id=r.doctor_id,
                    provider_name=doctor.name if doctor else "",
                    provider_role=doctor.specialization if doctor else "",
                    patient_name=r.patient_name,
                    patient_phone=r.patient_phone,
                    patient_email=r.patient_email or "",
                    date=r.date,
                    slot=r.slot,
                    mode=r.mode,
                    status=r.status or "",
                    outcome=r.outcome or "",
                    created_at=r.created_at,
                )
            )

    if type in (None, "nurse"):
        rows = db.query(NurseBooking).order_by(NurseBooking.created_at.desc()).all()
        for r in rows:
            nurse = r.nurse
            results.append(
                AdminAppointmentOut(
                    id=r.id,
                    type="nurse",
                    provider_id=r.nurse_id,
                    provider_name=nurse.name if nurse else "",
                    provider_role=nurse.role if nurse else "",
                    patient_name=r.patient_name,
                    patient_phone=r.patient_phone,
                    patient_email=r.patient_email or "",
                    date=r.date,
                    slot=r.slot,
                    mode=r.mode,
                    status=r.status or "",
                    outcome="",
                    created_at=r.created_at,
                )
            )

    if status_filter:
        results = [r for r in results if r.status.lower() == status_filter.lower()]

    results.sort(key=lambda r: r.created_at, reverse=True)
    logger.info("Admin listed %s appointments (type=%s, status=%s)", len(results), type, status_filter)
    return results
