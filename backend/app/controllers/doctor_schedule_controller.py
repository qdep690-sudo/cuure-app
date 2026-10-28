from datetime import date as DateType

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.auth import DOCTOR_ROLE, CurrentProvider, get_current_approved_doctor, require_provider_self
from app.core.logging_config import get_logger
from app.db.database import get_db
from app.models.doctor import Doctor
from app.schemas.schedule import (
    AddDayRangeIn,
    AddDaySlotIn,
    DayModeIn,
    DayScheduleOut,
    DaySlotOut,
    MonthDateSummary,
    MonthSummaryOut,
    WeeklyScheduleIn,
    WeeklyScheduleOut,
    WeeklySlotOut,
)
from app.services import schedule_service

router = APIRouter(prefix="/api/doctors", tags=["doctor-schedule"])
logger = get_logger("doctor_schedule")


def _require_doctor(db: Session, doctor_id: str) -> Doctor:
    doctor = db.get(Doctor, doctor_id)
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")
    return doctor


@router.get("/{doctor_id}/schedule/weekly", response_model=WeeklyScheduleOut)
def get_weekly_schedule(
    doctor_id: str,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    require_provider_self(current, DOCTOR_ROLE, doctor_id)
    _require_doctor(db, doctor_id)
    rows = schedule_service.get_weekly_schedule(db, doctor_id)
    return {
        "doctor_id": doctor_id,
        "slots": [
            WeeklySlotOut(id=r.id, weekday=r.weekday, time=r.time, group=r.group, enabled=r.enabled)
            for r in rows
        ],
    }


@router.put("/{doctor_id}/schedule/weekly", response_model=WeeklyScheduleOut)
def put_weekly_schedule(
    doctor_id: str,
    payload: WeeklyScheduleIn,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    require_provider_self(current, DOCTOR_ROLE, doctor_id)
    _require_doctor(db, doctor_id)
    try:
        rows = schedule_service.replace_weekly_schedule(
            db, doctor_id, [s.model_dump() for s in payload.slots]
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    logger.info("Doctor %s replaced weekly schedule (%s slots)", doctor_id, len(rows))
    return {
        "doctor_id": doctor_id,
        "slots": [
            WeeklySlotOut(id=r.id, weekday=r.weekday, time=r.time, group=r.group, enabled=r.enabled)
            for r in rows
        ],
    }


@router.get("/{doctor_id}/schedule/day", response_model=DayScheduleOut)
def get_day_schedule(
    doctor_id: str,
    date: DateType = Query(...),
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    require_provider_self(current, DOCTOR_ROLE, doctor_id)
    _require_doctor(db, doctor_id)
    override = schedule_service.get_day_override(db, doctor_id, date)
    day_mode = override.mode if override else "scheduled"
    entries = schedule_service.get_day_schedule(db, doctor_id, date)
    return {
        "doctor_id": doctor_id,
        "date": date,
        "day_mode": day_mode,
        "slots": [DaySlotOut(**e) for e in entries],
    }


@router.post("/{doctor_id}/schedule/day", response_model=DaySlotOut, status_code=status.HTTP_201_CREATED)
def add_day_slot(
    doctor_id: str,
    payload: AddDaySlotIn,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    require_provider_self(current, DOCTOR_ROLE, doctor_id)
    _require_doctor(db, doctor_id)
    try:
        row = schedule_service.add_day_slot(db, doctor_id, payload.date, payload.time)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return DaySlotOut(
        id=row.id, time=row.time, group=row.group, status=row.status, source="custom", booking_id=None
    )


@router.post("/{doctor_id}/schedule/day/range", response_model=list[DaySlotOut])
def add_day_range(
    doctor_id: str,
    payload: AddDayRangeIn,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    require_provider_self(current, DOCTOR_ROLE, doctor_id)
    _require_doctor(db, doctor_id)
    try:
        entries = schedule_service.add_day_range(
            db,
            doctor_id,
            payload.date,
            payload.from_time,
            payload.to_time,
            payload.step_minutes,
            replace=payload.replace,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    logger.info(
        "Doctor %s added range %s-%s on %s (%s slots)",
        doctor_id,
        payload.from_time,
        payload.to_time,
        payload.date,
        len(entries),
    )
    return [DaySlotOut(**e) for e in entries]


@router.patch("/{doctor_id}/schedule/day/status", status_code=status.HTTP_204_NO_CONTENT)
def set_day_slot_status(
    doctor_id: str,
    date: DateType = Query(...),
    time: str = Query(...),
    status_value: str = Query(..., alias="status"),
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    require_provider_self(current, DOCTOR_ROLE, doctor_id)
    _require_doctor(db, doctor_id)
    try:
        schedule_service.set_day_slot_status(db, doctor_id, date, time, status_value)
    except PermissionError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except (ValueError, LookupError) as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/{doctor_id}/schedule/day", status_code=status.HTTP_204_NO_CONTENT)
def delete_day_slot(
    doctor_id: str,
    date: DateType = Query(...),
    time: str = Query(...),
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    require_provider_self(current, DOCTOR_ROLE, doctor_id)
    _require_doctor(db, doctor_id)
    try:
        schedule_service.delete_day_slot(db, doctor_id, date, time)
    except PermissionError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except (ValueError, LookupError) as e:
        raise HTTPException(status_code=404 if isinstance(e, LookupError) else 400, detail=str(e))


@router.put("/{doctor_id}/schedule/day-mode", status_code=status.HTTP_204_NO_CONTENT)
def put_day_mode(
    doctor_id: str,
    payload: DayModeIn,
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    require_provider_self(current, DOCTOR_ROLE, doctor_id)
    _require_doctor(db, doctor_id)
    try:
        schedule_service.set_day_mode(db, doctor_id, payload.date, payload.mode)
    except PermissionError as e:
        raise HTTPException(status_code=409, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/{doctor_id}/schedule/month", response_model=MonthSummaryOut)
def get_month_summary(
    doctor_id: str,
    year: int = Query(..., ge=2000, le=2100),
    month: int = Query(..., ge=1, le=12),
    db: Session = Depends(get_db),
    current: CurrentProvider = Depends(get_current_approved_doctor),
):
    require_provider_self(current, DOCTOR_ROLE, doctor_id)
    _require_doctor(db, doctor_id)
    summary = schedule_service.get_month_summary(db, doctor_id, year, month)
    return {
        "doctor_id": doctor_id,
        "year": year,
        "month": month,
        "dates": {k: MonthDateSummary(**v) for k, v in summary.items()},
    }
