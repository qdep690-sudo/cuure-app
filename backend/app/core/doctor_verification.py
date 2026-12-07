"""Doctor medical verification helpers used by identity, bookings, and admin APIs."""

from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.models.doctor import Doctor
from app.core.medical_storage import quarantine, validate_upload

VERIFICATION_APPROVED = "approved"
VERIFICATION_PENDING = "pending"
VERIFICATION_REJECTED = "rejected"
VERIFICATION_UNSUBMITTED = "unsubmitted"

ALLOWED_STATUSES = {
    VERIFICATION_APPROVED,
    VERIFICATION_PENDING,
    VERIFICATION_REJECTED,
    VERIFICATION_UNSUBMITTED,
}

LICENSE_MAX_BYTES = 8 * 1024 * 1024
ALLOWED_LICENSE_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf",
}
ALLOWED_LICENSE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}

UPLOADS_DIR = Path(__file__).resolve().parents[2] / "uploads"
LICENSE_DIR = UPLOADS_DIR / "licenses"

UNVERIFIED_DETAIL = "Doctor verification is required before accessing this resource"
PENDING_DETAIL = "Your verification is under review. You can access the doctor application after your credentials are approved."


def normalize_status(value: str | None) -> str:
    status_value = (value or VERIFICATION_APPROVED).strip().lower()
    if status_value not in ALLOWED_STATUSES:
        return VERIFICATION_APPROVED
    return status_value


def is_approved(doctor: Doctor | None) -> bool:
    if doctor is None:
        return False
    return normalize_status(getattr(doctor, "verification_status", None)) == VERIFICATION_APPROVED


def require_approved_doctor(doctor: Doctor | None) -> Doctor:
    if not doctor:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    current = normalize_status(doctor.verification_status)
    if current == VERIFICATION_APPROVED:
        return doctor
    if current == VERIFICATION_PENDING:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=PENDING_DETAIL)
    if current == VERIFICATION_REJECTED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your verification was rejected. Please update and resubmit your credentials.",
        )
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=UNVERIFIED_DETAIL)


def get_approved_doctor(db: Session, doctor_id: str) -> Doctor | None:
    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor or not is_approved(doctor):
        return None
    return doctor


def verification_public_payload(doctor: Doctor) -> dict:
    import json

    service_areas = []
    try:
        service_areas = json.loads(doctor.service_areas) if doctor.service_areas else []
    except (json.JSONDecodeError, TypeError):
        service_areas = []

    return {
        "doctor_id": doctor.id,
        "name": doctor.name,
        "email": doctor.email or "",
        "license_number": doctor.license_number or "",
        "license_document_url": doctor.license_document_url or "",
        "license_document_name": doctor.license_document_name or "",
        "verification_status": normalize_status(doctor.verification_status),
        "verification_submitted_at": doctor.verification_submitted_at or "",
        "verification_reviewed_at": doctor.verification_reviewed_at or "",
        "verification_rejection_reason": doctor.verification_rejection_reason or "",
        "service_areas": service_areas,
    }


def _safe_filename(original: str) -> str:
    name = (original or "license").replace("\\", "/").split("/")[-1]
    cleaned = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in name)
    return cleaned or "license"


def save_license_document(doctor_id: str, file: UploadFile, content: bytes) -> tuple[str, str, str, str, object]:
    if not content:
        raise HTTPException(status_code=400, detail="Please upload a medical license / registration certificate.")
    if len(content) > LICENSE_MAX_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 8MB).")

    content_type = (file.content_type or "").lower().strip()
    original = _safe_filename(file.filename or "license")
    suffix = Path(original).suffix.lower()
    if suffix not in ALLOWED_LICENSE_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload a JPG, PNG, WEBP, or PDF.",
        )
    if content_type and content_type not in ALLOWED_LICENSE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload a JPG, PNG, WEBP, or PDF.",
        )

    original, content_type = validate_upload(file, content)
    quarantined = quarantine(content, original, content_type)
    return "/api/admin/doctors/{}/license-document".format(doctor_id), original, quarantined.storage_key, quarantined.scan_status, quarantined.scanned_at, quarantined.scanner_version
