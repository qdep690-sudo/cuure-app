from datetime import date as DateType, datetime, time
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

ALLOWED_OUTCOMES = (
    "",
    "completed",
    "doctor_unavailable",
    "patient_no_show",
    "not_consulted",
)


class AppointmentRequestCreate(BaseModel):
    doctor_id: str
    patient_name: str = Field(min_length=1, max_length=80)
    patient_phone: str = Field(min_length=6, max_length=20)
    patient_email: Optional[str] = Field(default=None, max_length=120)
    date: DateType
    slot: str = Field(min_length=1, max_length=20)
    mode: str = Field(min_length=1, max_length=20)
    symptoms: str = Field(default="", max_length=800)
    location_lat: Optional[str] = Field(default=None, max_length=20)
    location_lng: Optional[str] = Field(default=None, max_length=20)
    location_label: Optional[str] = Field(default=None, max_length=255)

    @field_validator("patient_email")
    @classmethod
    def validate_patient_email(cls, value):
        if value is None or not value.strip():
            return ""
        normalized = value.strip().lower()
        if "@" not in normalized or "." not in normalized.rsplit("@", 1)[-1]:
            raise ValueError("Invalid email format")
        return normalized


class AppointmentRequestOut(BaseModel):
    id: int
    doctor_id: str
    patient_name: str
    patient_phone: str
    patient_email: str
    date: DateType
    slot: str
    mode: str
    symptoms: str = ""
    status: str
    created_at: datetime
    doctor_name: str = ""
    doctor_specialization: str = ""
    outcome: str = ""
    outcome_note: str = ""
    outcome_marked_by: str = ""
    doctor_note: str = ""
    doctor_media_url: str = ""
    doctor_media_name: str = ""
    reschedule_notice: str = ""
    location_lat: str = ""
    location_lng: str = ""
    location_label: str = ""

    model_config = ConfigDict(from_attributes=True)


class AppointmentUpdate(BaseModel):
    """Patient/doctor outcome marks, doctor notes, or patient reschedule fields."""
    outcome: Optional[str] = None
    outcome_note: Optional[str] = Field(default=None, max_length=800)
    marked_by: Optional[Literal["patient", "doctor"]] = None
    doctor_note: Optional[str] = Field(default=None, max_length=2000)
    doctor_media_url: Optional[str] = Field(default=None, max_length=1000)
    doctor_media_name: Optional[str] = Field(default=None, max_length=255)
    status: Optional[str] = None
    doctor_id: Optional[str] = None
    patient_name: Optional[str] = Field(default=None, max_length=80)
    patient_phone: Optional[str] = Field(default=None, max_length=20)
    patient_email: Optional[str] = Field(default=None, max_length=120)
    date: Optional[DateType] = None
    slot: Optional[str] = Field(default=None, max_length=20)
    mode: Optional[str] = Field(default=None, max_length=20)
    symptoms: Optional[str] = Field(default=None, max_length=800)
    reschedule_notice: Optional[str] = Field(default=None, max_length=500)

    @field_validator(
        "doctor_id",
        "patient_name",
        "patient_phone",
        "patient_email",
        "slot",
        "mode",
        "symptoms",
        "outcome",
        "outcome_note",
        "doctor_note",
        "doctor_media_url",
        "doctor_media_name",
        "status",
        mode="before",
    )
    @classmethod
    def blank_to_none(cls, v):
        if isinstance(v, str) and v.strip() == "":
            return None
        return v


class AvailabilityCheck(BaseModel):
    doctor_id: str
    date: DateType
    slot: str
    available: bool


class AvailableSlotsResponse(BaseModel):
    doctor_id: str
    date: DateType
    slots: List[str]


class FindAvailabilityRequest(BaseModel):
    date: DateType
    requested_time: str = Field(min_length=1, max_length=20)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    doctor_id: Optional[str] = None


class DoctorAvailabilityOption(BaseModel):
    doctor_id: str
    name: str
    specialization: str = ""
    distance_km: float
    available_at: str


class AlternativeSlotOption(BaseModel):
    doctor_id: str
    name: str
    specialization: str = ""
    date: DateType
    time: str
    distance_km: float


class FindAvailabilityResponse(BaseModel):
    serviceable: bool
    zone_label: Optional[str] = None
    requested_time: str
    preferred_doctor_id: Optional[str] = None
    preferred_doctor_name: Optional[str] = None
    preferred_doctor_status: Optional[str] = None
    available_doctors: List[DoctorAvailabilityOption] = []
    next_available_for_preferred_doctor: List[AlternativeSlotOption] = []
    alternatives: List[AlternativeSlotOption] = []
    message: Optional[str] = None
