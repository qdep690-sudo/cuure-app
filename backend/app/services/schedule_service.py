"""Doctor calendar scheduling: weekly recurring template + per-date overrides.

`get_day_schedule` is the single source of truth for what a doctor's day looks
like — it merges the weekly template, that date's overrides (`DoctorSlot`
rows), and confirmed bookings. Both the patient-facing available-slots
endpoint and the booking-validity check in bookings_controller read through
this function so the two can never disagree.
"""

from __future__ import annotations

import calendar
from datetime import date as date_cls, datetime, timedelta
from typing import Dict, List, Optional
from uuid import uuid4

from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from app.core.timeutils import ensure_not_past_date, today_in_app_tz, now_in_app_tz
from app.models.AppointmentRequest import AppointmentRequest
from app.models.doctor import Doctor
from app.models.doctor_day_override import DoctorDayOverride
from app.models.doctor_slot import DoctorSlot
from app.models.doctor_weekly_slot import DoctorWeeklySlot

logger = get_logger("schedule_service")

TIME_FORMAT = "%I:%M %p"


def normalize_time_label(raw: str) -> str:
    """Parse a time like '9:00am' / '09:00 AM' into the canonical '09:00 AM' form."""
    text = str(raw or "").strip().upper()
    try:
        parsed = datetime.strptime(text, TIME_FORMAT)
    except ValueError:
        raise ValueError(f"Invalid time format: {raw!r}. Expected like '10:00 AM'.")
    return parsed.strftime(TIME_FORMAT)


def time_to_minutes(label: str) -> int:
    parsed = datetime.strptime(label, TIME_FORMAT)
    return parsed.hour * 60 + parsed.minute


def group_for_time(label: str) -> str:
    parsed = datetime.strptime(label, TIME_FORMAT)
    if parsed.hour < 12:
        return "Morning"
    if parsed.hour < 17:
        return "Afternoon"
    return "Evening"


def _booked_map(
    db: Session, doctor_id: str, target_date: date_cls, exclude_booking_id: Optional[int] = None
) -> Dict[str, int]:
    q = db.query(AppointmentRequest).filter(
        AppointmentRequest.doctor_id == doctor_id,
        AppointmentRequest.date == target_date,
        AppointmentRequest.status != "cancelled",
    )
    if exclude_booking_id is not None:
        q = q.filter(AppointmentRequest.id != exclude_booking_id)
    return {row.slot: row.id for row in q.all()}


def get_day_override(db: Session, doctor_id: str, target_date: date_cls) -> Optional[DoctorDayOverride]:
    return (
        db.query(DoctorDayOverride)
        .filter(DoctorDayOverride.doctor_id == doctor_id, DoctorDayOverride.date == target_date)
        .first()
    )


def _maybe_seed_weekly(db: Session, doctor_id: str) -> None:
    """Lazily backfill a weekly template the first time this doctor's schedule is read.

    Covers doctors created after the app's startup seed pass ran (every new
    registration), not just doctors that existed when the server started.
    """
    has_any = db.query(DoctorWeeklySlot.id).filter(DoctorWeeklySlot.doctor_id == doctor_id).first()
    if has_any:
        return
    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if doctor:
        ensure_weekly_seed_for_doctor(db, doctor)


