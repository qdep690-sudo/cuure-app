from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from app.models.patient import Patient
from app.schemas.patient import PatientCreate, PatientUpdate

logger = get_logger("patient_service")


def get_all_patients(db: Session) -> list[Patient]:
    logger.debug("service: get_all_patients")
    rows = db.query(Patient).all()
    logger.info("service: loaded %s patients", len(rows))
    return rows


def get_patient_by_id(db: Session, patient_id: int) -> Patient | None:
    logger.debug("service: get_patient_by_id id=%s", patient_id)
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        logger.warning("service: patient not found id=%s", patient_id)
    return patient


def create_patient(db: Session, data: PatientCreate) -> Patient:
    logger.info("service: create_patient name=%s", data.name)
    patient = Patient(**data.model_dump())
    db.add(patient)
    db.commit()
    db.refresh(patient)
    logger.info("service: patient created id=%s", patient.id)
    return patient


def update_patient(db: Session, patient_id: int, data: PatientUpdate) -> Patient | None:
    logger.info("service: update_patient id=%s", patient_id)
    patient = get_patient_by_id(db, patient_id)
    if not patient:
        return None
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(patient, field, value)
    db.commit()
    db.refresh(patient)
    logger.info("service: patient updated id=%s", patient_id)
    return patient


def delete_patient(db: Session, patient_id: int) -> bool:
    logger.info("service: delete_patient id=%s", patient_id)
    patient = get_patient_by_id(db, patient_id)
    if not patient:
        return False
    db.delete(patient)
    db.commit()
    logger.info("service: patient deleted id=%s", patient_id)
    return True
