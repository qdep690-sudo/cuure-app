from typing import List, Optional, Literal
from datetime import time
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from app.core.auth import CARE_ROLE, CurrentProvider, DOCTOR_ROLE, get_current_provider, require_provider_self
from app.core.config import settings
from app.core.logging_config import get_logger
from app.core.security import create_access_token, hash_password, verify_password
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


class AuthenticatedIdentityOut(IdentityOut):
    """Identity plus the bearer token the client must send on protected calls."""

    access_token: str
    token_type: str = "bearer"


class DoctorRegisterRequest(BaseModel):
    """Doctor self-registration"""
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=6, max_length=128)
    specialization: str = Field(min_length=1, max_length=100, description="e.g. General Physician, Cardiologist")
    clinic: str = Field(default="", max_length=100)
    initials: str = Field(default="", max_length=10)
    fee: float = Field(default=500, ge=0, le=10000)
    experience_years: int = Field(default=0, ge=0, le=60)
    experience_months: int = Field(default=0, ge=0, le=11)
    about: str = Field(default="", max_length=500)
    available_from: str = Field(default="09:00", description="HH:MM format")
    available_to: str = Field(default="18:00", description="HH:MM format")

    @field_validator("email")
    @classmethod
    def validate_email(cls, v):
        """Basic email validation"""
        if not v or "@" not in v:
            raise ValueError("Invalid email format")
        return v.strip().lower()

    @field_validator("name", "specialization")
    @classmethod
    def validate_not_blank(cls, v):
        if not v or not v.strip():
            raise ValueError("This field is required")
        return v.strip()


class DoctorLoginRequest(BaseModel):
    """Doctor login with the credentials used at registration"""
    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v):
        if not v or "@" not in v:
            raise ValueError("Invalid email format")
        return v.strip().lower()


class DoctorProfileUpdateRequest(BaseModel):
    """Editable fields of a doctor profile"""
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    email: Optional[str] = Field(default=None, min_length=5, max_length=120)
    specialization: Optional[str] = Field(default=None, min_length=1, max_length=100)
    clinic: Optional[str] = Field(default=None, max_length=100)
    initials: Optional[str] = Field(default=None, max_length=10)
    fee: Optional[float] = Field(default=None, ge=0, le=10000)
    experience_years: Optional[int] = Field(default=None, ge=0, le=60)
    experience_months: Optional[int] = Field(default=None, ge=0, le=11)
    about: Optional[str] = Field(default=None, max_length=500)
    available_from: Optional[str] = Field(default=None, description="HH:MM format")
    available_to: Optional[str] = Field(default=None, description="HH:MM format")

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v):
        if v is None:
            return v
        if "@" not in v:
            raise ValueError("Invalid email format")
        return v.strip().lower()


class NurseProfileUpdateRequest(BaseModel):
    """Editable fields of a nurse/caretaker profile."""
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    email: Optional[str] = Field(default=None, min_length=5, max_length=120)
    role: Optional[str] = Field(default=None, min_length=1, max_length=50)
    clinic: Optional[str] = Field(default=None, max_length=100)
    initials: Optional[str] = Field(default=None, max_length=10)
    fee: Optional[float] = Field(default=None, ge=0, le=10000)
    experience_years: Optional[int] = Field(default=None, ge=0, le=60)
    experience_months: Optional[int] = Field(default=None, ge=0, le=11)
    about: Optional[str] = Field(default=None, max_length=500)
    available_from: Optional[str] = Field(default=None, description="HH:MM format")
    available_to: Optional[str] = Field(default=None, description="HH:MM format")

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v):
        if v is None:
            return v
        if "@" not in v:
            raise ValueError("Invalid email format")
        return v.strip().lower()


