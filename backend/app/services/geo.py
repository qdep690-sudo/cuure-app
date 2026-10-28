"""Geospatial helpers for nearby provider discovery (SQLite-friendly)."""

from __future__ import annotations

import math
from datetime import datetime, time
from typing import Literal, Optional

EARTH_RADIUS_KM = 6371.0


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two WGS84 points in kilometers."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return EARTH_RADIUS_KM * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def availability_label(available_from: Optional[time], available_to: Optional[time]) -> str:
    """Lightweight status string from provider working hours."""
    start = available_from or time(9, 0)
    end = available_to or time(18, 0)
    now = datetime.now().time()
    if start <= now <= end:
        return "Available Today"
    return f"Next: Tomorrow {start.strftime('%I:%M %p').lstrip('0')}"


ProviderType = Literal["doctor", "nurse"]
