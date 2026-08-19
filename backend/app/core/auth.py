"""Server-side authentication/authorization dependencies for provider accounts."""

from dataclasses import dataclass
from typing import Optional

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from app.core.security import decode_access_token
from app.db.database import get_db
from app.models.doctor import Doctor
from app.models.nurse import Nurse

logger = get_logger("auth")

DOCTOR_ROLE = "doctor"
CARE_ROLE = "care"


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
    else:
        raise unauthenticated

    if not exists:
        logger.warning("Token references a missing %s account: %s", role, subject_id)
        raise unauthenticated

    return CurrentProvider(id=subject_id, role=role)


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
