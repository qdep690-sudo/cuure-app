from datetime import datetime
from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    Text,
)
from sqlalchemy.orm import relationship

from app.db.database import Base


class AppointmentRequest(Base):
    __tablename__ = "appointment_requests"

    id = Column(Integer, primary_key=True, index=True)
    doctor_id = Column(String, ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_name = Column(String, nullable=False)
    patient_phone = Column(String, nullable=False)
    patient_email = Column(String, nullable=False, default="")
    date = Column(Date, nullable=False, index=True)
    slot = Column(String, nullable=False)  # e.g. "10:30 AM"
    mode = Column(String, nullable=False)  # Video | In-Clinic | At-Home
    symptoms = Column(Text, nullable=False, default="")
    status = Column(String, default="pending")  # pending | confirmed | cancelled
    # Location where patient wants the appointment (relevant for At-Home mode)
    location_lat = Column(String, nullable=True, default="")  # latitude if provided
    location_lng = Column(String, nullable=True, default="")  # longitude if provided
    location_label = Column(String, nullable=True, default="")  # location name/address label
    # Shared visit outcome visible on patient + doctor sides
    # confirmed | completed | doctor_unavailable | patient_no_show | not_consulted
    outcome = Column(String, nullable=False, default="")
    outcome_note = Column(Text, nullable=False, default="")
    outcome_marked_by = Column(String, nullable=False, default="")  # patient | doctor
    # Doctor clinical note + attachment (reflects on patient side)
    doctor_note = Column(Text, nullable=False, default="")
    doctor_media_url = Column(String, nullable=False, default="")
    doctor_media_name = Column(String, nullable=False, default="")
    doctor_media_storage_key = Column(String, nullable=False, default="")
    doctor_media_scan_status = Column(String, nullable=False, default="pending")
    doctor_media_scanned_at = Column(DateTime, nullable=True)
    doctor_media_scan_result = Column(Text, nullable=False, default="")
    doctor_media_scanner_version = Column(String, nullable=False, default="")
    doctor_media_encrypted_at_rest = Column(Integer, nullable=False, default=0)
    # Shown on doctor inbox when patient reschedules
    reschedule_notice = Column(String, nullable=False, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    doctor = relationship("Doctor", back_populates="requests")

    __table_args__ = (
        UniqueConstraint("doctor_id", "date", "slot", name="uq_doctor_date_slot"),
    )
