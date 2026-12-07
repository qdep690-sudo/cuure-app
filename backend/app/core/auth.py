"""Server-side authentication/authorization dependencies for provider accounts."""

from dataclasses import dataclass
from typing import Optional

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from app.core.security import decode_access_token
from app.db.database import get_db
from app.core.doctor_verification import require_approved_doctor
from app.models.doctor import Doctor
from app.models.nurse import Nurse
from app.models.patient import Patient

logger = get_logger("auth")

DOCTOR_ROLE = "doctor"
CARE_ROLE = "care"
PATIENT_ROLE = "patient"
ADMIN_ROLE = "admin"


@dataclass(frozen=True)
class CurrentProvider:
    """The authenticated caller, derived only from the verified token."""

    id: str
    role: str


def _bearer_token(request: Request) -> Optional[str]:
    header = request.headers.get("Authorization") or ""
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return None
    return token.strip()


def get_current_provider(
    request: Request,
    db: Session = Depends(get_db),
) -> CurrentProvider:
    """Resolve the caller from the Authorization bearer token. Never trusts request body/path."""
    unauthenticated = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required",
        headers={"WWW-Authenticate": "Bearer"},
    )

    payload = decode_access_token(_bearer_token(request))
    if not payload:
        raise unauthenticated

    subject_id = str(payload["sub"])
    role = str(payload["role"])

    if role == DOCTOR_ROLE:
        exists = db.query(Doctor.id).filter(Doctor.id == subject_id).first()
    elif role == CARE_ROLE:
        exists = db.query(Nurse.id).filter(Nurse.id == subject_id).first()
    elif role == PATIENT_ROLE:
        exists = db.query(Patient.id).filter(Patient.id == subject_id).first()
    else:
        raise unauthenticated

    if not exists:
        logger.warning("Token references a missing %s account: %s", role, subject_id)
        raise unauthenticated

    return CurrentProvider(id=subject_id, role=role)


def get_optional_current_provider(
    request: Request,
    db: Session = Depends(get_db),
) -> Optional[CurrentProvider]:
    """Best-effort provider auth for mixed public/private endpoints.

    Returns None when no valid bearer token is present, instead of raising.
    """
    token = _bearer_token(request)
    if not token:
        return None

    payload = decode_access_token(token)
    if not payload:
        return None

    subject_id = str(payload.get("sub") or "")
    role = str(payload.get("role") or "")
    if not subject_id or role not in {DOCTOR_ROLE, CARE_ROLE, PATIENT_ROLE}:
        return None

    if role == DOCTOR_ROLE:
        exists = db.query(Doctor.id).filter(Doctor.id == subject_id).first()
    elif role == CARE_ROLE:
        exists = db.query(Nurse.id).filter(Nurse.id == subject_id).first()
    else:
        exists = db.query(Patient.id).filter(Patient.id == subject_id).first()

    if not exists:
        return None

    return CurrentProvider(id=subject_id, role=role)


def get_current_admin(request: Request) -> CurrentProvider:
    """Resolve the caller as the admin portal user from the Authorization bearer token.

    The admin account is not a DB row (single shared operator login), so unlike
    get_current_provider this only needs to verify the signed token's role claim.
    """
    unauthenticated = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Admin authentication required",
        headers={"WWW-Authenticate": "Bearer"},
    )

    payload = decode_access_token(_bearer_token(request))
    if not payload or str(payload.get("role")) != ADMIN_ROLE:
        raise unauthenticated

    return CurrentProvider(id=str(payload["sub"]), role=ADMIN_ROLE)


def get_current_patient(
    current: CurrentProvider = Depends(get_current_provider),
    db: Session = Depends(get_db),
) -> CurrentProvider:
    """Require an authenticated patient account."""
    if current.role != PATIENT_ROLE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Patient account required",
        )
    patient = db.query(Patient).filter(Patient.id == int(current.id)).first()
    if patient and patient.privacy_onboarding_required:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Complete the privacy notice and consent setup before using patient services",
        )
    return current


def get_current_patient_for_privacy(
    current: CurrentProvider = Depends(get_current_provider),
) -> CurrentProvider:
    """Authenticated patient dependency used only for privacy onboarding."""
    if current.role != PATIENT_ROLE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Patient account required")
    return current


def get_optional_current_admin(request: Request) -> Optional[CurrentProvider]:
    """Best-effort admin auth for endpoints that also support non-admin access flows."""
    token = _bearer_token(request)
    if not token:
        return None

    payload = decode_access_token(token)
    if not payload or str(payload.get("role")) != ADMIN_ROLE:
        return None

    subject_id = str(payload.get("sub") or "")
    if not subject_id:
        return None

    return CurrentProvider(id=subject_id, role=ADMIN_ROLE)


def get_current_approved_doctor(
    current: CurrentProvider = Depends(get_current_provider),
    db: Session = Depends(get_db),
) -> CurrentProvider:
    """Authenticated doctor who has completed admin-approved medical verification."""
    if current.role != DOCTOR_ROLE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Doctor account required",
        )
    doctor = db.query(Doctor).filter(Doctor.id == current.id).first()
    require_approved_doctor(doctor)
    return current


def require_provider_self(current: CurrentProvider, role: str, target_id: str) -> None:
    """Allow the action only when the authenticated provider owns the target record."""
    if current.role != role or current.id != target_id:
        logger.warning(
            "Forbidden profile access: %s %s attempted to act on %s %s",
            current.role,
            current.id,
            role,
            target_id,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only modify your own profile",
        )
