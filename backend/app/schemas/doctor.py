from datetime import time
from typing import List, Optional
from pydantic import BaseModel, ConfigDict


# ---------- Shared Models ----------

class Experience(BaseModel):
    years: int
    months: Optional[int] = 0


# ---------- Base Schema ----------

class DoctorBase(BaseModel):
    name: str
    specialization: str
    rating: float
    fee: float

    photo: Optional[str] = None
    resume_image: Optional[str] = None
    certificate_image: Optional[str] = None
    about: Optional[str] = None

    clinic: Optional[str] = ""
    initials: Optional[str] = ""
    email: Optional[str] = ""

    available_from: Optional[time] = None
    available_to: Optional[time] = None

    recommendation: Optional[int] = 0
    service_areas: Optional[List[str]] = []

    experience: Experience


# ---------- Create ----------

class DoctorCreate(DoctorBase):
    id: str


# ---------- Update ----------

class DoctorUpdate(BaseModel):
    name: Optional[str] = None
    specialization: Optional[str] = None
    rating: Optional[float] = None
    fee: Optional[float] = None

    photo: Optional[str] = None
    resume_image: Optional[str] = None
    certificate_image: Optional[str] = None
    about: Optional[str] = None

    clinic: Optional[str] = None
    initials: Optional[str] = None
    email: Optional[str] = None

    available_from: Optional[time] = None
    available_to: Optional[time] = None

    recommendation: Optional[int] = None

    experience: Optional[Experience] = None


# ---------- Response ----------

class DoctorResponse(DoctorBase):
    id: str

    model_config = ConfigDict(from_attributes=True)


# ---------- List Response ----------

class DoctorsResponse(BaseModel):
    doctors: List[DoctorResponse]


# ---------- Slot ----------

class SlotResponse(BaseModel):
    id: str
    time: str
    status: str
    group: str


class DoctorOut(DoctorResponse):
    pass