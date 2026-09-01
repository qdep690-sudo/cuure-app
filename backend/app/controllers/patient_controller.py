from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.auth import CurrentProvider, get_current_admin
from app.core.logging_config import get_logger
from app.db.database import get_db
from app.schemas.patient import PatientCreate, PatientUpdate, PatientResponse
from app.services import patient_service

router = APIRouter(prefix="/patients", tags=["Patients"])
logger = get_logger("patients")


@router.get("/", response_model=list[PatientResponse])
def list_patients(
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info("Listing patients")
    rows = patient_service.get_all_patients(db)
    logger.info("Returning %s patients", len(rows))
    return rows


@router.get("/{patient_id}", response_model=PatientResponse)
def get_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info("Get patient id=%s", patient_id)
    patient = patient_service.get_patient_by_id(db, patient_id)
    if not patient:
        logger.warning("Patient not found: %s", patient_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")
    return patient


@router.post("/", response_model=PatientResponse, status_code=status.HTTP_201_CREATED)
def create_patient(
    data: PatientCreate,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info("Create patient name=%s", data.name)
    patient = patient_service.create_patient(db, data)
    logger.info("Patient created id=%s", patient.id)
    return patient


@router.put("/{patient_id}", response_model=PatientResponse)
def update_patient(
    patient_id: int,
    data: PatientUpdate,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info("Update patient id=%s", patient_id)
    patient = patient_service.update_patient(db, patient_id, data)
    if not patient:
        logger.warning("Patient not found: %s", patient_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")
    return patient


@router.delete("/{patient_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info("Delete patient id=%s", patient_id)
    deleted = patient_service.delete_patient(db, patient_id)
    if not deleted:
        logger.warning("Patient not found: %s", patient_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")
    logger.info("Patient deleted id=%s", patient_id)
