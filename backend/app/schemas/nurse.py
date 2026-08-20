from datetime import date, datetime, time
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


class NurseOut(BaseModel):
    id: str
    name: str
    role: str
    rating: float
    fee: float
    clinic: Optional[str] = ""
    initials: Optional[str] = ""
    email: Optional[str] = ""
    available_from: Optional[time] = None
    available_to: Optional[time] = None
    recommendation: Optional[int] = 0
    photo: Optional[str] = None
    certificate_image: Optional[str] = None
    about: Optional[str] = None
    experience: dict

    model_config = ConfigDict(from_attributes=True)


class NursesResponse(BaseModel):
    nurses: List[NurseOut]


class NurseBookingCreate(BaseModel):
    nurse_id: str
    patient_name: str = Field(min_length=1, max_length=80)
    patient_phone: str = Field(min_length=6, max_length=20)
    patient_email: Optional[str] = Field(default=None, max_length=120)
    date: date
    slot: str = Field(min_length=1, max_length=20)
    mode: str = Field(min_length=1, max_length=40)  # Hospital Care | Home Care
    care_needs: str = Field(default="", max_length=400)
    care_package: str = Field(default="Single visit", max_length=40)
    patient_age: str = Field(default="", max_length=10)
    patient_address: str = Field(default="", max_length=300)
    patient_notes: str = Field(default="", max_length=800)

    @field_validator("patient_email")
    @classmethod
    def validate_patient_email(cls, value):
        if value is None or not value.strip():
            return ""
        normalized = value.strip().lower()
        if "@" not in normalized or "." not in normalized.rsplit("@", 1)[-1]:
            raise ValueError("Invalid email format")
        return normalized


class NurseBookingOut(BaseModel):
    id: int
    nurse_id: str
    nurse_name: str = ""
    patient_name: str
    patient_phone: str
    patient_email: str
    date: date
    slot: str
    mode: str
    care_needs: str = ""
    care_package: str = "Single visit"
    patient_age: str = ""
    patient_address: str = ""
    patient_notes: str = ""
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NurseAvailableSlotsResponse(BaseModel):
    nurse_id: str
    date: date
    slots: List[str]
