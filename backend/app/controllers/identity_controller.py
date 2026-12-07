from typing import List, Literal, Optional
from datetime import datetime, time, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.auth import (
    CARE_ROLE,
    CurrentProvider,
    DOCTOR_ROLE,
    PATIENT_ROLE,
    get_current_approved_doctor,
    get_current_patient,
    get_current_provider,
    require_provider_self,
)
from app.core.doctor_verification import (
    VERIFICATION_PENDING,
    VERIFICATION_UNSUBMITTED,
    normalize_status,
    save_license_document,
    verification_public_payload,
)
from app.core.care_verification import delete_care_certificate, save_care_certificate
from app.core.config import settings
from app.core.google_oauth import (
    GoogleOAuthClient,
    GoogleOAuthError,
    exchange_and_verify_authorization_code,
    verify_id_token,
)
from app.core.logging_config import get_logger
from app.core.normalization import normalize_indian_phone
from app.core.security import create_access_token, hash_password, verify_password
from app.db.database import get_db
from app.models.AppointmentRequest import AppointmentRequest
from app.models.doctor import Doctor
from app.models.nurse import Nurse
from app.models.patient import Patient
from app.models.nurse_booking import NurseBooking
from app.models.privacy import ConsentRecord, PrivacyAuditLog, PrivacyRequest
from app.controllers.privacy_controller import PRIVACY_NOTICE_VERSION

router = APIRouter(prefix="/api", tags=["identity"])
logger = get_logger("identity")


class IdentityOut(BaseModel):
    role: str  # doctor | care
    id: str
    name: str
    email: str = ""
    phone: str = ""
    title: str = ""  # specialization or Nurse/Caretaker
    verification_status: str = "approved"
    license_number: str = ""
    verification_rejection_reason: str = ""
    service_areas: list[str] = []
    privacy_onboarding_required: bool = False


class DoctorVerificationOut(BaseModel):
    doctor_id: str
    name: str
    email: str = ""
    license_number: str = ""
    license_document_url: str = ""
    license_document_name: str = ""
    verification_status: str
    verification_submitted_at: str = ""
    verification_reviewed_at: str = ""
    verification_rejection_reason: str = ""
    service_areas: list[str] = []

class CareVerificationOut(BaseModel):
    nurse_id: str
    name: str
    email: str = ""
    role: str
    qualification: str = ""
    experience: str = ""
    certificate_url: str = ""
    certificate_name: str = ""
    verification_status: str
    verification_submitted_at: str = ""
    verification_reviewed_at: str = ""
    verification_rejection_reason: str = ""
    service_areas: list[str] = []
class AuthenticatedIdentityOut(IdentityOut):
    """Identity plus the bearer token the client must send on protected calls."""

    access_token: str
    token_type: str = "bearer"


class GoogleCallbackRequest(BaseModel):
    """Authorization response values required for server-side Google OAuth exchange."""

    code: str = Field(min_length=1, max_length=4096)
    code_verifier: str = Field(alias="codeVerifier", min_length=43, max_length=128)
    platform: Literal["web", "android", "ios"]
    role: Literal["patient", "doctor", "care"]
    # The redirect URI the app used in the authorization request. Google requires the
    # token exchange to repeat it exactly; it is only honoured if allow-listed.
    redirect_uri: Optional[str] = Field(default=None, alias="redirectUri", max_length=300)
    specialization: Optional[str] = Field(default=None, max_length=100)
    care_role: Optional[str] = Field(default=None, alias="careRole", max_length=100)


class GoogleNativeSignInRequest(BaseModel):
    id_token: str = Field(min_length=1, max_length=8192)
    role: Literal["patient", "doctor", "care"]
    specialization: Optional[str] = Field(default=None, max_length=100)
    care_role: Optional[str] = Field(default=None, max_length=100)


class DoctorRegisterRequest(BaseModel):
    """Doctor self-registration. Specialization is optional and can be completed later."""
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=6, max_length=128)
    specialization: str = Field(default="", max_length=100, description="Optional; can be completed later")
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

    @field_validator("name")
    @classmethod
    def validate_not_blank(cls, v):
        if not v or not v.strip():
            raise ValueError("This field is required")
        return v.strip()

    @field_validator("specialization")
    @classmethod
    def normalize_specialization(cls, v):
        return (v or "").strip()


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
    service_areas: Optional[list[str]] = Field(default=None, description="Service area IDs")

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
    service_areas: Optional[list[str]] = Field(default=None, description="Service area IDs")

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
    password: str = Field(min_length=6, max_length=128)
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


class NurseLoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v):
        if not v or "@" not in v:
            raise ValueError("Invalid email format")
        return v.strip().lower()


class IdentityResolveResponse(BaseModel):
    match: Optional[IdentityOut] = None
    doctors: List[IdentityOut] = []
    care_staff: List[IdentityOut] = []


