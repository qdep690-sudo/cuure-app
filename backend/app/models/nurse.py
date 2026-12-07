from sqlalchemy import Column, DateTime, Integer, String, Float, Time, Text
from sqlalchemy.orm import relationship
from app.db.database import Base


class Nurse(Base):
    __tablename__ = "nurses"

    id = Column(String, primary_key=True, index=True)  # e.g. "nurse-1"
    name = Column(String, nullable=False)
    # Nurse | Caretaker | etc.
    role = Column(String, nullable=False)
    rating = Column(Float, default=0)
    fee = Column(Float, default=0)
    experience_years = Column(Integer, default=0)
    experience_months = Column(Integer, default=0)
    recommendation = Column(Integer, default=0)
    clinic = Column(String, default="")
    initials = Column(String, default="")
    email = Column(String, default="")
    password_hash = Column(String, nullable=True)

    # OAuth authentication fields
    auth_provider = Column(String, default="password", index=True)  # "password" or "google"
    google_id = Column(String, nullable=True, unique=True)  # Google's unique user ID (sub claim)
    google_email_verified = Column(Integer, default=0)  # 0=unknown/false, 1=true
    oauth_verified_at = Column(String, nullable=True)  # ISO 8601 datetime when OAuth verified

    available_from = Column(Time, nullable=True)
    available_to = Column(Time, nullable=True)
    photo = Column(String, nullable=True)
    certificate_image = Column(String, nullable=True)
    certificate_storage_key = Column(String, default="")
    certificate_scan_status = Column(String, nullable=False, default="pending")
    certificate_scanned_at = Column(DateTime, nullable=True)
    certificate_scan_result = Column(String, nullable=False, default="")
    certificate_scanner_version = Column(String, nullable=False, default="")
    about = Column(Text, nullable=True)

    # location (degrees) for nearby discovery
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_label = Column(String, default="")
    qualification = Column(String, default="")
    review_count = Column(Integer, default=0)

    verification_status = Column(
        String, nullable=False, default="pending", index=True
    )
    verification_submitted_at = Column(String, nullable=True)
    verification_reviewed_at = Column(String, nullable=True)
    verification_rejection_reason = Column(
        String, nullable=False, default=""
    )

    # service areas (JSON array of area ids, e.g. '["mysuru-city-center", "vijayanagar"]')
    service_areas = Column(String, nullable=False, default="[]")

    bookings = relationship(
        "NurseBooking",
        back_populates="nurse",
        cascade="all, delete-orphan",
    )



# Ensure NurseBooking is registered with mapper
from app.models.nurse_booking import NurseBooking  # noqa: E402,F401
