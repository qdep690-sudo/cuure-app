from datetime import date as date_cls, datetime, tzinfo
from typing import Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException

from app.core.config import settings
from app.core.logging_config import get_logger

logger = get_logger("time")

_warned_missing_tz = False


def app_timezone() -> Optional[tzinfo]:
    """Configured clinic timezone, or None when the IANA database is unavailable."""
    global _warned_missing_tz
    try:
        return ZoneInfo(settings.APP_TIMEZONE)
    except (ZoneInfoNotFoundError, ValueError):
        if not _warned_missing_tz:
            logger.warning(
                "Timezone '%s' unavailable (install the 'tzdata' package); using server local time.",
                settings.APP_TIMEZONE,
            )
            _warned_missing_tz = True
        return None


def now_in_app_tz() -> datetime:
    return datetime.now(app_timezone())


def today_in_app_tz() -> date_cls:
    """Current calendar date in the clinic's timezone, not the server's locale."""
    return now_in_app_tz().date()


def ensure_not_past_date(value: date_cls) -> date_cls:
    """Reject appointment dates earlier than today; today and future dates pass."""
    today = today_in_app_tz()
    if value < today:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot book a past date. The earliest bookable date is {today.isoformat()}.",
        )
    return value