class PatientDataDeletionRequest(BaseModel):
    phone: str = Field(default="", max_length=20)
    email: str = Field(default="", max_length=120)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v):
        return (v or "").strip().lower()


class PatientDataDeletionResponse(BaseModel):
    deleted_doctor_bookings: int
    deleted_nurse_bookings: int
    request_id: int = 0
    status: str = "submitted"


class PatientRegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: Optional[str] = Field(default="", max_length=120)
    phone: str = Field(min_length=10, max_length=20)
    password: str = Field(min_length=6, max_length=128)
    privacy_notice_version: str = Field(default="", max_length=50)
    accept_privacy_notice: bool = False
    marketing_consent: bool = False

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        return (value or "").strip().lower()

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value):
        return value.strip()


class PatientLoginRequest(BaseModel):
    email: Optional[str] = Field(default="", max_length=120)
    phone: Optional[str] = Field(default="", max_length=20)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        return (value or "").strip().lower()


def _doctor_identity(d: Doctor) -> IdentityOut:
    import json
    service_areas = []
    try:
        service_areas = json.loads(d.service_areas) if d.service_areas else []
    except (json.JSONDecodeError, TypeError):
        service_areas = []

    return IdentityOut(
        role="doctor",
        id=d.id,
        name=d.name,
        email=d.email or "",
        title=d.specialization or "Doctor",
        verification_status=normalize_status(d.verification_status),
        license_number=d.license_number or "",
        verification_rejection_reason=d.verification_rejection_reason or "",
        service_areas=service_areas,
    )


def _nurse_identity(n: Nurse) -> IdentityOut:
    import json
    service_areas = []
    try:
        service_areas = json.loads(n.service_areas) if n.service_areas else []
    except (json.JSONDecodeError, TypeError):
        service_areas = []

    return IdentityOut(
        role="care",
        id=n.id,
        name=n.name,
        email=n.email or "",
        title=n.role or "Care staff",
        verification_status=n.verification_status or "pending",
        verification_rejection_reason=n.verification_rejection_reason or "",
        service_areas=service_areas,
    )


def _patient_identity(patient: Patient) -> IdentityOut:
    return IdentityOut(
        role="patient",
        id=str(patient.id),
        name=patient.name,
        email=patient.email or "",
        phone=patient.phone_no or "",
        title="Patient",
        privacy_onboarding_required=bool(patient.privacy_onboarding_required),
    )


def _ensure_patient_privacy_onboarding(db: Session, patient: Patient) -> None:
    required = db.query(ConsentRecord.purpose).filter(
        ConsentRecord.patient_id == patient.id,
        ConsentRecord.purpose.in_({"account", "healthcare", "provider_sharing"}),
        ConsentRecord.granted == 1,
        ConsentRecord.version == PRIVACY_NOTICE_VERSION,
    ).all()
    patient.privacy_onboarding_required = (
        0 if {row[0] for row in required} == {"account", "healthcare", "provider_sharing"} else 1
    )


def _authenticated(identity: IdentityOut) -> AuthenticatedIdentityOut:
    return AuthenticatedIdentityOut(
        **identity.model_dump(),
        access_token=create_access_token(identity.id, identity.role),
    )


def _allowed_google_redirects(configured: str) -> set[str]:
    """Redirect URIs the server will repeat in the token exchange for one platform."""
    allowed = {configured} if configured else set()
    allowed.update(
        uri.strip()
        for uri in settings.GOOGLE_EXTRA_REDIRECT_URIS.split(",")
        if uri.strip()
    )
    if settings.DEBUG:
        # Local Expo web dev server (same origins CORS allows in debug).
        allowed.update(
            {
                "http://localhost:8081",
                "http://localhost:8081/oauthredirect",
                "http://127.0.0.1:8081",
                "http://127.0.0.1:8081/oauthredirect",
            }
        )
    return allowed


def _google_client_for_platform(
    platform: str, requested_redirect_uri: Optional[str] = None
) -> GoogleOAuthClient:
    if platform == "web":
        client_id = settings.GOOGLE_WEB_CLIENT_ID
        client_secret = settings.GOOGLE_WEB_CLIENT_SECRET
        configured = settings.GOOGLE_WEB_REDIRECT_URI
    elif platform == "android":
        client_id = settings.GOOGLE_ANDROID_CLIENT_ID
        client_secret = ""
        configured = settings.GOOGLE_ANDROID_REDIRECT_URI
    else:
        client_id = settings.GOOGLE_IOS_CLIENT_ID
        client_secret = ""
        configured = settings.GOOGLE_IOS_REDIRECT_URI

    redirect_uri = configured
    if requested_redirect_uri and requested_redirect_uri != configured:
        if requested_redirect_uri in _allowed_google_redirects(configured):
            redirect_uri = requested_redirect_uri
        else:
            logger.warning(
                "Ignoring non-allow-listed Google redirect URI for %s: %s",
                platform,
                requested_redirect_uri,
            )
    return GoogleOAuthClient(
        client_id=client_id,
        client_secret=client_secret,
        redirect_uri=redirect_uri,
    )


