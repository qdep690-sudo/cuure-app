"""Nearby care providers (doctors & nurses) discovery."""

from __future__ import annotations

from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.doctor_verification import is_approved
from app.core.logging_config import get_logger
from app.db.database import get_db
from app.models.doctor import Doctor
from app.models.nurse import Nurse
from app.services.geo import availability_label, haversine_km
from app.services.service_zones import check_serviceability as check_zone_serviceability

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


@router.get("/check-serviceability")
def check_serviceability(
    lat: float = Query(..., ge=-90, le=90, description="User latitude"),
    lng: float = Query(..., ge=-180, le=180, description="User longitude"),
):
    """Check if a coordinate falls inside a configured Cuure service zone.

    Coordinates are the only input to this decision — locality/city text, and whether
    any provider is currently available there, are never part of it.
    """
    serviceable, zone_id, zone_label = check_zone_serviceability(lat, lng)
    return {
        "serviceable": serviceable,
        "zone": zone_id,
        "zone_label": zone_label,
        "lat": lat,
        "lng": lng,
    }


class ServiceabilityRequest(BaseModel):
    lat: float = Field(..., ge=-90, le=90)
    lng: float = Field(..., ge=-180, le=180)
    address: Optional[str] = None
    place_id: Optional[str] = None
    locality: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    source: Optional[str] = None  # "google_places" | "current_location" — logging only


@router.post("/check-serviceability")
def check_serviceability_post(body: ServiceabilityRequest):
    """Same decision as GET, accepting the selected location as JSON.

    Location serviceability only — independent of whether a provider is currently available,
    and identical regardless of whether the coordinate came from Google Places or GPS.
    """
    logger.info(
        "[LOCATION] source=%s address=%s lat=%.6f lng=%.6f",
        body.source or "-",
        body.address or "-",
        body.lat,
        body.lng,
    )
    serviceable, zone_id, zone_label = check_zone_serviceability(body.lat, body.lng)
    return {
        "serviceable": serviceable,
        "zone": zone_id,
        "zone_label": zone_label,
        "lat": body.lat,
        "lng": body.lng,
        "formatted_address": body.address,
    }


@router.get("/service-areas")
def list_service_areas():
    """List all supported service areas."""
    from app.services.service_areas import list_service_areas as get_areas

    areas = get_areas()
    logger.info("Returning %s service areas", len(areas))
    return {"service_areas": areas}


class ProvidersByAreaResponse(BaseModel):
    area_recognized: bool
    matched_area: Optional[str] = None
    matched_area_label: Optional[str] = None
    providers: List[NearbyProviderOut]
    count: int


@router.get("/by-area", response_model=ProvidersByAreaResponse)
def providers_by_service_area(
    location: Optional[str] = Query(None, description="Location text to match"),
    lat: Optional[float] = Query(None, ge=-90, le=90, description="User latitude"),
    lng: Optional[float] = Query(None, ge=-180, le=180, description="User longitude"),
    provider_type: ProviderFilter = Query("all", description="all | doctor | nurse"),
    db: Session = Depends(get_db),
):
    """Find providers by service area matching or GPS nearest fallback."""
    from app.services.service_areas import (
        match_service_area,
        nearest_service_area,
        deserialize_service_areas,
        SERVICE_AREA_BY_ID,
    )

    logger.info("[LOCATION] Raw patient location: location=%s lat=%.4f lng=%.4f", location, lat or 0, lng or 0)

    matched_area = None
    matched_area_label = None

    if location and location.strip():
        matched_area = match_service_area(location)
        if matched_area and matched_area in SERVICE_AREA_BY_ID:
            matched_area_label = SERVICE_AREA_BY_ID[matched_area]["label"]
    elif lat is not None and lng is not None:
        matched_area = nearest_service_area(lat, lng, max_km=25.0)
        if matched_area and matched_area in SERVICE_AREA_BY_ID:
            matched_area_label = SERVICE_AREA_BY_ID[matched_area]["label"]

    if not matched_area:
        logger.info("[SERVICEABILITY] No service area match for: %s", location or f"({lat}, {lng})")
        return ProvidersByAreaResponse(
            area_recognized=False,
            matched_area=None,
            matched_area_label=None,
            providers=[],
            count=0,
        )

    results: list[NearbyProviderOut] = []

    if provider_type in ("all", "doctor"):
        for d in db.query(Doctor).filter(Doctor.latitude.isnot(None), Doctor.longitude.isnot(None)).all():
            if not is_approved(d):
                continue

            service_areas = deserialize_service_areas(d.service_areas)
            if matched_area not in service_areas:
                continue

            dist = haversine_km(lat or 0, lng or 0, float(d.latitude), float(d.longitude)) if lat and lng else 0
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

            dist = haversine_km(lat or 0, lng or 0, float(n.latitude), float(n.longitude)) if lat and lng else 0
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

    if lat and lng:
        results.sort(key=lambda p: p.distance_km)

    logger.info("[PROVIDERS] Found %s providers for area: %s", len(results), matched_area)

    return ProvidersByAreaResponse(
        area_recognized=True,
        matched_area=matched_area,
        matched_area_label=matched_area_label,
        providers=results,
        count=len(results),
    )