class NurseRegisterRequest(BaseModel):
    """Nurse/Caretaker self-registration"""
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=5, max_length=120)
    role: str = Field(default="Nurse", max_length=50, description="Nurse, Caretaker, etc")
    clinic: str = Field(default="", max_length=100)
    initials: str = Field(default="", max_length=10)
    fee: float = Field(default=400, ge=0, le=10000)
    experience_years: int = Field(default=0, ge=0, le=60)
    experience_months: int = Field(default=0, ge=0, le=11)
    about: str = Field(default="", max_length=500)
    available_from: str = Field(default="09:00", description="HH:MM format")
    available_to: str = Field(default="18:00", description="HH:MM format")

    @field_validator("email")
    @classmethod
    def validate_email(cls, v):
        """Basic email validation"""
        if not v or "@" not in v:
            raise ValueError("Invalid email format")
        return v.strip().lower()


class GoogleProviderAuthRequest(BaseModel):
    id_token: str = Field(min_length=20)
    role: Literal["doctor", "care"]
    mode: Literal["login", "signup"] = "login"
    name: Optional[str] = Field(default=None, max_length=100)
    specialization: Optional[str] = Field(default=None, max_length=100)


class GoogleTokenClaims(BaseModel):
    email: str
    name: str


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


def _authenticated(identity: IdentityOut) -> AuthenticatedIdentityOut:
    return AuthenticatedIdentityOut(
        **identity.model_dump(),
        access_token=create_access_token(identity.id, identity.role),
    )


def _google_audiences() -> list[str]:
    return [x.strip() for x in (settings.GOOGLE_OAUTH_CLIENT_IDS or "").split(",") if x.strip()]


def _verify_google_id_token(id_token_value: str) -> GoogleTokenClaims:
    audiences = _google_audiences()
    if not audiences:
        raise HTTPException(
            status_code=503,
            detail="Google OAuth is not configured on backend",
        )

    try:
        info = google_id_token.verify_oauth2_token(
            id_token_value,
            google_requests.Request(),
            audience=None,
        )
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid Google ID token")

    issuer = str(info.get("iss") or "")
    if issuer not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(status_code=401, detail="Invalid Google token issuer")

    aud = str(info.get("aud") or "")
    if aud not in audiences:
        raise HTTPException(status_code=401, detail="Google token audience is not allowed")

    if info.get("email_verified") is not True:
        raise HTTPException(status_code=401, detail="Google email is not verified")

    email = str(info.get("email") or "").strip().lower()
    if not email or "@" not in email:
        raise HTTPException(status_code=401, detail="Google account email is unavailable")

    name = str(info.get("name") or "").strip()
    return GoogleTokenClaims(email=email, name=name)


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


def _parse_time(time_str: str) -> time:
    """Parse HH:MM format string to time object"""
    try:
        parts = time_str.strip().split(":")
        if len(parts) != 2:
            raise ValueError("Invalid time format")
        hour = int(parts[0])
        minute = int(parts[1])
        if hour < 0 or hour > 23 or minute < 0 or minute > 59:
            raise ValueError("Hour must be 0-23, minute must be 0-59")
        return time(hour, minute)
    except (ValueError, AttributeError) as e:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid time format. Expected HH:MM (24-hour). Error: {str(e)}",
        )


DOCTOR_ID_PREFIX = "doc-"


def _next_doctor_id(db: Session) -> str:
    """Next sequential doctor id (doc-1, doc-2, ...) derived from the DB, never hard-coded."""
    highest = 0
    for (existing_id,) in db.query(Doctor.id).all():
        raw = str(existing_id or "")
        if not raw.startswith(DOCTOR_ID_PREFIX):
            continue
        suffix = raw[len(DOCTOR_ID_PREFIX):]
        if suffix.isdigit():
            highest = max(highest, int(suffix))
    return f"{DOCTOR_ID_PREFIX}{highest + 1}"