def _account_for_google_id(db: Session, role: str, google_id: str):
    model = {"patient": Patient, "doctor": Doctor, "care": Nurse}[role]
    return db.query(model).filter(model.google_id == google_id).first()


def _account_for_email_in_role(db: Session, role: str, email: str):
    """Find an account with the given email in the same role."""
    model = {"patient": Patient, "doctor": Doctor, "care": Nurse}[role]
    normalized_email = email.strip().lower()
    return (
        db.query(model)
        .filter(func.lower(func.trim(model.email)) == normalized_email)
        .first()
    )


def _email_is_claimed_by_different_role(db: Session, role: str, email: str) -> bool:
    """Check if email is claimed by a DIFFERENT role."""
    normalized_email = email.strip().lower()
    other_models = {"patient": (Doctor, Nurse), "doctor": (Patient, Nurse), "care": (Patient, Doctor)}[role]
    for model in other_models:
        if (
            db.query(model.id)
            .filter(func.lower(func.trim(model.email)) == normalized_email)
            .first()
        ):
            return True
    return False


def _google_id_is_claimed_by_different_role(db: Session, role: str, google_id: str) -> bool:
    """Google subjects are globally owned by one Cuure account role."""
    other_models = {"patient": (Doctor, Nurse), "doctor": (Patient, Nurse), "care": (Patient, Doctor)}[role]
    return any(
        db.query(model.id).filter(model.google_id == google_id).first()
        for model in other_models
    )



@router.post("/auth/google/callback", response_model=AuthenticatedIdentityOut)
def google_callback(payload: GoogleCallbackRequest, db: Session = Depends(get_db)):
    """Exchange a Google authorization code, verify its identity, then issue a Cuure JWT.
    
    If the Google email belongs to an existing account of the SAME role, authenticate it.
    If the Google email belongs to a DIFFERENT role, return 409 conflict.
    If the email is new, create a new account.
    """
    try:
        identity = exchange_and_verify_authorization_code(
            payload.code,
            payload.code_verifier,
            _google_client_for_platform(payload.platform, payload.redirect_uri),
        )
    except GoogleOAuthError as error:
        status_code = (
            status.HTTP_503_SERVICE_UNAVAILABLE
            if error.error_code in {"provider_unavailable", "server_configuration"}
            else status.HTTP_401_UNAUTHORIZED
        )
        logger.warning(
            "Google sign-in failed (platform=%s, reason=%s)", payload.platform, error.error_code
        )
        raise HTTPException(status_code=status_code, detail="Google authentication failed") from error

    identity_email = _normalized_email(identity.email)

    # Check if already linked via this Google ID
    existing = _account_for_google_id(db, payload.role, identity.google_id)
    if existing:
        logger.info("Google ID already linked to %s account", payload.role)
        if payload.role == "patient":
            _ensure_patient_privacy_onboarding(db, existing)
            db.commit()
            return _authenticated(_patient_identity(existing))
        if payload.role == "doctor":
            return _authenticated(_doctor_identity(existing))
        return _authenticated(_nurse_identity(existing))

    # A verified Google subject cannot be linked to another account role.
    if _google_id_is_claimed_by_different_role(db, payload.role, identity.google_id):
        logger.warning(
            "Google ID already linked to a different role (requested=%s)", payload.role
        )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Google account is already linked to a different account role.",
        )

    # Check if email exists in the SAME role (existing account without Google link)
    account_same_role = _account_for_email_in_role(db, payload.role, identity_email)
    if account_same_role:
        # Link Google to existing account of the same role
        logger.info("Google identity matches an existing account - linking Google auth")
        account_same_role.google_id = identity.google_id
        account_same_role.google_email_verified = 1
        account_same_role.auth_provider = "google"
        account_same_role.oauth_verified_at = datetime.now(timezone.utc).isoformat()
        db.commit()
        db.refresh(account_same_role)
        
        if payload.role == "patient":
            _ensure_patient_privacy_onboarding(db, account_same_role)
            db.commit()
            return _authenticated(_patient_identity(account_same_role))
        if payload.role == "doctor":
            return _authenticated(_doctor_identity(account_same_role))
        return _authenticated(_nurse_identity(account_same_role))

    # Check if email exists in a DIFFERENT role
    if _email_is_claimed_by_different_role(db, payload.role, identity_email):
        logger.warning("Google identity already used for a different role")
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account already exists for this email. Sign in using its existing method.",
        )

    # Create new account for this email and role
    verified_at = datetime.now(timezone.utc).isoformat()
    if payload.role == "patient":
        account = Patient(
            name=identity.name or "Cuure Member",
            email=identity_email,
            age=0,
            phone_no="",
            auth_provider="google",
            google_id=identity.google_id,
            google_email_verified=1,
            oauth_verified_at=verified_at,
            privacy_onboarding_required=1,
        )
        account_identity = _patient_identity
    elif payload.role == "doctor":
        specialization = (payload.specialization or "").strip()
        account = Doctor(
            id=_next_doctor_id(db),
            name=identity.name or "Doctor",
            email=identity.email,
            specialization=specialization,
            auth_provider="google",
            google_id=identity.google_id,
            google_email_verified=1,
            oauth_verified_at=verified_at,
            verification_status=VERIFICATION_UNSUBMITTED,
        )
        account_identity = _doctor_identity
    else:
        account = Nurse(
            id=f"nurse-{str(uuid4())[:8]}",
            name=identity.name or "Care staff",
            email=identity.email,
            role=(payload.care_role or "Caretaker").strip() or "Caretaker",
            auth_provider="google",
            google_id=identity.google_id,
            google_email_verified=1,
            oauth_verified_at=verified_at,
verification_status=VERIFICATION_UNSUBMITTED,
verification_submitted_at=None,
            verification_reviewed_at=None,
            verification_rejection_reason="",
        )
        account_identity = _nurse_identity

    db.add(account)
    try:
        db.commit()
        logger.info("Created new %s account via Google", payload.role)
    except IntegrityError as error:
        db.rollback()
        logger.warning("Google authentication account creation conflicted for role=%s", payload.role)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account already exists for this Google identity or email.",
        ) from error
    db.refresh(account)
    return _authenticated(account_identity(account))


