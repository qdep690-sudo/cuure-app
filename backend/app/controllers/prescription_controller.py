from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.auth import CurrentProvider, get_current_admin, get_optional_current_admin
from app.core.logging_config import get_logger
from app.db.database import get_db
from app.models.patient import Patient
from app.models.prescription import Prescription
from app.schemas.prescription import PrescriptionCreate, PrescriptionResponse
from app.services import prescription_service

router = APIRouter(prefix="/prescriptions", tags=["Prescriptions"])
logger = get_logger("prescriptions")


def _phone_digits(value: str) -> str:
    return "".join(ch for ch in str(value or "") if ch.isdigit())


def _normalized_email(value: str) -> str:
    return (value or "").strip().lower()


def _patient_matches_claim(patient: Patient, phone: str | None, email: str | None) -> bool:
    phone_claim = _phone_digits(phone or "")
    email_claim = _normalized_email(email or "")

    patient_phone = _phone_digits(getattr(patient, "phone_no", "") or "")
    patient_email = ""
    if hasattr(patient, "email"):
        patient_email = _normalized_email(getattr(patient, "email") or "")

    if phone_claim and patient_phone and phone_claim[-10:] == patient_phone[-10:]:
        return True
    if email_claim and patient_email and email_claim == patient_email:
        return True
    return False


@router.get("/", response_model=list[PrescriptionResponse])
def list_prescriptions(
    phone: str | None = Query(None),
    email: str | None = Query(None),
    db: Session = Depends(get_db),
    admin: CurrentProvider | None = Depends(get_optional_current_admin),
):
    logger.info("Listing prescriptions phone=%s email=%s admin=%s", phone, email, bool(admin))
    if admin:
        rows = prescription_service.get_all_prescriptions(db)
        logger.info("Returning %s prescriptions (admin)", len(rows))
        return rows

    if not (phone and phone.strip()) and not (email and email.strip()):
        logger.warning("Prescription list denied: missing phone/email claim")
        return []

    rows = (
        db.query(Prescription)
        .join(Patient, Patient.id == Prescription.patient_id)
        .order_by(Prescription.id.desc())
        .all()
    )
    filtered = [
        row for row in rows if row.patient is not None and _patient_matches_claim(row.patient, phone, email)
    ]
    logger.info("Returning %s prescriptions after identity filter", len(filtered))
    return filtered


@router.get("/patient/{patient_id}", response_model=list[PrescriptionResponse])
def list_by_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info("Listing prescriptions for patient=%s", patient_id)
    rows = prescription_service.get_prescriptions_by_patient(db, patient_id)
    logger.info("Returning %s prescriptions for patient=%s", len(rows), patient_id)
    return rows


@router.post("/", response_model=PrescriptionResponse, status_code=status.HTTP_201_CREATED)
def create_prescription(
    data: PrescriptionCreate,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info(
        "Create prescription patient=%s doctor=%s title=%s",
        data.patient_id,
        data.doctor_id,
        data.title,
    )
    row = prescription_service.create_prescription(db, data)
    logger.info("Prescription created id=%s", row.id)
    return row


@router.delete("/{prescription_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_prescription(
    prescription_id: int,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info("Delete prescription id=%s", prescription_id)
    deleted = prescription_service.delete_prescription(db, prescription_id)
    if not deleted:
        logger.warning("Prescription not found: %s", prescription_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prescription not found")
    logger.info("Prescription deleted id=%s", prescription_id)
