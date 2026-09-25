from sqlalchemy import Boolean, Column, ForeignKey, Integer, String
from app.db.database import Base


class DoctorWeeklySlot(Base):
    """Recurring weekly default schedule template for a doctor."""

    __tablename__ = "doctor_weekly_slots"

    id = Column(String, primary_key=True, index=True)
    doctor_id = Column(String, ForeignKey("doctors.id"), nullable=False, index=True)
    weekday = Column(Integer, nullable=False, index=True)  # 0=Monday .. 6=Sunday
    time = Column(String, nullable=False)  # label e.g. "10:00 AM"
    group = Column(String, nullable=False)  # Morning | Afternoon | Evening
    enabled = Column(Boolean, nullable=False, default=True)