@router.post("/auth/google/native", response_model=AuthenticatedIdentityOut)
def google_native_sign_in(
    payload: GoogleNativeSignInRequest,
    db: Session = Depends(get_db),
):
    """Verify a native Google ID token and issue a Cuure JWT."""
    try:
        identity = verify_id_token(
            payload.id_token,
            settings.GOOGLE_WEB_CLIENT_ID,
        )
    except GoogleOAuthError as error:
        status_code = (
            status.HTTP_503_SERVICE_UNAVAILABLE
            if error.error_code in {"provider_unavailable", "server_configuration"}
            else status.HTTP_401_UNAUTHORIZED
        )
        logger.warning(
            "Native Google sign-in failed (reason=%s)", error.error_code
        )
        raise HTTPException(
            status_code=status_code,
            detail="Google authentication failed",
        ) from error

    identity_email = _normalized_email(identity.email)

    # Authenticate an account already linked to this Google identity.
    existing = _account_for_google_id(db, payload.role, identity.google_id)
    if existing:
        if payload.role == "patient":
            _ensure_patient_privacy_onboarding(db, existing)
            db.commit()
            return _authenticated(_patient_identity(existing))
        if payload.role == "doctor":
            return _authenticated(_doctor_identity(existing))
        return _authenticated(_nurse_identity(existing))

    # Never allow the same Google identity to belong to different roles.
    if _google_id_is_claimed_by_different_role(
        db, payload.role, identity.google_id
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Google account is already linked to a different account role.",
        )

    # Link an existing account with the same role and email.
    account = _account_for_email_in_role(db, payload.role, identity_email)
    if account:
        account.google_id = identity.google_id
        account.google_email_verified = 1
        account.auth_provider = "google"
        account.oauth_verified_at = datetime.now(timezone.utc).isoformat()
        db.commit()
        db.refresh(account)

        if payload.role == "patient":
            _ensure_patient_privacy_onboarding(db, account)
            db.commit()
            return _authenticated(_patient_identity(account))
        if payload.role == "doctor":
            return _authenticated(_doctor_identity(account))
        return _authenticated(_nurse_identity(account))

    # Avoid silently creating another role for an existing email.
    if _email_is_claimed_by_different_role(
        db, payload.role, identity_email
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account already exists for this email. Sign in using its existing method.",
        )

    verified_at = datetime.now(timezone.utc).isoformat()

    if payload.role == "patient":
        account = Patient(
            name=identity.name or "Cuure Member",
            email=identity_email,
            age=0,
            phone_no="",
            auth_provider="google",
            google_id=identity.google_id,
            google_email_verified=1,
            oauth_verified_at=verified_at,
        )
        identity_builder = _patient_identity

    elif payload.role == "doctor":
        account = Doctor(
            id=_next_doctor_id(db),
            name=identity.name or "Doctor",
            email=identity_email,
            specialization=(payload.specialization or "").strip(),
            auth_provider="google",
            google_id=identity.google_id,
            google_email_verified=1,
            oauth_verified_at=verified_at,
            verification_status=VERIFICATION_UNSUBMITTED,
        )
        identity_builder = _doctor_identity

    else:
        account = Nurse(
            id=f"nurse-{str(uuid4())[:8]}",
            name=identity.name or "Care staff",
            email=identity_email,
            role=(payload.care_role or "Caretaker").strip() or "Caretaker",
            auth_provider="google",
            google_id=identity.google_id,
            google_email_verified=1,
            oauth_verified_at=verified_at,
            verification_status=VERIFICATION_UNSUBMITTED,
            verification_submitted_at=None,
            verification_reviewed_at=None,
            verification_rejection_reason="",
        )
        identity_builder = _nurse_identity

    db.add(account)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        logger.warning(
            "Native Google account creation conflicted for role=%s",
            payload.role,
        )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account already exists for this Google identity or email.",
        ) from error

    db.refresh(account)
    return _authenticated(identity_builder(account))