def get_day_schedule(
    db: Session, doctor_id: str, target_date: date_cls, exclude_booking_id: Optional[int] = None
) -> List[dict]:
    """Merged view of one day: [{time, group, status, source, id, booking_id}], chronological.

    `exclude_booking_id` lets a reschedule-in-progress treat its own current slot as
    not-booked, so the patient/doctor can re-select or keep the same time.
    """
    _maybe_seed_weekly(db, doctor_id)
    weekday = target_date.weekday()
    override = get_day_override(db, doctor_id, target_date)
    day_mode = override.mode if override else "scheduled"

    slots: Dict[str, dict] = {}

    weekly_rows = (
        db.query(DoctorWeeklySlot)
        .filter(
            DoctorWeeklySlot.doctor_id == doctor_id,
            DoctorWeeklySlot.weekday == weekday,
            DoctorWeeklySlot.enabled == True,  # noqa: E712
        )
        .all()
    )
    for row in weekly_rows:
        slots[row.time] = {
            "time": row.time,
            "group": row.group,
            "status": "available",
            "source": "weekly",
            "id": None,
            "booking_id": None,
        }

    date_rows = (
        db.query(DoctorSlot)
        .filter(DoctorSlot.doctor_id == doctor_id, DoctorSlot.date == target_date)
        .all()
    )
    for row in date_rows:
        slots[row.time] = {
            "time": row.time,
            "group": row.group,
            "status": row.status,
            "source": "custom",
            "id": row.id,
            "booking_id": None,
        }

    if day_mode in ("full_busy", "leave"):
        for entry in slots.values():
            entry["status"] = "busy"

    booked = _booked_map(db, doctor_id, target_date, exclude_booking_id=exclude_booking_id)
    for slot_time, booking_id in booked.items():
        if slot_time in slots:
            slots[slot_time]["status"] = "booked"
            slots[slot_time]["booking_id"] = booking_id
        else:
            # A confirmed booking must always be visible, even if the underlying
            # template/override slot was later removed.
            slots[slot_time] = {
                "time": slot_time,
                "group": group_for_time(slot_time),
                "status": "booked",
                "source": "custom",
                "id": None,
                "booking_id": booking_id,
            }

    if target_date == today_in_app_tz():
        now = now_in_app_tz()
        current_minutes = now.hour * 60 + now.minute
        slots = {k: v for k, v in slots.items() if time_to_minutes(k) > current_minutes}

    return sorted(slots.values(), key=lambda v: time_to_minutes(v["time"]))


def get_patient_available_slots(
    db: Session, doctor_id: str, target_date: date_cls, exclude_booking_id: Optional[int] = None
) -> List[str]:
    schedule = get_day_schedule(db, doctor_id, target_date, exclude_booking_id=exclude_booking_id)
    return [entry["time"] for entry in schedule if entry["status"] == "available"]


def is_slot_bookable(
    db: Session,
    doctor_id: str,
    target_date: date_cls,
    raw_time: str,
    exclude_booking_id: Optional[int] = None,
) -> bool:
    try:
        label = normalize_time_label(raw_time)
    except ValueError:
        return False
    schedule = get_day_schedule(db, doctor_id, target_date, exclude_booking_id=exclude_booking_id)
    for entry in schedule:
        if entry["time"] == label:
            return entry["status"] == "available"
    return False


# ---------------------------------------------------------------------------
# Weekly recurring template
# ---------------------------------------------------------------------------

def get_weekly_schedule(db: Session, doctor_id: str) -> List[DoctorWeeklySlot]:
    _maybe_seed_weekly(db, doctor_id)
    return (
        db.query(DoctorWeeklySlot)
        .filter(DoctorWeeklySlot.doctor_id == doctor_id)
        .order_by(DoctorWeeklySlot.weekday.asc())
        .all()
    )


def replace_weekly_schedule(db: Session, doctor_id: str, slots: List[dict]) -> List[DoctorWeeklySlot]:
    """Full replace of the doctor's weekly template. `slots`: [{weekday, time, enabled}]."""
    seen = set()
    normalized = []
    for item in slots:
        weekday = int(item["weekday"])
        if weekday < 0 or weekday > 6:
            raise ValueError(f"Invalid weekday: {weekday}")
        label = normalize_time_label(item["time"])
        key = (weekday, label)
        if key in seen:
            raise ValueError(f"Duplicate slot {label} on weekday {weekday}")
        seen.add(key)
        normalized.append((weekday, label, bool(item.get("enabled", True))))

    db.query(DoctorWeeklySlot).filter(DoctorWeeklySlot.doctor_id == doctor_id).delete()

    rows = []
    for weekday, label, enabled in normalized:
        row = DoctorWeeklySlot(
            id=str(uuid4()),
            doctor_id=doctor_id,
            weekday=weekday,
            time=label,
            group=group_for_time(label),
            enabled=enabled,
        )
        db.add(row)
        rows.append(row)
    db.commit()
    for row in rows:
        db.refresh(row)
    return sorted(rows, key=lambda r: (r.weekday, time_to_minutes(r.time)))


