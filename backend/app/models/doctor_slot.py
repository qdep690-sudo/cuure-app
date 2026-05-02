from sqlalchemy import Column, Date, ForeignKey, String
from app.db.database import Base


class DoctorSlot(Base):
    __tablename__ = "doctor_slots"

    id = Column(String, primary_key=True, index=True)
    doctor_id = Column(String, ForeignKey("doctors.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)  # YYYY-MM-DD
    time = Column(String, nullable=False)  # label e.g. "09:00 AM"
    status = Column(String, nullable=False)  # available | limited | unavailable
    group = Column(String, nullable=False)  # Morning | Afternoon | Evening