def _patient_by_login(db: Session, email: str, phone: str) -> Optional[Patient]:
    normalized_email = _normalized_email(email)
    normalized_phone = _normalized_phone(phone)
    query = db.query(Patient)
    if normalized_email:
        patient = query.filter(func.lower(func.trim(Patient.email)) == normalized_email).first()
        if patient:
            return patient
    if normalized_phone:
        for patient in query.all():
            if _normalized_phone(patient.phone_no) == normalized_phone:
                return patient
    return None


@router.post("/patients/register", response_model=AuthenticatedIdentityOut, status_code=status.HTTP_201_CREATED)
def register_patient(payload: PatientRegisterRequest, db: Session = Depends(get_db)):
    if not payload.accept_privacy_notice or payload.privacy_notice_version != PRIVACY_NOTICE_VERSION:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must review and accept the current privacy notice",
        )
    normalized_phone = _normalized_phone(payload.phone)
    if len(normalized_phone) != 10:
        raise HTTPException(status_code=400, detail="Phone number must contain 10 digits")
    existing = _patient_by_login(db, payload.email, normalized_phone)
    if existing:
        if existing.password_hash:
            raise HTTPException(status_code=409, detail="Patient account already exists")
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This patient record requires verified account recovery before password setup",
        )

    account = Patient(
        name=payload.name,
        email=payload.email,
        age=0,
        phone_no=normalized_phone,
        password_hash=hash_password(payload.password),
        auth_provider="password",
    )
    db.add(account)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="Patient account already exists") from error
    db.refresh(account)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    db.add_all(
        [
            ConsentRecord(
                patient_id=account.id,
                purpose="account",
                version=payload.privacy_notice_version,
                granted=1,
                granted_at=now,
            ),
            ConsentRecord(
                patient_id=account.id,
                purpose="healthcare",
                version=payload.privacy_notice_version,
                granted=1,
                granted_at=now,
            ),
            ConsentRecord(
                patient_id=account.id,
                purpose="provider_sharing",
                version=payload.privacy_notice_version,
                granted=1,
                granted_at=now,
            ),
            ConsentRecord(
                patient_id=account.id,
                purpose="marketing",
                version=payload.privacy_notice_version,
                granted=1 if payload.marketing_consent else 0,
                granted_at=now if payload.marketing_consent else None,
                withdrawn_at=None if payload.marketing_consent else now,
            ),
        ]
    )
    db.commit()
    return _authenticated(_patient_identity(account))


@router.post("/patients/login", response_model=AuthenticatedIdentityOut)
def login_patient(payload: PatientLoginRequest, db: Session = Depends(get_db)):
    patient = _patient_by_login(db, payload.email, payload.phone)
    if not patient:
        raise HTTPException(status_code=404, detail="No patient account found")
    if not patient.password_hash:
        raise HTTPException(status_code=409, detail="Patient account needs password setup")
    if not verify_password(payload.password, patient.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email, phone, or password")
    return _authenticated(_patient_identity(patient))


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


@router.delete("/account/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_provider_account(
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_provider),
):
    if current.role == DOCTOR_ROLE:
        provider = db.query(Doctor).filter(Doctor.id == current.id).first()
        provider_label = "doctor"
    else:
        provider = db.query(Nurse).filter(Nurse.id == current.id).first()
        provider_label = "care"

    if not provider:
        raise HTTPException(status_code=404, detail=f"{provider_label.title()} account not found")

    db.delete(provider)
    db.commit()
    logger.warning("Deleted %s self-service account id=%s", provider_label, current.id)


