"""Nearby care providers (doctors & nurses) discovery."""

from __future__ import annotations

from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.doctor_verification import is_approved
from app.core.logging_config import get_logger
from app.db.database import get_db
from app.models.doctor import Doctor
from app.models.nurse import Nurse
from app.services.geo import availability_label, haversine_km
from app.services import service_zones
from app.services.service_zones import CoordinateError, ServiceZoneConfigError

router = APIRouter(prefix="/api/providers", tags=["providers"])
logger = get_logger("providers")

ProviderKind = Literal["doctor", "nurse"]
ProviderFilter = Literal["all", "doctor", "nurse"]


class NearbyProviderOut(BaseModel):
    id: str
    provider_type: ProviderKind
    name: str
    title: str
    qualification: str = ""
    clinic: str = ""
    location_label: str = ""
    latitude: float
    longitude: float
    distance_km: float
    rating: float = 0
    review_count: int = 0
    fee: float = 0
    availability: str = ""
    photo: Optional[str] = None
    initials: str = ""


class NearbyProvidersResponse(BaseModel):
    providers: List[NearbyProviderOut]
    radius_km: float
    count: int
    lat: float
    lng: float


@router.get("/nearby", response_model=NearbyProvidersResponse)
def nearby_providers(
    lat: float = Query(..., ge=-90, le=90, description="User latitude"),
    lng: float = Query(..., ge=-180, le=180, description="User longitude"),
    radius_km: float = Query(30, ge=1, le=200, description="Search radius in km"),
    provider_type: ProviderFilter = Query("all", description="all | doctor | nurse"),
    db: Session = Depends(get_db),
):
    logger.info(
        "Nearby search lat=%.4f lng=%.4f radius=%.1f type=%s",
        lat,
        lng,
        radius_km,
        provider_type,
    )
    results: list[NearbyProviderOut] = []

    if provider_type in ("all", "doctor"):
        for d in db.query(Doctor).filter(Doctor.latitude.isnot(None), Doctor.longitude.isnot(None)).all():
            if not is_approved(d):
                continue
            dist = haversine_km(lat, lng, float(d.latitude), float(d.longitude))
            if dist > radius_km:
                continue
            results.append(
                NearbyProviderOut(
                    id=d.id,
                    provider_type="doctor",
                    name=d.name,
                    title=d.specialization or "Doctor",
                    qualification=d.qualification or "",
                    clinic=d.clinic or "",
                    location_label=d.location_label or "",
                    latitude=float(d.latitude),
                    longitude=float(d.longitude),
                    distance_km=round(dist, 1),
                    rating=float(d.rating or 0),
                    review_count=int(d.review_count or 0),
                    fee=float(d.fee or 0),
                    availability=availability_label(d.available_from, d.available_to),
                    photo=d.photo,
                    initials=d.initials or "",
                )
            )

    if provider_type in ("all", "nurse"):
        for n in db.query(Nurse).filter(Nurse.latitude.isnot(None), Nurse.longitude.isnot(None)).all():
            dist = haversine_km(lat, lng, float(n.latitude), float(n.longitude))
            if dist > radius_km:
                continue
            results.append(
                NearbyProviderOut(
                    id=n.id,
                    provider_type="nurse",
                    name=n.name,
                    title=n.role or "Nurse",
                    qualification=n.qualification or "",
                    clinic=n.clinic or "",
                    location_label=n.location_label or "",
                    latitude=float(n.latitude),
                    longitude=float(n.longitude),
                    distance_km=round(dist, 1),
                    rating=float(n.rating or 0),
                    review_count=int(n.review_count or 0),
                    fee=float(n.fee or 0),
                    availability=availability_label(n.available_from, n.available_to),
                    photo=n.photo,
                    initials=n.initials or "",
                )
            )

    results.sort(key=lambda p: p.distance_km)
    logger.info("Nearby search returned %s providers", len(results))
    return NearbyProvidersResponse(
        providers=results,
        radius_km=radius_km,
        count=len(results),
        lat=lat,
        lng=lng,
    )


