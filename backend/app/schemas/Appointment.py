from datetime import date, datetime, time
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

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
    patient_email: str = Field(min_length=5, max_length=120)
    date: date
    slot: str = Field(min_length=1, max_length=20)
    mode: str = Field(min_length=1, max_length=20)
    symptoms: str = Field(default="", max_length=800)


class AppointmentRequestOut(BaseModel):
    id: int
    doctor_id: str
    patient_name: str
    patient_phone: str
    patient_email: str
    date: date
    slot: str
    mode: str
    symptoms: str = ""
    status: str
    created_at: datetime
    doctor_name: str = ""
    outcome: str = ""
    outcome_note: str = ""
    outcome_marked_by: str = ""
    doctor_note: str = ""
    doctor_media_url: str = ""
    doctor_media_name: str = ""

    model_config = ConfigDict(from_attributes=True)


class AppointmentUpdate(BaseModel):
    """Patient or doctor can mark outcome; doctor can also add notes/media URL."""
    outcome: Optional[str] = None
    outcome_note: Optional[str] = Field(default=None, max_length=800)
    marked_by: Optional[Literal["patient", "doctor"]] = None
    doctor_note: Optional[str] = Field(default=None, max_length=2000)
    doctor_media_url: Optional[str] = Field(default=None, max_length=1000)
    doctor_media_name: Optional[str] = Field(default=None, max_length=255)
    status: Optional[str] = None


class AvailabilityCheck(BaseModel):
    doctor_id: str
    date: date
    slot: str
    available: bool


class AvailableSlotsResponse(BaseModel):
    doctor_id: str
    date: date
    slots: List[str]
