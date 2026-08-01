from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from app.db.database import get_db
from app.schemas.prescription import PrescriptionCreate, PrescriptionResponse
from app.services import prescription_service

router = APIRouter(prefix="/prescriptions", tags=["Prescriptions"])
logger = get_logger("prescriptions")


@router.get("/", response_model=list[PrescriptionResponse])
def list_prescriptions(db: Session = Depends(get_db)):
    logger.info("Listing prescriptions")
    rows = prescription_service.get_all_prescriptions(db)
    logger.info("Returning %s prescriptions", len(rows))
    return rows


@router.get("/patient/{patient_id}", response_model=list[PrescriptionResponse])
def list_by_patient(patient_id: int, db: Session = Depends(get_db)):
    logger.info("Listing prescriptions for patient=%s", patient_id)
    rows = prescription_service.get_prescriptions_by_patient(db, patient_id)
    logger.info("Returning %s prescriptions for patient=%s", len(rows), patient_id)
    return rows


@router.post("/", response_model=PrescriptionResponse, status_code=status.HTTP_201_CREATED)
def create_prescription(data: PrescriptionCreate, db: Session = Depends(get_db)):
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
def delete_prescription(prescription_id: int, db: Session = Depends(get_db)):
    logger.info("Delete prescription id=%s", prescription_id)
    deleted = prescription_service.delete_prescription(db, prescription_id)
    if not deleted:
        logger.warning("Prescription not found: %s", prescription_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prescription not found")
    logger.info("Prescription deleted id=%s", prescription_id)