@router.post("/account/delete-patient-data", response_model=PatientDataDeletionResponse)
def delete_patient_data(
    payload: PatientDataDeletionRequest,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_patient),
):
    patient = db.query(Patient).filter(Patient.id == int(current.id)).first()
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient account not found")

    phone = _normalized_phone(patient.phone_no)
    email = _normalized_email(patient.email)
    requested_phone = _normalized_phone(payload.phone)
    requested_email = _normalized_email(payload.email)
    if requested_phone and requested_phone != phone or requested_email and requested_email != email:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Identity does not match account")

    doctor_rows = db.query(AppointmentRequest).all()
    nurse_rows = db.query(NurseBooking).all()
    doctor_matches = [
        row for row in doctor_rows
        if (phone and _normalized_phone(row.patient_phone) == phone)
        or (email and _normalized_email(row.patient_email) == email)
    ]
    nurse_matches = [
        row for row in nurse_rows
        if (phone and _normalized_phone(row.patient_phone) == phone)
        or (email and _normalized_email(row.patient_email) == email)
    ]

    deletion_request = PrivacyRequest(
        patient_id=int(current.id),
        request_type="deletion",
        description="Legacy account deletion request",
        retention_summary=(
            "Booking data is eligible for deletion after authorised review. "
            "Medical, payment, tax, safety, and dispute records require retention review."
        ),
    )
    db.add(deletion_request)
    db.flush()
    db.add(
        PrivacyAuditLog(
            actor_id=current.id,
            actor_role=current.role,
            action="privacy_request_created",
            target_patient_id=int(current.id),
            object_type="privacy_request",
            object_id=str(deletion_request.id),
        )
    )
    db.commit()

    logger.warning(
        "Created patient deletion request patient_id=%s eligible_doctor_bookings=%s eligible_nurse_bookings=%s",
        current.id,
        len(doctor_matches),
        len(nurse_matches),
    )
    return PatientDataDeletionResponse(
        deleted_doctor_bookings=0,
        deleted_nurse_bookings=0,
        request_id=deletion_request.id,
        status=deletion_request.status,
    )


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


def _normalized_phone(value: str) -> str:
    return normalize_indian_phone(value)


def _normalized_email(value: str) -> str:
    return (value or "").strip().lower()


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


@router.get("/doctors/me/verification", response_model=DoctorVerificationOut)
def get_my_doctor_verification(
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_provider),
):
    if current.role != DOCTOR_ROLE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Doctor account required")
    doctor = db.query(Doctor).filter(Doctor.id == current.id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")
    return DoctorVerificationOut(**verification_public_payload(doctor))


@router.post("/doctors/me/verification", response_model=DoctorVerificationOut)
async def submit_my_doctor_verification(
    license_number: str = Form(default=""),
    name: Optional[str] = Form(default=None),
    email: Optional[str] = Form(default=None),
    service_areas: list[str] = Form(default=[]),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_provider),
):
    from app.services.service_areas import deserialize_service_areas, validate_service_areas, serialize_service_areas

    if current.role != DOCTOR_ROLE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Doctor account required")
    doctor = db.query(Doctor).filter(Doctor.id == current.id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    status_now = normalize_status(doctor.verification_status)
    if status_now == VERIFICATION_PENDING:
        raise HTTPException(
            status_code=400,
            detail="Your verification is already under review. Please wait for admin approval.",
        )
    if status_now == "approved":
        raise HTTPException(status_code=400, detail="This doctor account is already verified.")

    # Validate service areas
    area_ids = deserialize_service_areas(service_areas)
    is_valid, error_msg = validate_service_areas(area_ids)
    if not is_valid:
        raise HTTPException(status_code=400, detail=error_msg)

    kmc = (license_number or "").strip()

    content = await file.read()
    document_url, document_name, storage_key, scan_status, scanned_at, scanner_version = save_license_document(doctor.id, file, content)

    if name and name.strip():
        doctor.name = name.strip()
    if email and email.strip():
        new_email = email.strip().lower()
        if "@" not in new_email:
            raise HTTPException(status_code=400, detail="Enter a valid email address.")
        if new_email != (doctor.email or "").lower():
            taken = db.query(Doctor).filter(
                func.lower(Doctor.email) == new_email,
                Doctor.id != doctor.id,
            ).first()
            if taken:
                raise HTTPException(status_code=409, detail="Email already registered as a doctor")
            doctor.email = new_email

    doctor.license_number = kmc
    doctor.license_document_url = document_url
    doctor.license_document_name = document_name
    doctor.license_document_storage_key = storage_key
    doctor.license_document_scan_status = scan_status
    doctor.license_document_scanned_at = scanned_at
    doctor.license_document_scanner_version = scanner_version
    doctor.service_areas = serialize_service_areas(area_ids)
    doctor.verification_status = VERIFICATION_PENDING
    doctor.verification_submitted_at = datetime.now(timezone.utc).isoformat()
    doctor.verification_reviewed_at = None
    doctor.verification_rejection_reason = ""
    db.commit()
    db.refresh(doctor)
    logger.info("Doctor verification submitted id=%s service_areas=%s", doctor.id, doctor.service_areas)
    return DoctorVerificationOut(**verification_public_payload(doctor))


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
    logger.info("Doctor registration attempt")

    # Check if email already exists
    existing = db.query(Doctor).filter(
        func.lower(Doctor.email) == email_normalized
    ).first()
    if existing:
        logger.warning("Doctor registration failed - email already registered")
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
        specialization=(payload.specialization or "").strip(),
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
        verification_status=VERIFICATION_UNSUBMITTED,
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

    logger.info("Doctor registered successfully")

    return _authenticated(_doctor_identity(new_doctor))


@router.post("/doctors/login", response_model=AuthenticatedIdentityOut)
def login_doctor(
    payload: DoctorLoginRequest,
    db: Session = Depends(get_db),
):
    """Log a doctor in with the email/password used at registration."""
    email_normalized = payload.email.strip().lower()
    logger.info("Doctor login attempt")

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
        logger.warning("Doctor login failed - bad password")
        raise HTTPException(status_code=401, detail="Incorrect email or password")

    return _authenticated(_doctor_identity(doctor))


@router.put("/nurses/{nurse_id}", response_model=IdentityOut)
def update_nurse_profile(
    nurse_id: str,
    payload: NurseProfileUpdateRequest,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_provider),
):
    """Update the authenticated nurse/caretaker's own profile."""
    from app.services.service_areas import validate_service_areas, serialize_service_areas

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

    # Handle service areas if provided
    if "service_areas" in data:
        area_ids = data.pop("service_areas")
        if area_ids:
            is_valid, error_msg = validate_service_areas(area_ids)
            if not is_valid:
                raise HTTPException(status_code=400, detail=error_msg)
            nurse.service_areas = serialize_service_areas(area_ids)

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
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    """Update the authenticated doctor's own profile.

    Authorization comes from the bearer token only; doctor_id in the URL is never trusted.
    Unverified doctors cannot edit the live doctor profile until admin approval.
    """
    require_provider_self(current, DOCTOR_ROLE, doctor_id)

    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    from app.services.service_areas import validate_service_areas, serialize_service_areas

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

    # Handle service areas if provided
    if "service_areas" in data:
        area_ids = data.pop("service_areas")
        if area_ids:
            is_valid, error_msg = validate_service_areas(area_ids)
            if not is_valid:
                raise HTTPException(status_code=400, detail=error_msg)
            doctor.service_areas = serialize_service_areas(area_ids)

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
    logger.info("Nurse registration attempt role=%s", payload.role)
    
    # Check if email already exists
    existing = db.query(Nurse).filter(
        Nurse.email.ilike(email_normalized)
    ).first()
    if existing:
        logger.warning("Nurse registration failed - email already registered")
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
        password_hash=hash_password(payload.password),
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
        auth_provider="password",

        # Nurse verification
