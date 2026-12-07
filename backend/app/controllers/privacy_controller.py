import json
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError

from app.core.auth import CurrentProvider, get_current_admin, get_current_patient_for_privacy
from app.core.logging_config import get_logger
from app.core.normalization import normalize_indian_phone
from app.db.database import get_db
from app.models.AppointmentRequest import AppointmentRequest
from app.models.nurse_booking import NurseBooking
from app.models.patient import Patient
from app.models.privacy import ConsentRecord, PrivacyAuditLog, PrivacyRequest, SecurityIncident

router = APIRouter(prefix="/api/privacy", tags=["privacy"])
admin_router = APIRouter(prefix="/api/admin/privacy", tags=["admin-privacy"])
logger = get_logger("privacy")

PRIVACY_NOTICE_VERSION = "2026-01"
PURPOSES = {"account", "healthcare", "provider_sharing", "marketing", "promotional_notifications"}
REQUEST_TYPES = {"access", "correction", "deletion"}


class ConsentUpdate(BaseModel):
    purpose: str
    version: str = Field(min_length=1, max_length=50)
    granted: bool


class ConsentOut(BaseModel):
    id: int
    purpose: str
    version: str
    granted: bool
    granted_at: datetime | None = None
    withdrawn_at: datetime | None = None

    class Config:
        from_attributes = True


class PrivacyRequestCreate(BaseModel):
    request_type: str
    description: str = Field(default="", max_length=4000)
    requested_changes: str = Field(default="", max_length=4000)


class PrivacyRequestOut(BaseModel):
    id: int
    patient_id: int
    request_type: str
    status: str
    description: str
    requested_changes: str
    retention_summary: str
    admin_note: str
    created_at: datetime
    updated_at: datetime
    completed_at: datetime | None = None

    class Config:
        from_attributes = True


class PrivacyRequestReview(BaseModel):
    status: str
    admin_note: str = Field(default="", max_length=4000)
    retention_summary: str = Field(default="", max_length=4000)


class IncidentCreate(BaseModel):
    severity: str = "medium"
    data_categories: str = Field(default="", max_length=2000)
    affected_patient_ids: str = Field(default="", max_length=2000)
    description: str = Field(min_length=1, max_length=8000)
    remedial_actions: str = Field(default="", max_length=8000)


class IncidentReview(BaseModel):
    status: str
    notification_status: str = "review_required"
    remedial_actions: str = Field(default="", max_length=8000)
    resolution_summary: str = Field(default="", max_length=8000)


class IncidentOut(BaseModel):
    id: int
    reference: str
    severity: str
    status: str
    data_categories: str
    affected_patient_ids: str
    description: str
    remedial_actions: str
    notification_status: str
    resolution_summary: str
    created_by: str
    created_at: datetime
    updated_at: datetime
    resolved_at: datetime | None = None

    class Config:
        from_attributes = True


def _audit(db: Session, actor: CurrentProvider, action: str, object_type: str, object_id: str, patient_id: int | None = None) -> None:
    db.add(
        PrivacyAuditLog(
            actor_id=actor.id,
            actor_role=actor.role,
            action=action,
            target_patient_id=patient_id,
            object_type=object_type,
            object_id=object_id,
        )
    )


@router.get("/notice")
def privacy_notice():
    return {
        "version": PRIVACY_NOTICE_VERSION,
        "purposes": [
            {"id": "account", "required": True, "description": "Create and secure your Cuure Health account."},
            {"id": "healthcare", "required": True, "description": "Manage bookings, care coordination, and records."},
            {"id": "provider_sharing", "required": True, "description": "Share relevant information with assigned providers."},
            {"id": "marketing", "required": False, "description": "Send optional offers and service updates."},
            {"id": "promotional_notifications", "required": False, "description": "Send optional promotional notifications."},
        ],
        "retention": "Records are retained only for service delivery, safety, legal, accounting, and dispute-resolution needs.",
        "privacy_contact": "privacy@cuurehealth.com",
    }


@router.get("/consents", response_model=list[ConsentOut])
def list_consents(db: Session = Depends(get_db), patient: CurrentProvider = Depends(get_current_patient_for_privacy)):
    return db.query(ConsentRecord).filter(ConsentRecord.patient_id == int(patient.id)).order_by(ConsentRecord.id.desc()).all()


