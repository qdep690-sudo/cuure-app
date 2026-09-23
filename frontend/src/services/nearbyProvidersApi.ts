import { API_BASE_URL } from "./apiConfig";
import { logger } from "../utils/logger";

export type ServiceArea = {
  id: string;
  label: string;
  lat: number;
  lng: number;
};

export type NearbyProviderType = "doctor" | "nurse";
export type NearbyProviderFilter = "all" | NearbyProviderType;

export type NearbyProvider = {
  id: string;
  provider_type: NearbyProviderType;
  name: string;
  title: string;
  qualification: string;
  clinic: string;
  location_label: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  rating: number;
  review_count: number;
  fee: number;
  availability: string;
  photo?: string | null;
  initials: string;
};

export type NearbyProvidersResponse = {
  providers: NearbyProvider[];
  radius_km: number;
  count: number;
  lat: number;
  lng: number;
};

export type ProvidersByAreaResponse = {
  area_recognized: boolean;
  matched_area: string | null;
  matched_area_label: string | null;
  providers: NearbyProvider[];
  count: number;
};

export async function checkServiceability(params: {
  lat: number;
  lng: number;
}): Promise<{ serviceable: boolean }> {
  const qs = new URLSearchParams({
    lat: String(params.lat),
    lng: String(params.lng),
  });
  const url = `${API_BASE_URL}/providers/check-serviceability?${qs.toString()}`;
  logger.info("nearby", `→ GET serviceability check lat=${params.lat} lng=${params.lng}`);
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : "Failed to check serviceability";
    throw new Error(detail);
  }
  return body as { serviceable: boolean };
}

export async function fetchNearbyProviders(params: {
  lat: number;
  lng: number;
  radiusKm?: number;
  providerType?: NearbyProviderFilter;
}): Promise<NearbyProvidersResponse> {
  const radius = params.radiusKm ?? 30;
  const type = params.providerType ?? "all";
  const qs = new URLSearchParams({
    lat: String(params.lat),
    lng: String(params.lng),
    radius_km: String(radius),
    provider_type: type,
  });
  const url = `${API_BASE_URL}/providers/nearby?${qs.toString()}`;
  logger.info("nearby", `→ GET ${url}`);
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : "Failed to find nearby providers";
    throw new Error(detail);
  }
  return body as NearbyProvidersResponse;
}

export async function fetchServiceAreas(): Promise<ServiceArea[]> {
  const url = `${API_BASE_URL}/providers/service-areas`;
  logger.info("nearby", `→ GET service areas`);
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : "Failed to fetch service areas";
    throw new Error(detail);
  }
  return (body.service_areas as ServiceArea[]) || [];
}

export async function fetchProvidersByArea(params: {
  location?: string;
  lat?: number;
  lng?: number;
  providerType?: NearbyProviderFilter;
}): Promise<ProvidersByAreaResponse> {
  const qs = new URLSearchParams();
  if (params.location) qs.append("location", params.location);
  if (params.lat !== undefined) qs.append("lat", String(params.lat));
  if (params.lng !== undefined) qs.append("lng", String(params.lng));
  if (params.providerType) qs.append("provider_type", params.providerType);

  const url = `${API_BASE_URL}/providers/by-area?${qs.toString()}`;
  logger.info("nearby", `→ GET ${url}`);
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : "Failed to find providers by area";
    throw new Error(detail);
  }
  return body as ProvidersByAreaResponse;
}