# Nurse verification - documents not submitted yet
verification_status=VERIFICATION_UNSUBMITTED,
verification_submitted_at=None,
verification_reviewed_at=None,
verification_rejection_reason="",
    )
    
    db.add(new_nurse)
    db.commit()
    db.refresh(new_nurse)
    
    logger.info("Nurse registered successfully")
    
    return _authenticated(_nurse_identity(new_nurse))


@router.post("/nurses/login", response_model=AuthenticatedIdentityOut)
def login_nurse(payload: NurseLoginRequest, db: Session = Depends(get_db)):
    """Log a nurse/caretaker in with the email/password used at registration."""
    email_normalized = payload.email.strip().lower()
    nurse = db.query(Nurse).filter(Nurse.email.ilike(email_normalized)).first()
    if not nurse:
        raise HTTPException(status_code=404, detail="No care account found")
    if not nurse.password_hash:
        raise HTTPException(
            status_code=409,
            detail="This care account has no password set. Continue with your nurse ID or email.",
        )
    if not verify_password(payload.password, nurse.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    return _authenticated(_nurse_identity(nurse))

@router.get("/nurses/me/verification", response_model=CareVerificationOut)
def get_my_care_verification(
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_provider),
):
    """Get verification details for the authenticated nurse/caretaker."""

    if current.role != CARE_ROLE:
        raise HTTPException(
            status_code=403,
            detail="Nurse/Caretaker account required",
        )

    nurse = db.query(Nurse).filter(Nurse.id == current.id).first()

    if not nurse:
        raise HTTPException(status_code=404, detail="Care account not found")

    import json

    try:
        service_areas = json.loads(nurse.service_areas or "[]")
    except (json.JSONDecodeError, TypeError):
        service_areas = []

    return CareVerificationOut(
        nurse_id=nurse.id,
        name=nurse.name,
        email=nurse.email or "",
        role=nurse.role or "",
        qualification=nurse.qualification or "",
        experience=nurse.about or "",
        certificate_url=nurse.certificate_image or "",
        certificate_name=(
            nurse.certificate_image.split("/")[-1]
            if nurse.certificate_image else ""
        ),
        verification_status=nurse.verification_status or "unsubmitted",
        verification_submitted_at=nurse.verification_submitted_at or "",
        verification_reviewed_at=nurse.verification_reviewed_at or "",
        verification_rejection_reason=nurse.verification_rejection_reason or "",
        service_areas=service_areas,
    )