@router.post("/doctors/register", response_model=AuthenticatedIdentityOut, status_code=status.HTTP_201_CREATED)
def register_doctor(
    payload: DoctorRegisterRequest,
    db: Session = Depends(get_db),
):
    """
    Allow a new doctor to self-register on the platform.
    The doctor id is generated sequentially from the existing records (doc-9, doc-10, ...).
    """
    email_normalized = payload.email.strip().lower()
    logger.info("Doctor registration email=%s name=%s", email_normalized, payload.name)

    # Check if email already exists
    existing = db.query(Doctor).filter(
        func.lower(Doctor.email) == email_normalized
    ).first()
    if existing:
        logger.warning("Doctor registration failed - email already registered: %s", email_normalized)
        raise HTTPException(
            status_code=409,
            detail="Email already registered as a doctor",
        )

    # Parse availability times
    available_from = _parse_time(payload.available_from)
    available_to = _parse_time(payload.available_to)

    if available_from >= available_to:
        raise HTTPException(
            status_code=400,
            detail="available_from must be before available_to",
        )

    base_fields = dict(
        name=payload.name.strip(),
        email=email_normalized,
        password_hash=hash_password(payload.password),
        specialization=payload.specialization.strip(),
        clinic=payload.clinic.strip(),
        initials=payload.initials.strip(),
        fee=payload.fee,
        experience_years=payload.experience_years,
        experience_months=payload.experience_months,
        about=payload.about.strip(),
        available_from=available_from,
        available_to=available_to,
        rating=0.0,  # New doctors start with no rating
        recommendation=0,
        photo=None,
        resume_image=None,
        certificate_image=None,
    )

    # Retry protects against two registrations racing for the same generated id.
    new_doctor: Optional[Doctor] = None
    for attempt in range(5):
        candidate = Doctor(id=_next_doctor_id(db), **base_fields)
        db.add(candidate)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            if db.query(Doctor).filter(func.lower(Doctor.email) == email_normalized).first():
                raise HTTPException(status_code=409, detail="Email already registered as a doctor")
            logger.warning("Doctor id collision on attempt %s - retrying", attempt + 1)
            continue
        db.refresh(candidate)
        new_doctor = candidate
        break

    if new_doctor is None:
        raise HTTPException(status_code=500, detail="Could not allocate a doctor id, please retry")

    logger.info("Doctor registered successfully: id=%s email=%s", new_doctor.id, email_normalized)

    return _authenticated(_doctor_identity(new_doctor))


@router.post("/doctors/login", response_model=AuthenticatedIdentityOut)
def login_doctor(
    payload: DoctorLoginRequest,
    db: Session = Depends(get_db),
):
    """Log a doctor in with the email/password used at registration."""
    email_normalized = payload.email.strip().lower()
    logger.info("Doctor login attempt email=%s", email_normalized)

    doctor = db.query(Doctor).filter(func.lower(Doctor.email) == email_normalized).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="No doctor account found for that email")

    if not doctor.password_hash:
        # Doctors seeded before password support still use the id/email identity flow.
        raise HTTPException(
            status_code=409,
            detail="This doctor account has no password set. Continue with your doctor ID or email.",
        )

    if not verify_password(payload.password, doctor.password_hash):
        logger.warning("Doctor login failed - bad password for %s", email_normalized)
        raise HTTPException(status_code=401, detail="Incorrect email or password")

    return _authenticated(_doctor_identity(doctor))


