from sqlalchemy import Column, Integer, String
from app.db.database import Base


class Patient(Base):
    __tablename__ = "patients"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, nullable=True, index=True)
    age = Column(Integer, nullable=False)
    phone_no = Column(String, nullable=False)
    symptoms = Column(String, nullable=True)
    address = Column(String, nullable=True)
    password_hash = Column(String, nullable=True)

    # OAuth authentication fields
    auth_provider = Column(String, default="password", index=True)  # "password" or "google"
    google_id = Column(String, nullable=True, unique=True)  # Google's unique user ID (sub claim)
    google_email_verified = Column(Integer, default=0)  # 0=unknown/false, 1=true
    oauth_verified_at = Column(String, nullable=True)  # ISO 8601 datetime when OAuth verified
    privacy_onboarding_required = Column(Integer, nullable=False, default=0, index=True)