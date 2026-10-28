from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from app.models.doctor import Doctor
from app.models.doctor_slot import DoctorSlot
from app.schemas.doctor import DoctorCreate, DoctorUpdate

logger = get_logger("doctor_service")


def _doctor_to_dict(d: Doctor) -> dict:
    return {
        "id": d.id,
        "name": d.name,
        "specialization": d.specialization,
        "rating": d.rating,
        "fee": d.fee,
        "photo": d.photo,
        "resumeImage": d.resume_image,
        "certificateImage": d.certificate_image,
        "about": d.about,
        "experience": {"years": d.experience_years, "months": d.experience_months or 0},
    }


def get_all_doctors(db: Session) -> list[dict]:
    logger.debug("service: get_all_doctors")
    doctors = db.query(Doctor).order_by(Doctor.name.asc()).all()
    logger.info("service: loaded %s doctors", len(doctors))
    return [_doctor_to_dict(d) for d in doctors]


def get_doctor_by_id(db: Session, doctor_id: str) -> dict | None:
    logger.debug("service: get_doctor_by_id id=%s", doctor_id)
    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        logger.warning("service: doctor not found id=%s", doctor_id)
        return None
    return _doctor_to_dict(doctor)


def create_doctor(db: Session, data: DoctorCreate) -> dict:
    logger.info("service: create_doctor name=%s", data.name)
    payload = data.model_dump()
    exp = payload.pop("experience", {}) or {}
    payload["experience_years"] = exp.get("years", 0)
    payload["experience_months"] = exp.get("months", 0) or 0
    payload["resume_image"] = payload.pop("resumeImage", None)
    payload["certificate_image"] = payload.pop("certificateImage", None)
    doctor = Doctor(**payload)
    db.add(doctor)
    db.commit()
    db.refresh(doctor)
    logger.info("service: doctor created id=%s", doctor.id)
    return _doctor_to_dict(doctor)


def update_doctor(db: Session, doctor_id: str, data: DoctorUpdate) -> dict | None:
    logger.info("service: update_doctor id=%s", doctor_id)
    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        logger.warning("service: doctor not found id=%s", doctor_id)
        return None

    payload = data.model_dump(exclude_unset=True)
    exp = payload.pop("experience", None)
    if exp is not None:
        doctor.experience_years = exp.get("years", doctor.experience_years)
        doctor.experience_months = exp.get("months", doctor.experience_months) or 0

    if "resumeImage" in payload:
        doctor.resume_image = payload.pop("resumeImage")
    if "certificateImage" in payload:
        doctor.certificate_image = payload.pop("certificateImage")

    for field, value in payload.items():
        setattr(doctor, field, value)
    db.commit()
    db.refresh(doctor)
    logger.info("service: doctor updated id=%s", doctor_id)
    return _doctor_to_dict(doctor)


def delete_doctor(db: Session, doctor_id: str) -> bool:
    logger.info("service: delete_doctor id=%s", doctor_id)
    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        logger.warning("service: doctor not found id=%s", doctor_id)
        return False
    db.delete(doctor)
    db.commit()
    logger.info("service: doctor deleted id=%s", doctor_id)
    return True


def get_slots_grouped_by_date(
    db: Session, doctor_id: str, from_date: date, days: int
) -> dict[str, list[dict]]:
    logger.info(
        "service: get_slots doctor=%s from=%s days=%s",
        doctor_id,
        from_date,
        days,
    )
    to_date = from_date + timedelta(days=days - 1)
    rows: list[DoctorSlot] = (
        db.query(DoctorSlot)
        .filter(DoctorSlot.doctor_id == doctor_id)
        .filter(DoctorSlot.date >= from_date)
        .filter(DoctorSlot.date <= to_date)
        .order_by(DoctorSlot.date.asc(), DoctorSlot.time.asc())
        .all()
    )

    out: dict[str, list[dict]] = {}
    for r in rows:
        if r.status == "removed":
            continue
        key = r.date.isoformat()
        out.setdefault(key, []).append(
            {"id": r.id, "time": r.time, "status": r.status, "group": r.group}
        )
    logger.info("service: slots loaded days=%s total=%s", len(out), len(rows))
    return out