NOT_SERVING_MESSAGE = "We are not serving in this area yet."
SERVICEABLE_MESSAGE = "Great news — we serve your area."
INVALID_COORDINATES_MESSAGE = "We couldn't read this location's coordinates. Please pick a result from the list or drop a pin."
UNAVAILABLE_MESSAGE = "We couldn't verify this location right now. Please try again."


def _serviceability_response(
    lat: object,
    lng: object,
    formatted_address: Optional[str] = None,
    source: Optional[str] = None,
) -> JSONResponse:
    """The one serviceability decision, as the one response shape every caller receives.

    status: "serviceable" | "not_serviceable"   -> HTTP 200
            "invalid_coordinates"               -> HTTP 400 (never treated as serviceable)
            "unavailable" (zone config broken)  -> HTTP 503 (fails closed)
    `detail` mirrors `message` so older clients that read FastAPI-style errors keep working.
    """
    body: dict = {
        "serviceable": False,
        "status": "",
        "message": "",
        "detail": "",
        "zone": None,
        "zone_label": None,
        "lat": None,
        "lng": None,
        "formatted_address": formatted_address,
    }

    def reply(status_code: int, status: str, message: str) -> JSONResponse:
        body.update(status=status, message=message, detail=message)
        return JSONResponse(status_code=status_code, content=body)

    try:
        lat_f, lng_f = service_zones.validate_coordinates(lat, lng)
    except CoordinateError as exc:
        logger.info("[SERVICEABILITY] rejected coordinates source=%s reason=%s", source or "-", exc)
        return reply(400, "invalid_coordinates", f"{INVALID_COORDINATES_MESSAGE} ({exc})")

    body.update(lat=lat_f, lng=lng_f)
    logger.info("[LOCATION] source=%s lat=%.6f lng=%.6f", source or "-", lat_f, lng_f)
    try:
        result = service_zones.evaluate_serviceability(lat_f, lng_f)
    except ServiceZoneConfigError:
        logger.exception("[SERVICEABILITY] zone configuration unusable — failing closed")
        return reply(503, "unavailable", UNAVAILABLE_MESSAGE)

    body.update(zone=result.zone_id, zone_label=result.zone_label)
    if result.serviceable:
        body["serviceable"] = True
        return reply(200, "serviceable", SERVICEABLE_MESSAGE)
    return reply(200, "not_serviceable", NOT_SERVING_MESSAGE)


@router.get("/check-serviceability")
def check_serviceability(
    lat: Optional[str] = Query(None, description="Latitude (WGS84)"),
    lng: Optional[str] = Query(None, description="Longitude (WGS84)"),
):
    """Is this coordinate inside a configured Cuure service zone?

    Coordinates are the only input to the decision — locality, city, PIN and address text,
    and whether any provider is currently available there, are never part of it.
    """
    return _serviceability_response(lat, lng)


@router.post("/check-serviceability")
async def check_serviceability_post(request: Request):
    """Same decision as GET, with the selected location as a JSON body.

    Body: {"lat": number, "lng": number, "address"?: string, "source"?: string, ...}. Only `lat` and
    `lng` affect the result; the rest is logged. Identical for GPS, search and pin selection.
    """
    try:
        payload = await request.json()
    except Exception:
        payload = None
    if not isinstance(payload, dict):
        return _serviceability_response(None, None)
    address = payload.get("address")
    source = payload.get("source")
    for numeric_only in ("lat", "lng"):
        # JSON strings are not coordinates; reject them instead of silently converting.
        if isinstance(payload.get(numeric_only), str):
            payload[numeric_only] = None
    return _serviceability_response(
        payload.get("lat"),
        payload.get("lng"),
        formatted_address=address if isinstance(address, str) else None,
        source=source if isinstance(source, str) else None,
    )


@router.get("/service-areas")
def list_service_areas():
    """List all supported service areas."""
    from app.services.service_areas import list_service_areas as get_areas

    areas = get_areas()
    logger.info("Returning %s service areas", len(areas))
    return {"service_areas": areas}


class ProvidersByAreaResponse(BaseModel):
    serviceable: bool = True
    message: Optional[str] = None
    area_recognized: bool
    matched_area: Optional[str] = None
    matched_area_label: Optional[str] = None
    providers: List[NearbyProviderOut]
    count: int