@router.post("/auth/google/provider", response_model=AuthenticatedIdentityOut)
def google_auth_provider(
    payload: GoogleProviderAuthRequest,
    db: Session = Depends(get_db),
):
    """Authenticate doctor/care provider with a verified Google ID token."""
    claims = _verify_google_id_token(payload.id_token)
    email_normalized = claims.email
    display_name = (payload.name or claims.name or "").strip()

    if payload.role == "doctor":
        doctor = db.query(Doctor).filter(func.lower(Doctor.email) == email_normalized).first()

        if payload.mode == "login":
            if not doctor:
                raise HTTPException(
                    status_code=404,
                    detail="No doctor account found for this Google email. Please sign up first.",
                )
            return _authenticated(_doctor_identity(doctor))

        if doctor:
            raise HTTPException(status_code=409, detail="Email already registered as a doctor")

        specialization = (payload.specialization or "").strip()
        if not specialization:
            raise HTTPException(status_code=400, detail="Specialization is required for doctor signup")

        doctor_name = display_name or "Doctor"
        base_fields = dict(
            name=doctor_name,
            email=email_normalized,
            password_hash=None,
            specialization=specialization,
            clinic="",
            initials="",
            fee=500,
            experience_years=0,
            experience_months=0,
            about="",
            available_from=_parse_time("09:00"),
            available_to=_parse_time("18:00"),
            rating=0.0,
            recommendation=0,
            photo=None,
            resume_image=None,
            certificate_image=None,
        )

        created: Optional[Doctor] = None
        for _ in range(5):
            candidate = Doctor(id=_next_doctor_id(db), **base_fields)
            db.add(candidate)
            try:
                db.commit()
            except IntegrityError:
                db.rollback()
                existing = db.query(Doctor).filter(func.lower(Doctor.email) == email_normalized).first()
                if existing:
                    raise HTTPException(status_code=409, detail="Email already registered as a doctor")
                continue
            db.refresh(candidate)
            created = candidate
            break

        if created is None:
            raise HTTPException(status_code=500, detail="Could not allocate a doctor id, please retry")

        return _authenticated(_doctor_identity(created))

    nurse = db.query(Nurse).filter(func.lower(Nurse.email) == email_normalized).first()

    if payload.mode == "login":
        if not nurse:
            raise HTTPException(
                status_code=404,
                detail="No nurse/caretaker account found for this Google email. Please sign up first.",
            )
        return _authenticated(_nurse_identity(nurse))

    if nurse:
        raise HTTPException(status_code=409, detail="Email already registered as a nurse/caretaker")

    nurse_name = display_name or "Care staff"
    new_nurse = Nurse(
        id=f"nurse-{str(uuid4())[:8]}",
        name=nurse_name,
        email=email_normalized,
        role="Nurse",
        clinic="",
        initials="",
        fee=400,
        experience_years=0,
        experience_months=0,
        about="",
        available_from=_parse_time("09:00"),
        available_to=_parse_time("18:00"),
        rating=0.0,
        recommendation=0,
        photo=None,
        certificate_image=None,
    )

    db.add(new_nurse)
    db.commit()
    db.refresh(new_nurse)
    return _authenticated(_nurse_identity(new_nurse))


@router.put("/nurses/{nurse_id}", response_model=IdentityOut)
def update_nurse_profile(
    nurse_id: str,
    payload: NurseProfileUpdateRequest,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_provider),
):
    """Update the authenticated nurse/caretaker's own profile."""
    require_provider_self(current, CARE_ROLE, nurse_id)

    nurse = db.query(Nurse).filter(Nurse.id == nurse_id).first()
    if not nurse:
        raise HTTPException(status_code=404, detail="Nurse not found")

    data = payload.model_dump(exclude_unset=True, exclude_none=True)
    new_email = data.pop("email", None)
    if new_email and new_email != (nurse.email or "").lower():
        taken = db.query(Nurse).filter(
            func.lower(Nurse.email) == new_email,
            Nurse.id != nurse.id,
        ).first()
        if taken:
            raise HTTPException(status_code=409, detail="Email already registered as a nurse")
        nurse.email = new_email

    available_from = _parse_time(data.pop("available_from")) if "available_from" in data else nurse.available_from
    available_to = _parse_time(data.pop("available_to")) if "available_to" in data else nurse.available_to
    if available_from and available_to and available_from >= available_to:
        raise HTTPException(status_code=400, detail="available_from must be before available_to")
    nurse.available_from = available_from
    nurse.available_to = available_to

    for field in ("name", "role", "clinic", "initials", "about"):
        if field in data:
            value = str(data[field]).strip()
            if field in ("name", "role") and not value:
                raise HTTPException(status_code=400, detail=f"{field} cannot be empty")
            setattr(nurse, field, value)

    for field in ("fee", "experience_years", "experience_months"):
        if field in data:
            setattr(nurse, field, data[field])

    db.commit()
    db.refresh(nurse)
    return _nurse_identity(nurse)


