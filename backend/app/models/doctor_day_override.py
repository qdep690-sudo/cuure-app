from sqlalchemy import Column, Date, ForeignKey, String, UniqueConstraint
from app.db.database import Base


class DoctorDayOverride(Base):
    """Whole-day override for a doctor's schedule on one specific date."""

    __tablename__ = "doctor_day_overrides"

    id = Column(String, primary_key=True, index=True)
    doctor_id = Column(String, ForeignKey("doctors.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    mode = Column(String, nullable=False)  # scheduled | full_busy | leave

    __table_args__ = (
        UniqueConstraint("doctor_id", "date", name="uq_doctor_day_override_doctor_date"),
    )
