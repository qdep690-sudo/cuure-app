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


class NurseBooking(Base):
    __tablename__ = "nurse_bookings"

    id = Column(Integer, primary_key=True, index=True)
    nurse_id = Column(String, ForeignKey("nurses.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_name = Column(String, nullable=False)
    patient_phone = Column(String, nullable=False)
    patient_email = Column(String, nullable=False, default="")
    date = Column(Date, nullable=False, index=True)
    slot = Column(String, nullable=False)
    # Hospital Care | Home Care
    mode = Column(String, nullable=False)
    # Comma-separated care need labels
    care_needs = Column(Text, nullable=False, default="")
    # Single visit | Weekly | Monthly | Lifetime
    care_package = Column(String, nullable=False, default="Single visit")
    patient_age = Column(String, nullable=False, default="")
    patient_address = Column(Text, nullable=False, default="")
    patient_notes = Column(Text, nullable=False, default="")
    status = Column(String, default="pending")
    created_at = Column(DateTime, default=datetime.utcnow)

    nurse = relationship("Nurse", back_populates="bookings")

    __table_args__ = (
        UniqueConstraint("nurse_id", "date", "slot", name="uq_nurse_date_slot"),
    )
