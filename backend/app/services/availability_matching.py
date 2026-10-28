"""Cross-doctor availability search: location eligibility + per-doctor schedule checks.

Orchestrates existing single-purpose services — never reimplements them:
- `service_zones.check_serviceability` decides whether Cuure operates at a point at all.
- `service_areas` resolves a point/address to the doctors who opted into that locality.
- `schedule_service.is_slot_bookable` / `get_day_schedule` remain the single source of
  truth for one doctor's real availability on one date.
- `geo.haversine_km` remains the only distance calculation, display-only.
"""

from __future__ import annotations

from datetime import date as date_cls, timedelta
from typing import List, Optional, Tuple

from sqlalchemy.orm import Session

from app.core.doctor_verification import is_approved
from app.core.logging_config import get_logger
from app.core.timeutils import ensure_not_past_date, now_in_app_tz, today_in_app_tz
from app.models.doctor import Doctor
from app.services import schedule_service, service_zones
from app.services.geo import haversine_km
from app.services.service_areas import deserialize_service_areas, resolve_matched_area

logger = get_logger("availability_matching")

DEFAULT_DAYS_WINDOW = 7
DEFAULT_ALTERNATIVES_LIMIT = 5
NOT_SERVING_MESSAGE = "We are not serving in this area yet."


def find_eligible_doctors(db: Session, lat: float, lng: float) -> List[Tuple[Doctor, float]]:
    """Approved doctors whose service_areas cover the patient's (serviceable) location, nearest first."""
    matched_area, matched_area_label = resolve_matched_area(lat, lng)
    logger.info("[LOCATION] matched_area=%s matched_area_label=%s", matched_area, matched_area_label)
    if not matched_area:
        return []

    results: List[Tuple[Doctor, float]] = []
    for d in db.query(Doctor).filter(Doctor.latitude.isnot(None), Doctor.longitude.isnot(None)).all():
        if not is_approved(d):
            continue
        service_areas = deserialize_service_areas(d.service_areas)
        if matched_area not in service_areas:
            continue
        dist = haversine_km(lat, lng, float(d.latitude), float(d.longitude))
        results.append((d, round(dist, 1)))

    results.sort(key=lambda pair: pair[1])
    return results


def find_next_slots_for_doctor(
    db: Session,
    doctor_id: str,
    start_date: date_cls,
    start_time_label: str,
    days_window: int = DEFAULT_DAYS_WINDOW,
    limit: int = DEFAULT_ALTERNATIVES_LIMIT,
) -> List[Tuple[date_cls, str]]:
    """Nearest future available slots for one doctor, within a bounded search window."""
    start_minutes = schedule_service.time_to_minutes(start_time_label)
    found: List[Tuple[date_cls, str]] = []

    for offset in range(days_window):
        d = start_date + timedelta(days=offset)
        schedule = schedule_service.get_day_schedule(db, doctor_id, d)
        for entry in schedule:
            if entry["status"] != "available":
                continue
            if d == start_date and schedule_service.time_to_minutes(entry["time"]) < start_minutes:
                continue
            found.append((d, entry["time"]))
            if len(found) >= limit:
                return found

    return found