@router.post("/nurses/me/verification", response_model=CareVerificationOut)
async def submit_my_care_verification(
    qualification: str = Form(...),
    experience: str = Form(default=""),
    name: Optional[str] = Form(default=None),
    email: Optional[str] = Form(default=None),
    role: Optional[str] = Form(default=None),
    service_areas: list[str] = Form(default=[]),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_provider),
):
    """Submit or resubmit Nurse/Caretaker verification documents."""

    import json
    from app.services.service_areas import (
        parse_service_area_input,
        validate_service_areas,
        serialize_service_areas,
    )
    from app.core.care_verification import (
        VERIFICATION_PENDING,
        VERIFICATION_APPROVED,
        VERIFICATION_REJECTED,
        VERIFICATION_UNSUBMITTED,
    )

    if current.role != CARE_ROLE:
        raise HTTPException(
            status_code=403,
            detail="Nurse/Caretaker account required",
        )

    nurse = db.query(Nurse).filter(Nurse.id == current.id).first()

    if not nurse:
        raise HTTPException(status_code=404, detail="Care account not found")

    if role is not None:
        normalized_role = role.strip().lower()
        if normalized_role not in {"nurse", "caretaker"}:
            raise HTTPException(
                status_code=400,
                detail="Role must be Nurse or Caretaker.",
            )
        nurse.role = "Caretaker" if normalized_role == "caretaker" else "Nurse"

    current_status = (
        nurse.verification_status or VERIFICATION_UNSUBMITTED
    ).strip().lower()

    if current_status == VERIFICATION_PENDING:
        raise HTTPException(
            status_code=400,
            detail="Your verification is already under review.",
        )

    if current_status == VERIFICATION_APPROVED:
        raise HTTPException(
            status_code=400,
            detail="This account is already verified.",
        )

    qualification_value = (qualification or "").strip()
    if not qualification_value:
        raise HTTPException(
            status_code=400,
            detail="Qualification is required.",
        )

    try:
        area_ids = parse_service_area_input(service_areas)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    is_valid, error_msg = validate_service_areas(area_ids)

    if not is_valid:
        raise HTTPException(status_code=400, detail=error_msg)

    if name and name.strip():
        nurse.name = name.strip()

    if email and email.strip():
        new_email = email.strip().lower()

        if "@" not in new_email:
            raise HTTPException(
                status_code=400,
                detail="Enter a valid email address.",
            )

        if new_email != (nurse.email or "").lower():
            taken = db.query(Nurse).filter(
                func.lower(Nurse.email) == new_email,
                Nurse.id != nurse.id,
            ).first()

            if taken:
                raise HTTPException(
                    status_code=409,
                    detail="Email already registered as a nurse/caretaker.",
                )

            nurse.email = new_email

    content = await file.read()
    certificate_url, certificate_name, storage_key, scan_status, scanned_at, scanner_version = save_care_certificate(nurse.id, file, content)

    nurse.qualification = qualification_value
    nurse.about = (experience or "").strip()
    nurse.certificate_image = certificate_url
    nurse.certificate_storage_key = storage_key
    nurse.certificate_scan_status = scan_status
    nurse.certificate_scanned_at = scanned_at
    nurse.certificate_scanner_version = scanner_version
    nurse.service_areas = serialize_service_areas(area_ids)

    nurse.verification_status = VERIFICATION_PENDING
    nurse.verification_submitted_at = datetime.now(timezone.utc).isoformat()
    nurse.verification_reviewed_at = None
    nurse.verification_rejection_reason = ""

    try:
        db.commit()
    except Exception:
        db.rollback()
        delete_care_certificate(certificate_url)
        raise
    db.refresh(nurse)

    try:
        parsed_areas = json.loads(nurse.service_areas or "[]")
    except (json.JSONDecodeError, TypeError):
        parsed_areas = []

    logger.info(
        "Care verification submitted id=%s role=%s",
        nurse.id,
        nurse.role,
    )

    return CareVerificationOut(
        nurse_id=nurse.id,
        name=nurse.name,
        email=nurse.email or "",
        role=nurse.role or "",
        qualification=nurse.qualification or "",
        experience=nurse.about or "",
        certificate_url=nurse.certificate_image or "",
        certificate_name=certificate_name,
        verification_status=nurse.verification_status,
        verification_submitted_at=nurse.verification_submitted_at or "",
        verification_reviewed_at=nurse.verification_reviewed_at or "",
        verification_rejection_reason=nurse.verification_rejection_reason or "",
        service_areas=parsed_areas,
    )