@router.put("/doctors/{doctor_id}", response_model=IdentityOut)
def update_doctor_profile(
    doctor_id: str,
    payload: DoctorProfileUpdateRequest,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_provider),
):
    """Update the authenticated doctor's own profile.

    Authorization comes from the bearer token only; doctor_id in the URL is never trusted.
    """
    require_provider_self(current, DOCTOR_ROLE, doctor_id)

    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    data = payload.model_dump(exclude_unset=True, exclude_none=True)

    new_email = data.pop("email", None)
    if new_email and new_email != (doctor.email or "").lower():
        taken = db.query(Doctor).filter(
            func.lower(Doctor.email) == new_email,
            Doctor.id != doctor.id,
        ).first()
        if taken:
            raise HTTPException(status_code=409, detail="Email already registered as a doctor")
        doctor.email = new_email

    available_from = _parse_time(data.pop("available_from")) if "available_from" in data else doctor.available_from
    available_to = _parse_time(data.pop("available_to")) if "available_to" in data else doctor.available_to
    if available_from and available_to and available_from >= available_to:
        raise HTTPException(status_code=400, detail="available_from must be before available_to")
    doctor.available_from = available_from
    doctor.available_to = available_to

    for field in ("name", "specialization", "clinic", "initials", "about"):
        if field in data:
            value = str(data[field]).strip()
            if field in ("name", "specialization") and not value:
                raise HTTPException(status_code=400, detail=f"{field} cannot be empty")
            setattr(doctor, field, value)

    for field in ("fee", "experience_years", "experience_months"):
        if field in data:
            setattr(doctor, field, data[field])

    db.commit()
    db.refresh(doctor)
    logger.info("Doctor profile updated: id=%s", doctor.id)

    return _doctor_identity(doctor)


@router.post("/nurses/register", response_model=AuthenticatedIdentityOut, status_code=status.HTTP_201_CREATED)
def register_nurse(
    payload: NurseRegisterRequest,
    db: Session = Depends(get_db),
):
    """
    Allow a new nurse/caretaker to self-register on the platform.
    Generates a unique nurse ID based on email.
    """
    email_normalized = payload.email.strip().lower()
    logger.info("Nurse registration email=%s name=%s role=%s", email_normalized, payload.name, payload.role)
    
    # Check if email already exists
    existing = db.query(Nurse).filter(
        Nurse.email.ilike(email_normalized)
    ).first()
    if existing:
        logger.warning("Nurse registration failed - email already registered: %s", email_normalized)
        raise HTTPException(
            status_code=409,
            detail="Email already registered as a nurse/caretaker",
        )
    
    # Generate unique nurse ID (format: nurse-{uuid prefix})
    nurse_id = f"nurse-{str(uuid4())[:8]}"
    
    # Parse availability times
    available_from = _parse_time(payload.available_from)
    available_to = _parse_time(payload.available_to)
    
    if available_from >= available_to:
        raise HTTPException(
            status_code=400,
            detail="available_from must be before available_to",
        )
    
    # Create new nurse record
    new_nurse = Nurse(
        id=nurse_id,
        name=payload.name.strip(),
        email=email_normalized,
        role=payload.role.strip(),
        clinic=payload.clinic.strip(),
        initials=payload.initials.strip(),
        fee=payload.fee,
        experience_years=payload.experience_years,
        experience_months=payload.experience_months,
        about=payload.about.strip(),
        available_from=available_from,
        available_to=available_to,
        rating=0.0,  # New nurses start with no rating
        recommendation=0,
        photo=None,
        certificate_image=None,
    )
    
    db.add(new_nurse)
    db.commit()
    db.refresh(new_nurse)
    
    logger.info("Nurse registered successfully: id=%s email=%s", nurse_id, email_normalized)
    
    return _authenticated(_nurse_identity(new_nurse))