def find_availability(
    db: Session,
    target_date: date_cls,
    requested_time: str,
    lat: float,
    lng: float,
    doctor_id: Optional[str] = None,
) -> dict:
    logger.info(
        "[AVAILABILITY] requested_date=%s requested_time=%s doctor_id=%s",
        target_date,
        requested_time,
        doctor_id or "-",
    )
    logger.info("[LOCATION] lat=%.6f lng=%.6f", lat, lng)

    ensure_not_past_date(target_date)
    try:
        label = schedule_service.normalize_time_label(requested_time)
    except ValueError as exc:
        raise ValueError(str(exc)) from exc

    if target_date == today_in_app_tz():
        now = now_in_app_tz()
        current_minutes = now.hour * 60 + now.minute
        if schedule_service.time_to_minutes(label) <= current_minutes:
            raise ValueError("Requested time has already passed today.")

    serviceable, zone_id, zone_label = service_zones.check_serviceability(lat, lng)
    logger.info("[SERVICEABILITY] serviceable=%s zone=%s", serviceable, zone_id)
    if not serviceable:
        return {
            "serviceable": False,
            "zone_label": None,
            "requested_time": label,
            "preferred_doctor_id": doctor_id,
            "preferred_doctor_name": None,
            "preferred_doctor_status": None,
            "available_doctors": [],
            "next_available_for_preferred_doctor": [],
            "alternatives": [],
            "message": NOT_SERVING_MESSAGE,
        }

    eligible = find_eligible_doctors(db, lat, lng)
    located_doctor_count = (
        db.query(Doctor.id).filter(Doctor.latitude.isnot(None), Doctor.longitude.isnot(None)).count()
    )
    logger.info(
        "[DOCTOR MATCHING] eligible_doctors=%s excluded_doctors=%s",
        len(eligible),
        max(located_doctor_count - len(eligible), 0),
    )

    if not eligible:
        return {
            "serviceable": True,
            "zone_label": zone_label,
            "requested_time": label,
            "preferred_doctor_id": doctor_id,
            "preferred_doctor_name": None,
            "preferred_doctor_status": "not_eligible" if doctor_id else None,
            "available_doctors": [],
            "next_available_for_preferred_doctor": [],
            "alternatives": [],
            "message": "No doctors currently serve your area.",
        }

    dist_by_id = {d.id: dist for d, dist in eligible}
    doctor_by_id = {d.id: d for d, _ in eligible}

    def to_option(d: Doctor, at_time: str) -> dict:
        return {
            "doctor_id": d.id,
            "name": d.name,
            "specialization": d.specialization or "",
            "distance_km": dist_by_id[d.id],
            "available_at": at_time,
        }

    def to_alternative(d: Doctor, on_date: date_cls, at_time: str) -> dict:
        return {
            "doctor_id": d.id,
            "name": d.name,
            "specialization": d.specialization or "",
            "date": on_date,
            "time": at_time,
            "distance_km": dist_by_id[d.id],
        }

    preferred_doctor = doctor_by_id.get(doctor_id) if doctor_id else None
    preferred_status: Optional[str] = None

    if doctor_id and not preferred_doctor:
        preferred_status = "not_eligible"

    if preferred_doctor:
        available = schedule_service.is_slot_bookable(db, preferred_doctor.id, target_date, label)
        logger.info(
            "[SCHEDULE] doctor_id=%s requested_time=%s available=%s",
            preferred_doctor.id,
            label,
            available,
        )
        if available:
            return {
                "serviceable": True,
                "zone_label": zone_label,
                "requested_time": label,
                "preferred_doctor_id": preferred_doctor.id,
                "preferred_doctor_name": preferred_doctor.name,
                "preferred_doctor_status": "available",
                "available_doctors": [to_option(preferred_doctor, label)],
                "next_available_for_preferred_doctor": [],
                "alternatives": [],
                "message": None,
            }

        preferred_status = "unavailable"
        others = []
        for d, _ in eligible:
            if d.id == preferred_doctor.id:
                continue
            if schedule_service.is_slot_bookable(db, d.id, target_date, label):
                others.append(to_option(d, label))

        next_for_preferred = find_next_slots_for_doctor(db, preferred_doctor.id, target_date, label)

        return {
            "serviceable": True,
            "zone_label": zone_label,
            "requested_time": label,
            "preferred_doctor_id": preferred_doctor.id,
            "preferred_doctor_name": preferred_doctor.name,
            "preferred_doctor_status": preferred_status,
            "available_doctors": others,
            "next_available_for_preferred_doctor": [
                to_alternative(preferred_doctor, d, t) for d, t in next_for_preferred
            ],
            "alternatives": [],
            "message": f"Dr. {preferred_doctor.name} isn't available at {label}.",
        }

    # No preferred doctor (or the requested one doesn't serve this location):
    # search every eligible doctor for the exact requested time.
    available_doctors = []
    for d, _ in eligible:
        if schedule_service.is_slot_bookable(db, d.id, target_date, label):
            available_doctors.append(to_option(d, label))

    if available_doctors:
        return {
            "serviceable": True,
            "zone_label": zone_label,
            "requested_time": label,
            "preferred_doctor_id": doctor_id,
            "preferred_doctor_name": None,
            "preferred_doctor_status": preferred_status,
            "available_doctors": available_doctors,
            "next_available_for_preferred_doctor": [],
            "alternatives": [],
            "message": None,
        }

    alternatives: List[Tuple[Doctor, date_cls, str]] = []
    for d, _ in eligible:
        for d_date, d_time in find_next_slots_for_doctor(db, d.id, target_date, label):
            alternatives.append((d, d_date, d_time))

    alternatives.sort(
        key=lambda item: (item[1], schedule_service.time_to_minutes(item[2]), dist_by_id[item[0].id])
    )
    alternatives = alternatives[:DEFAULT_ALTERNATIVES_LIMIT]

    return {
        "serviceable": True,
        "zone_label": zone_label,
        "requested_time": label,
        "preferred_doctor_id": doctor_id,
        "preferred_doctor_name": None,
        "preferred_doctor_status": preferred_status,
        "available_doctors": [],
        "next_available_for_preferred_doctor": [],
        "alternatives": [to_alternative(d, d_date, d_time) for d, d_date, d_time in alternatives],
        "message": f"{label} is unavailable in your area." if not alternatives else None,
    }
