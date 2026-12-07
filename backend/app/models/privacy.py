from datetime import datetime

from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Integer, String, Text

from app.db.database import Base


class ConsentRecord(Base):
    __tablename__ = "consent_records"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    purpose = Column(String, nullable=False, index=True)
    version = Column(String, nullable=False)
    granted = Column(Integer, nullable=False, default=0)
    granted_at = Column(DateTime, nullable=True)
    withdrawn_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    __table_args__ = (
        CheckConstraint("granted IN (0, 1)", name="ck_consent_granted"),
        CheckConstraint(
            "(granted = 1 AND granted_at IS NOT NULL AND withdrawn_at IS NULL) OR "
            "(granted = 0 AND withdrawn_at IS NOT NULL)",
            name="ck_consent_timestamps",
        ),
    )


class PrivacyRequest(Base):
    __tablename__ = "privacy_requests"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    request_type = Column(String, nullable=False, index=True)
    status = Column(String, nullable=False, default="submitted", index=True)
    description = Column(Text, nullable=False, default="")
    requested_changes = Column(Text, nullable=False, default="")
    retention_summary = Column(Text, nullable=False, default="")
    admin_note = Column(Text, nullable=False, default="")
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)
    __table_args__ = (
        CheckConstraint(
            "request_type IN ('access', 'correction', 'deletion')",
            name="ck_privacy_request_type",
        ),
        CheckConstraint(
            "status IN ('submitted', 'in_review', 'approved', 'rejected', 'completed', 'failed')",
            name="ck_privacy_request_status",
        ),
    )


class SecurityIncident(Base):
    __tablename__ = "security_incidents"

    id = Column(Integer, primary_key=True, index=True)
    reference = Column(String, nullable=False, unique=True, index=True)
    severity = Column(String, nullable=False, default="medium")
    status = Column(String, nullable=False, default="open", index=True)
    data_categories = Column(Text, nullable=False, default="")
    affected_patient_ids = Column(Text, nullable=False, default="")
    description = Column(Text, nullable=False, default="")
    remedial_actions = Column(Text, nullable=False, default="")
    notification_status = Column(String, nullable=False, default="review_required")
    resolution_summary = Column(Text, nullable=False, default="")
    created_by = Column(String, nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    resolved_at = Column(DateTime, nullable=True)
    __table_args__ = (
        CheckConstraint(
            "severity IN ('low', 'medium', 'high', 'critical')",
            name="ck_incident_severity",
        ),
        CheckConstraint(
            "status IN ('open', 'investigating', 'contained', 'resolved')",
            name="ck_incident_status",
        ),
    )


class PrivacyAuditLog(Base):
    __tablename__ = "privacy_audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_id = Column(String, nullable=False)
    actor_role = Column(String, nullable=False)
    action = Column(String, nullable=False, index=True)
    target_patient_id = Column(Integer, nullable=True, index=True)
    object_type = Column(String, nullable=False)
    object_id = Column(String, nullable=False)
    details = Column(Text, nullable=False, default="")
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
