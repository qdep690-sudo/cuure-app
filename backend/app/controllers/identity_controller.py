from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from app.db.database import get_db
from app.models.doctor import Doctor
from app.models.nurse import Nurse

router = APIRouter(prefix="/api", tags=["identity"])
logger = get_logger("identity")


class IdentityOut(BaseModel):
    role: str  # doctor | care
    id: str
    name: str
    email: str = ""
    title: str = ""  # specialization or Nurse/Caretaker


class IdentityResolveResponse(BaseModel):
    match: Optional[IdentityOut] = None
    doctors: List[IdentityOut] = []
    care_staff: List[IdentityOut] = []


def _doctor_identity(d: Doctor) -> IdentityOut:
    return IdentityOut(
        role="doctor",
        id=d.id,
        name=d.name,
        email=d.email or "",
        title=d.specialization or "Doctor",
    )


def _nurse_identity(n: Nurse) -> IdentityOut:
    return IdentityOut(
        role="care",
        id=n.id,
        name=n.name,
        email=n.email or "",
        title=n.role or "Care staff",
    )


@router.get("/identity/resolve", response_model=IdentityResolveResponse)
def resolve_identity(
    q: Optional[str] = Query(None, description="Doctor/nurse id or email"),
    db: Session = Depends(get_db),
):
    """
    Resolve a provider identity by id or email.
    When q is empty, returns directories for continue-as pickers.
    """
    doctors = db.query(Doctor).order_by(Doctor.name.asc()).all()
    nurses = db.query(Nurse).order_by(Nurse.name.asc()).all()
    doctor_list = [_doctor_identity(d) for d in doctors]
    care_list = [_nurse_identity(n) for n in nurses]

    if not q or not q.strip():
        return IdentityResolveResponse(match=None, doctors=doctor_list, care_staff=care_list)

    key = q.strip().lower()
    logger.info("Resolve identity q=%s", key)

    for d in doctors:
        if d.id.lower() == key or (d.email or "").strip().lower() == key:
            return IdentityResolveResponse(
                match=_doctor_identity(d),
                doctors=doctor_list,
                care_staff=care_list,
            )

    for n in nurses:
        if n.id.lower() == key or (n.email or "").strip().lower() == key:
            return IdentityResolveResponse(
                match=_nurse_identity(n),
                doctors=doctor_list,
                care_staff=care_list,
            )

    raise HTTPException(status_code=404, detail="No doctor or care staff found for that id/email")