def _weekly_hit(db: Session, doctor_id: str, target_date: date_cls, label: str) -> Optional[DoctorWeeklySlot]:
    return (
        db.query(DoctorWeeklySlot)
        .filter(
            DoctorWeeklySlot.doctor_id == doctor_id,
            DoctorWeeklySlot.weekday == target_date.weekday(),
            DoctorWeeklySlot.time == label,
            DoctorWeeklySlot.enabled == True,  # noqa: E712
        )
        .first()
    )


# ---------------------------------------------------------------------------
# Date-specific overrides (backed by DoctorSlot)
# ---------------------------------------------------------------------------

def add_day_slot(db: Session, doctor_id: str, target_date: date_cls, raw_time: str) -> DoctorSlot:
    ensure_not_past_date(target_date)
    label = normalize_time_label(raw_time)

    existing = (
        db.query(DoctorSlot)
        .filter(DoctorSlot.doctor_id == doctor_id, DoctorSlot.date == target_date, DoctorSlot.time == label)
        .first()
    )
    if existing:
        raise ValueError("A slot already exists at this time on this date.")
    if _weekly_hit(db, doctor_id, target_date, label):
        raise ValueError("This time is already part of the weekly schedule for this date.")

    row = DoctorSlot(
        id=str(uuid4()),
        doctor_id=doctor_id,
        date=target_date,
        time=label,
        status="available",
        group=group_for_time(label),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def set_day_slot_status(
    db: Session, doctor_id: str, target_date: date_cls, raw_time: str, status: str
) -> None:
    if status not in ("available", "busy"):
        raise ValueError("Status must be 'available' or 'busy'.")
    ensure_not_past_date(target_date)
    label = normalize_time_label(raw_time)

    booked = _booked_map(db, doctor_id, target_date)
    if label in booked:
        raise PermissionError("This slot is already booked and cannot be changed.")

    weekly_hit = _weekly_hit(db, doctor_id, target_date, label)
    row = (
        db.query(DoctorSlot)
        .filter(DoctorSlot.doctor_id == doctor_id, DoctorSlot.date == target_date, DoctorSlot.time == label)
        .first()
    )

    if status == "available":
        if weekly_hit:
            # Restore the template default by removing any override.
            if row:
                db.delete(row)
                db.commit()
            return
        if row:
            row.status = "available"
            db.commit()
            return
        raise LookupError("No such slot. Use add-slot to create a new one.")

    # status == "busy"
    if row:
        row.status = "busy"
    else:
        row = DoctorSlot(
            id=str(uuid4()),
            doctor_id=doctor_id,
            date=target_date,
            time=label,
            status="busy",
            group=group_for_time(label),
        )
        db.add(row)
    db.commit()


def delete_day_slot(db: Session, doctor_id: str, target_date: date_cls, raw_time: str) -> None:
    ensure_not_past_date(target_date)
    label = normalize_time_label(raw_time)

    booked = _booked_map(db, doctor_id, target_date)
    if label in booked:
        raise PermissionError("This slot is already booked and cannot be deleted.")

    weekly_hit = _weekly_hit(db, doctor_id, target_date, label)
    row = (
        db.query(DoctorSlot)
        .filter(DoctorSlot.doctor_id == doctor_id, DoctorSlot.date == target_date, DoctorSlot.time == label)
        .first()
    )

    if weekly_hit:
        # Can't remove a recurring slot outright — mark this one date busy instead,
        # leaving every other week's copy of this slot untouched.
        if row:
            row.status = "busy"
        else:
            row = DoctorSlot(
                id=str(uuid4()),
                doctor_id=doctor_id,
                date=target_date,
                time=label,
                status="busy",
                group=group_for_time(label),
            )
            db.add(row)
        db.commit()
        return

    if not row:
        raise LookupError("No such slot.")
    db.delete(row)
    db.commit()


# ---------------------------------------------------------------------------
# Whole-day override
# ---------------------------------------------------------------------------

def set_day_mode(db: Session, doctor_id: str, target_date: date_cls, mode: str) -> None:
    if mode not in ("scheduled", "full_busy", "leave"):
        raise ValueError(f"Invalid day mode: {mode}")
    ensure_not_past_date(target_date)

    if mode in ("full_busy", "leave"):
        has_bookings = (
            db.query(AppointmentRequest.id)
            .filter(
                AppointmentRequest.doctor_id == doctor_id,
                AppointmentRequest.date == target_date,
                AppointmentRequest.status != "cancelled",
            )
            .first()
        )
        if has_bookings:
            raise PermissionError(
                "This date has confirmed bookings. Resolve or reschedule them before marking the day unavailable."
            )

    row = get_day_override(db, doctor_id, target_date)
    if mode == "scheduled":
        if row:
            db.delete(row)
            db.commit()
        return

    if row:
        row.mode = mode
    else:
        row = DoctorDayOverride(id=str(uuid4()), doctor_id=doctor_id, date=target_date, mode=mode)
        db.add(row)
    db.commit()


# ---------------------------------------------------------------------------
# Month summary (for calendar dots)
# ---------------------------------------------------------------------------

def get_month_summary(db: Session, doctor_id: str, year: int, month: int) -> Dict[str, dict]:
    days_in_month = calendar.monthrange(year, month)[1]
    dates = [date_cls(year, month, d) for d in range(1, days_in_month + 1)]
    start, end = dates[0], dates[-1]

    overrides = {
        row.date: row.mode
        for row in db.query(DoctorDayOverride).filter(
            DoctorDayOverride.doctor_id == doctor_id,
            DoctorDayOverride.date >= start,
            DoctorDayOverride.date <= end,
        )
    }
    custom_dates = {
        row[0]
        for row in db.query(DoctorSlot.date)
        .filter(DoctorSlot.doctor_id == doctor_id, DoctorSlot.date >= start, DoctorSlot.date <= end)
        .distinct()
    }
    booking_dates = {
        row[0]
        for row in db.query(AppointmentRequest.date)
        .filter(
            AppointmentRequest.doctor_id == doctor_id,
            AppointmentRequest.date >= start,
            AppointmentRequest.date <= end,
            AppointmentRequest.status != "cancelled",
        )
        .distinct()
    }

    result: Dict[str, dict] = {}
    for d in dates:
        mode = overrides.get(d, "scheduled")
        if mode in ("full_busy", "leave"):
            has_availability = False
        else:
            has_availability = any(
                entry["status"] == "available" for entry in get_day_schedule(db, doctor_id, d)
            )
        result[d.isoformat()] = {
            "has_availability": has_availability,
            "day_mode": mode,
            "has_bookings": d in booking_dates,
            "is_custom": d in custom_dates,
        }
    return result


# ---------------------------------------------------------------------------
# Backward-compat seed: reproduce today's flat available_from/available_to
# behavior as a weekly template, so doctors who never open the new calendar
# screen keep booking exactly as before.
# ---------------------------------------------------------------------------

def ensure_weekly_seed_for_doctor(db: Session, doctor: Doctor) -> bool:
    already_has = (
        db.query(DoctorWeeklySlot.id).filter(DoctorWeeklySlot.doctor_id == doctor.id).first()
    )
    if already_has:
        return False
    if not doctor.available_from or not doctor.available_to:
        return False

    anchor = date_cls.today()
    start_dt = datetime.combine(anchor, doctor.available_from)
    end_dt = datetime.combine(anchor, doctor.available_to)
    labels = []
    current = start_dt
    while current < end_dt:
        labels.append(current.strftime(TIME_FORMAT))
        current += timedelta(hours=1)
    if not labels:
        return False

    for weekday in range(7):
        for label in labels:
            db.add(
                DoctorWeeklySlot(
                    id=str(uuid4()),
                    doctor_id=doctor.id,
                    weekday=weekday,
                    time=label,
                    group=group_for_time(label),
                    enabled=True,
                )
            )
    db.commit()
    return True


def seed_all_missing_weekly_schedules(db: Session) -> int:
    seeded = 0
    for doctor in db.query(Doctor).all():
        if ensure_weekly_seed_for_doctor(db, doctor):
            seeded += 1
    if seeded:
        logger.info("Seeded weekly schedule from available_from/available_to for %s doctor(s)", seeded)
    return seeded