@router.get("/by-area", response_model=ProvidersByAreaResponse)
def providers_by_service_area(
    lat: Optional[str] = Query(None, description="Selected location latitude"),
    lng: Optional[str] = Query(None, description="Selected location longitude"),
    location: Optional[str] = Query(None, description="Deprecated and ignored — coordinates decide."),
    provider_type: ProviderFilter = Query("all", description="all | doctor | nurse"),
    db: Session = Depends(get_db),
):
    """Providers who opted in to the locality the (serviceable) coordinates fall in.

    Locality text is never used to decide anything: the coordinates must first pass the same
    zone check as /check-serviceability, then the nearest provider locality is chosen from them.
    """
    from app.services.service_areas import deserialize_service_areas, resolve_matched_area

    try:
        lat_f, lng_f = service_zones.validate_coordinates(lat, lng)
    except CoordinateError as exc:
        return JSONResponse(
            status_code=400,
            content={"detail": f"{INVALID_COORDINATES_MESSAGE} ({exc})", "status": "invalid_coordinates"},
        )
    try:
        zone_ok, _, _ = service_zones.check_serviceability(lat_f, lng_f)
    except ServiceZoneConfigError:
        logger.exception("[SERVICEABILITY] zone configuration unusable — failing closed")
        return JSONResponse(status_code=503, content={"detail": UNAVAILABLE_MESSAGE, "status": "unavailable"})
    if not zone_ok:
        return ProvidersByAreaResponse(
            serviceable=False,
            message=NOT_SERVING_MESSAGE,
            area_recognized=False,
            providers=[],
            count=0,
        )

    lat, lng = lat_f, lng_f
    matched_area, matched_area_label = resolve_matched_area(lat, lng)
    if not matched_area:
        return ProvidersByAreaResponse(area_recognized=False, providers=[], count=0)

    results: list[NearbyProviderOut] = []

    if provider_type in ("all", "doctor"):
        for d in db.query(Doctor).filter(Doctor.latitude.isnot(None), Doctor.longitude.isnot(None)).all():
            if not is_approved(d):
                continue

            service_areas = deserialize_service_areas(d.service_areas)
            if matched_area not in service_areas:
                continue

            dist = haversine_km(lat, lng, float(d.latitude), float(d.longitude))
            results.append(
                NearbyProviderOut(
                    id=d.id,
                    provider_type="doctor",
                    name=d.name,
                    title=d.specialization or "Doctor",
                    qualification=d.qualification or "",
                    clinic=d.clinic or "",
                    location_label=d.location_label or "",
                    latitude=float(d.latitude),
                    longitude=float(d.longitude),
                    distance_km=round(dist, 1),
                    rating=float(d.rating or 0),
                    review_count=int(d.review_count or 0),
                    fee=float(d.fee or 0),
                    availability=availability_label(d.available_from, d.available_to),
                    photo=d.photo,
                    initials=d.initials or "",
                )
            )

    if provider_type in ("all", "nurse"):
        for n in db.query(Nurse).filter(Nurse.latitude.isnot(None), Nurse.longitude.isnot(None)).all():
            service_areas = deserialize_service_areas(n.service_areas)
            if matched_area not in service_areas:
                continue

            dist = haversine_km(lat, lng, float(n.latitude), float(n.longitude))
            results.append(
                NearbyProviderOut(
                    id=n.id,
                    provider_type="nurse",
                    name=n.name,
                    title=n.role or "Nurse",
                    qualification=n.qualification or "",
                    clinic=n.clinic or "",
                    location_label=n.location_label or "",
                    latitude=float(n.latitude),
                    longitude=float(n.longitude),
                    distance_km=round(dist, 1),
                    rating=float(n.rating or 0),
                    review_count=int(n.review_count or 0),
                    fee=float(n.fee or 0),
                    availability=availability_label(n.available_from, n.available_to),
                    photo=n.photo,
                    initials=n.initials or "",
                )
            )

    results.sort(key=lambda p: p.distance_km)

    logger.info("[PROVIDERS] Found %s providers for area: %s", len(results), matched_area)

    return ProvidersByAreaResponse(
        area_recognized=True,
        matched_area=matched_area,
        matched_area_label=matched_area_label,
        providers=results,
        count=len(results),
    )
