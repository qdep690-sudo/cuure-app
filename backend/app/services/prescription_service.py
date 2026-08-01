from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from app.models.prescription import Prescription
from app.schemas.prescription import PrescriptionCreate

logger = get_logger("prescription_service")


def get_all_prescriptions(db: Session) -> list[Prescription]:
    logger.debug("service: get_all_prescriptions")
    rows = db.query(Prescription).order_by(Prescription.id.desc()).all()
    logger.info("service: loaded %s prescriptions", len(rows))
    return rows


def get_prescriptions_by_patient(db: Session, patient_id: int) -> list[Prescription]:
    logger.info("service: get_prescriptions_by_patient id=%s", patient_id)
    rows = (
        db.query(Prescription)
        .filter(Prescription.patient_id == patient_id)
        .order_by(Prescription.id.desc())
        .all()
    )
    logger.info("service: loaded %s prescriptions for patient=%s", len(rows), patient_id)
    return rows


def create_prescription(db: Session, data: PrescriptionCreate) -> Prescription:
    logger.info(
        "service: create_prescription patient=%s doctor=%s title=%s",
        data.patient_id,
        data.doctor_id,
        data.title,
    )
    prescription = Prescription(**data.model_dump())
    db.add(prescription)
    db.commit()
    db.refresh(prescription)
    logger.info("service: prescription created id=%s", prescription.id)
    return prescription


def delete_prescription(db: Session, prescription_id: int) -> bool:
    logger.info("service: delete_prescription id=%s", prescription_id)
    prescription = db.query(Prescription).filter(Prescription.id == prescription_id).first()
    if not prescription:
        logger.warning("service: prescription not found id=%s", prescription_id)
        return False
    db.delete(prescription)
    db.commit()
    logger.info("service: prescription deleted id=%s", prescription_id)
    return True
