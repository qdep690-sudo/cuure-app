from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Float, Date, DateTime, ForeignKey, UniqueConstraint, Time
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
    slot = Column(String, nullable=False)          # e.g. "10:30 AM"
    mode = Column(String, nullable=False)          # Video | In-Clinic | At-Home
    status = Column(String, default="pending")     # pending | confirmed | cancelled
    created_at = Column(DateTime, default=datetime.utcnow)

    doctor = relationship("Doctor", back_populates="requests")

    # Prevents double-booking the same doctor/date/slot in active (non-cancelled) state.
    __table_args__ = (
        UniqueConstraint("doctor_id", "date", "slot", name="uq_doctor_date_slot"),
    )