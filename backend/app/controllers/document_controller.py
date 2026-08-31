from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.auth import CurrentProvider, get_current_admin, get_optional_current_admin
from app.core.logging_config import get_logger
from app.db.database import get_db
from app.models.patient import Patient
from app.models.prescription import Prescription
from app.schemas.document import DocumentCreate, DocumentResponse, DocumentBulkCreate
from app.services import document_service

router = APIRouter(prefix="/documents", tags=["Documents"])
logger = get_logger("documents")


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


@router.get("/prescription/{prescription_id}", response_model=list[DocumentResponse])
def list_by_prescription(
    prescription_id: int,
    phone: str | None = Query(None),
    email: str | None = Query(None),
    db: Session = Depends(get_db),
    admin: CurrentProvider | None = Depends(get_optional_current_admin),
):
    logger.info(
        "Listing documents for prescription=%s phone=%s email=%s admin=%s",
        prescription_id,
        phone,
        email,
        bool(admin),
    )
    if not admin:
        if not (phone and phone.strip()) and not (email and email.strip()):
            logger.warning("Document list denied: missing phone/email claim")
            return []

        prescription = db.query(Prescription).filter(Prescription.id == prescription_id).first()
        if not prescription:
            return []
        patient = db.query(Patient).filter(Patient.id == prescription.patient_id).first()
        if not patient or not _patient_matches_claim(patient, phone, email):
            logger.warning("Document list denied: identity mismatch for prescription=%s", prescription_id)
            return []

    rows = document_service.get_documents_by_prescription(db, prescription_id)
    logger.info("Returning %s documents", len(rows))
    return rows


@router.post("/", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
def create_document(
    data: DocumentCreate,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info("Create document prescription=%s file=%s", data.prescription_id, data.file_name)
    doc = document_service.create_document(db, data)
    logger.info("Document created id=%s", doc.id)
    return doc


@router.post("/bulk", response_model=list[DocumentResponse], status_code=status.HTTP_201_CREATED)
def create_documents_bulk(
    data: DocumentBulkCreate,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info(
        "Bulk create documents prescription=%s count=%s",
        data.prescription_id,
        len(data.documents),
    )
    docs = document_service.create_documents_bulk(db, data)
    logger.info("Bulk created %s documents", len(docs))
    return docs


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: int,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info("Delete document id=%s", document_id)
    deleted = document_service.delete_document(db, document_id)
    if not deleted:
        logger.warning("Document not found: %s", document_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    logger.info("Document deleted id=%s", document_id)
