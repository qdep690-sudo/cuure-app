from datetime import date as DateType, datetime, time
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class AdminLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str


class DashboardStats(BaseModel):
    total_patients: int
    total_doctors: int
    total_nurses: int
    total_appointments: int
    pending_appointments: int
    confirmed_appointments: int
    completed_appointments: int
    cancelled_appointments: int
    doctor_appointments: int
    nurse_appointments: int


class AdminDoctorOut(BaseModel):
    id: str
    name: str
    email: str = ""
    specialization: str
    clinic: str = ""
    fee: float = 0
    rating: float = 0
    experience_years: int = 0
    experience_months: int = 0
    available_from: Optional[time] = None
    available_to: Optional[time] = None
    appointments_completed: int = 0
    appointments_total: int = 0
    license_number: str = ""
    license_document_url: str = ""
    license_document_name: str = ""
    verification_status: str = "approved"
    verification_submitted_at: str = ""
    verification_reviewed_at: str = ""
    verification_rejection_reason: str = ""

    model_config = ConfigDict(from_attributes=True)


class AdminDoctorVerificationAction(BaseModel):
    action: str
    reason: str = ""


class AdminNurseOut(BaseModel):
    id: str
    name: str
    role: str
    email: str = ""
    clinic: str = ""
    fee: float = 0
    rating: float = 0
    experience_years: int = 0
    experience_months: int = 0
    available_from: Optional[time] = None
    available_to: Optional[time] = None
    bookings_completed: int = 0
    bookings_total: int = 0
    qualification: str = ""
    certificate_image: str = ""
    about: str = ""

    # Nurse/caretaker verification
    verification_status: str = "pending"
    verification_submitted_at: str = ""
    verification_reviewed_at: str = ""
    verification_rejection_reason: str = ""

    model_config = ConfigDict(from_attributes=True)


class AdminPatientOut(BaseModel):
    """A real patient derived from actual booking activity (doctor + nurse bookings)."""

    key: str  # normalized phone or email, used as a stable identity
    name: str
    phone: str
    email: str = ""
    total_doctor_appointments: int = 0
    total_nurse_bookings: int = 0
    total_appointments: int = 0
    first_seen: Optional[datetime] = None
    last_seen: Optional[datetime] = None


class AdminAppointmentOut(BaseModel):
    id: int
    type: str  # "doctor" | "nurse"
    provider_id: str
    provider_name: str
    provider_role: str = ""
    patient_name: str
    patient_phone: str
    patient_email: str = ""
    date: DateType
    slot: str
    mode: str
    status: str
    outcome: str = ""
    created_at: datetime
