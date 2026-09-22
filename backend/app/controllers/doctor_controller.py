from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.auth import (
    CurrentProvider,
    DOCTOR_ROLE,
    get_current_admin,
    get_current_approved_doctor,
    require_provider_self,
)
from app.core.doctor_verification import is_approved
from app.core.logging_config import get_logger
from app.db.database import get_db
from app.models.doctor import Doctor
from app.schemas.doctor import DoctorCreate, DoctorUpdate, DoctorResponse
from app.services import doctor_service

router = APIRouter(prefix="/doctors", tags=["Doctors"])
logger = get_logger("doctor_crud")


@router.get("/", response_model=list[DoctorResponse])
def list_doctors(db: Session = Depends(get_db)):
    logger.info("CRUD list doctors")
    rows = [row for row in doctor_service.get_all_doctors(db) if is_approved(db.get(Doctor, row["id"]))]
    logger.info("Returning %s doctors", len(rows))
    return rows


@router.get("/{doctor_id}", response_model=DoctorResponse)
def get_doctor(doctor_id: str, db: Session = Depends(get_db)):
    logger.info("CRUD get doctor id=%s", doctor_id)
    doctor = doctor_service.get_doctor_by_id(db, doctor_id)
    if not doctor or not is_approved(db.get(Doctor, doctor_id)):
        logger.warning("Doctor not found: %s", doctor_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found")
    return doctor


@router.get("/{doctor_id}/slots", response_model=dict[str, list[dict]])
def get_doctor_slots(
    doctor_id: str,
    from_: str | None = Query(default=None, alias="from"),
    days: int = Query(default=7, ge=1, le=14),
    db: Session = Depends(get_db),
):
    logger.info("CRUD slots doctor=%s from=%s days=%s", doctor_id, from_, days)
    doctor = doctor_service.get_doctor_by_id(db, doctor_id)
    if not doctor or not is_approved(db.get(Doctor, doctor_id)):
        logger.warning("Doctor not found: %s", doctor_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found")

    start = date.fromisoformat(from_) if from_ else date.today()
    return doctor_service.get_slots_grouped_by_date(db, doctor_id, start, days)


@router.post("/", response_model=DoctorResponse, status_code=status.HTTP_201_CREATED)
def create_doctor(
    data: DoctorCreate,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info("CRUD create doctor name=%s", data.name)
    return doctor_service.create_doctor(db, data)


@router.put("/{doctor_id}", response_model=DoctorResponse)
def update_doctor(
    doctor_id: str,
    data: DoctorUpdate,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    logger.info("CRUD update doctor id=%s", doctor_id)
    require_provider_self(current, DOCTOR_ROLE, doctor_id)
    doctor = doctor_service.update_doctor(db, doctor_id, data)
    if not doctor:
        logger.warning("Doctor not found: %s", doctor_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found")
    return doctor


@router.delete("/{doctor_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_doctor(
    doctor_id: str,
    db: Session = Depends(get_db),
    _admin: CurrentProvider = Depends(get_current_admin),
):
    logger.info("CRUD delete doctor id=%s", doctor_id)
    deleted = doctor_service.delete_doctor(db, doctor_id)
    if not deleted:
        logger.warning("Doctor not found: %s", doctor_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found")
    logger.info("Doctor deleted id=%s", doctor_id)
