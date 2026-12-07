from sqlalchemy import Column, DateTime, Integer, String, Float, Time, Text
from sqlalchemy.orm import relationship
from app.db.database import Base


class Doctor(Base):
    __tablename__ = "doctors"

    id = Column(String, primary_key=True, index=True)  # e.g. "doc-1"
    name = Column(String, nullable=False)

    # unified field (choose one name)
    specialization = Column(String, nullable=False)

    # ratings & fee
    rating = Column(Float, default=0)
    fee = Column(Float, default=0)

    # experience
    experience_years = Column(Integer, default=0)
    experience_months = Column(Integer, default=0)

    # optional info
    recommendation = Column(Integer, default=0)  # 0–100
    clinic = Column(String, default="")
    initials = Column(String, default="")
    email = Column(String, default="", index=True, unique=True)

    # set when a doctor self-registers; legacy seeded doctors keep it NULL
    password_hash = Column(String, nullable=True)

    # Medical verification — existing/seeded doctors default to approved.
    license_number = Column(String, default="")
    license_document_url = Column(String, nullable=True)
    license_document_name = Column(String, default="")
    license_document_storage_key = Column(String, default="")
    license_document_scan_status = Column(String, nullable=False, default="pending")
    license_document_scanned_at = Column(DateTime, nullable=True)
    license_document_scan_result = Column(String, nullable=False, default="")
    license_document_scanner_version = Column(String, nullable=False, default="")
    verification_status = Column(String, default="approved", index=True)
    verification_submitted_at = Column(String, nullable=True)
    verification_reviewed_at = Column(String, nullable=True)
    verification_rejection_reason = Column(String, default="")

    # OAuth authentication fields
    auth_provider = Column(String, default="password", index=True)  # "password" or "google"
    google_id = Column(String, nullable=True, unique=True)  # Google's unique user ID (sub claim)
    google_email_verified = Column(Integer, default=0)  # 0=unknown/false, 1=true
    oauth_verified_at = Column(String, nullable=True)  # ISO 8601 datetime when OAuth verified

    # availability
    available_from = Column(Time, nullable=True)
    available_to = Column(Time, nullable=True)

    # profile details
    photo = Column(String, nullable=True)
    resume_image = Column(String, nullable=True)
    certificate_image = Column(String, nullable=True)
    about = Column(Text, nullable=True)

    # location (degrees) for nearby discovery
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_label = Column(String, default="")
    qualification = Column(String, default="")
    review_count = Column(Integer, default=0)

    # service areas (JSON array of area ids, e.g. '["mysuru-city-center", "vijayanagar"]')
    service_areas = Column(String, nullable=False, default="[]")

    # relationships
    requests = relationship(
        "AppointmentRequest",
        back_populates="doctor",
        cascade="all, delete-orphan"
    )

    from app.models.AppointmentRequest import AppointmentRequest