@router.post("/consents", response_model=ConsentOut)
def update_consent(payload: ConsentUpdate, db: Session = Depends(get_db), patient: CurrentProvider = Depends(get_current_patient_for_privacy)):
    if payload.purpose not in PURPOSES:
        raise HTTPException(status_code=400, detail="Unsupported consent purpose")
    if payload.version != PRIVACY_NOTICE_VERSION:
        raise HTTPException(status_code=400, detail="Only the currently published privacy notice version is accepted")
    if payload.purpose in {"account", "healthcare", "provider_sharing"} and not payload.granted:
        raise HTTPException(status_code=400, detail="Essential service consent cannot be withdrawn here")
    now = datetime.utcnow()
    row = ConsentRecord(
        patient_id=int(patient.id),
        purpose=payload.purpose,
        version=payload.version,
        granted=1 if payload.granted else 0,
        granted_at=now if payload.granted else None,
        withdrawn_at=None if payload.granted else now,
    )
    db.add(row)
    if payload.granted and payload.purpose in {"account", "healthcare", "provider_sharing"}:
        required_rows = db.query(ConsentRecord).filter(
            ConsentRecord.patient_id == int(patient.id),
            ConsentRecord.version == PRIVACY_NOTICE_VERSION,
            ConsentRecord.purpose.in_({"account", "healthcare", "provider_sharing"}),
            ConsentRecord.granted == 1,
        ).all()
        if {item.purpose for item in required_rows} | {payload.purpose} == {
            "account", "healthcare", "provider_sharing"
        }:
            db.query(Patient).filter(Patient.id == int(patient.id)).update(
                {Patient.privacy_onboarding_required: 0}
            )
    _audit(db, patient, "consent_granted" if payload.granted else "consent_withdrawn", "consent", payload.purpose, int(patient.id))
    db.commit()
    db.refresh(row)
    return row


@router.get("/requests", response_model=list[PrivacyRequestOut])
def list_privacy_requests(db: Session = Depends(get_db), patient: CurrentProvider = Depends(get_current_patient_for_privacy)):
    return db.query(PrivacyRequest).filter(PrivacyRequest.patient_id == int(patient.id)).order_by(PrivacyRequest.created_at.desc()).all()


@router.post("/requests", response_model=PrivacyRequestOut, status_code=status.HTTP_201_CREATED)
def create_privacy_request(payload: PrivacyRequestCreate, db: Session = Depends(get_db), patient: CurrentProvider = Depends(get_current_patient_for_privacy)):
    if payload.request_type not in REQUEST_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported privacy request type")
    retention = "Medical, payment, tax, safety, and dispute records may be retained where legally required; eligible booking data is deleted after authorised review."
    row = PrivacyRequest(
        patient_id=int(patient.id),
        request_type=payload.request_type,
        description=payload.description,
        requested_changes=payload.requested_changes,
        retention_summary=retention,
    )
    db.add(row)
    db.flush()
    _audit(db, patient, "privacy_request_created", "privacy_request", str(row.id), int(patient.id))
    db.commit()
    db.refresh(row)
    return row


@router.get("/audit-history")
def list_own_audit_history(db: Session = Depends(get_db), patient: CurrentProvider = Depends(get_current_patient_for_privacy)):
    rows = db.query(PrivacyAuditLog).filter(PrivacyAuditLog.target_patient_id == int(patient.id)).order_by(PrivacyAuditLog.created_at.desc()).limit(100).all()
    return [{"id": row.id, "action": row.action, "object_type": row.object_type, "created_at": row.created_at} for row in rows]


@admin_router.get("/requests", response_model=list[PrivacyRequestOut])
def admin_list_requests(db: Session = Depends(get_db), _admin: CurrentProvider = Depends(get_current_admin)):
    return db.query(PrivacyRequest).order_by(PrivacyRequest.created_at.desc()).all()


