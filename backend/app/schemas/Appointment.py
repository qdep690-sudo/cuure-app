from datetime import date, datetime, time
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field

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

    model_config = ConfigDict(from_attributes=True)


class AvailabilityCheck(BaseModel):
    doctor_id: str
    date: date
    slot: str
    available: bool


class AvailableSlotsResponse(BaseModel):
    doctor_id: str
    date: date
    slots: List[str]