@admin_router.patch("/requests/{request_id}", response_model=PrivacyRequestOut)
def admin_review_request(request_id: int, payload: PrivacyRequestReview, db: Session = Depends(get_db), admin: CurrentProvider = Depends(get_current_admin)):
    if payload.status not in {"submitted", "in_review", "completed", "rejected"}:
        raise HTTPException(status_code=400, detail="Unsupported request status")
    row = db.query(PrivacyRequest).filter(PrivacyRequest.id == request_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Privacy request not found")
    if row.request_type == "deletion" and row.status == "completed":
        return row
    row.status = payload.status
    row.admin_note = payload.admin_note
    row.retention_summary = payload.retention_summary or row.retention_summary
    if payload.status == "completed":
        row.completed_at = datetime.utcnow()
        if row.request_type == "deletion":
            patient = db.query(Patient).filter(Patient.id == row.patient_id).first()
            if patient:
                try:
                    phone = normalize_indian_phone(patient.phone_no)
                    email = (patient.email or "").strip().lower()
                    doctor_rows = db.query(AppointmentRequest).all()
                    nurse_rows = db.query(NurseBooking).all()
                    for booking in doctor_rows:
                        if (phone and normalize_indian_phone(booking.patient_phone) == phone) or (
                            email and (booking.patient_email or "").strip().lower() == email
                        ):
                            db.delete(booking)
                    for booking in nurse_rows:
                        if (phone and normalize_indian_phone(booking.patient_phone) == phone) or (
                            email and (booking.patient_email or "").strip().lower() == email
                        ):
                            db.delete(booking)
                    db.flush()
                except SQLAlchemyError:
                    db.rollback()
                    row = db.query(PrivacyRequest).filter(PrivacyRequest.id == request_id).first()
                    row.status = "failed"
                    row.admin_note = "Deletion transaction rolled back; retention-protected records were not deleted."
                    db.commit()
                    raise HTTPException(status_code=500, detail="Deletion could not be completed")
    _audit(db, admin, "privacy_request_reviewed", "privacy_request", str(row.id), row.patient_id)
    db.commit()
    db.refresh(row)
    return row


@admin_router.get("/consents", response_model=list[ConsentOut])
def admin_list_consents(db: Session = Depends(get_db), _admin: CurrentProvider = Depends(get_current_admin)):
    return db.query(ConsentRecord).order_by(ConsentRecord.created_at.desc()).limit(1000).all()


@admin_router.get("/audit-history")
def admin_audit_history(db: Session = Depends(get_db), _admin: CurrentProvider = Depends(get_current_admin)):
    rows = db.query(PrivacyAuditLog).order_by(PrivacyAuditLog.created_at.desc()).limit(500).all()
    return [{"id": row.id, "actor_role": row.actor_role, "action": row.action, "object_type": row.object_type, "object_id": row.object_id, "target_patient_id": row.target_patient_id, "created_at": row.created_at} for row in rows]


@admin_router.get("/incidents", response_model=list[IncidentOut])
def list_incidents(db: Session = Depends(get_db), _admin: CurrentProvider = Depends(get_current_admin)):
    return db.query(SecurityIncident).order_by(SecurityIncident.created_at.desc()).all()


@admin_router.post("/incidents", response_model=IncidentOut, status_code=status.HTTP_201_CREATED)
def create_incident(payload: IncidentCreate, db: Session = Depends(get_db), admin: CurrentProvider = Depends(get_current_admin)):
    reference = f"INC-{datetime.utcnow().strftime('%Y%m%d%H%M%S%f')}"
    row = SecurityIncident(
        reference=reference,
        severity=payload.severity,
        data_categories=payload.data_categories,
        affected_patient_ids=payload.affected_patient_ids,
        description=payload.description,
        remedial_actions=payload.remedial_actions,
        created_by=admin.id,
    )
    db.add(row)
    db.flush()
    _audit(db, admin, "security_incident_created", "security_incident", str(row.id))
    db.commit()
    db.refresh(row)
    return row


@admin_router.patch("/incidents/{incident_id}", response_model=IncidentOut)
def review_incident(incident_id: int, payload: IncidentReview, db: Session = Depends(get_db), admin: CurrentProvider = Depends(get_current_admin)):
    if payload.status not in {"open", "investigating", "contained", "resolved"}:
        raise HTTPException(status_code=400, detail="Unsupported incident status")
    row = db.query(SecurityIncident).filter(SecurityIncident.id == incident_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Security incident not found")
    row.status = payload.status
    row.notification_status = payload.notification_status
    row.remedial_actions = payload.remedial_actions
    row.resolution_summary = payload.resolution_summary
    if payload.status == "resolved":
        row.resolved_at = datetime.utcnow()
    _audit(db, admin, "security_incident_reviewed", "security_incident", str(row.id))
    db.commit()
    db.refresh(row)
    return row
