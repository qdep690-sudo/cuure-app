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
  /** False when the coordinates are outside every service zone (backend decides). */
  serviceable?: boolean;
  message?: string | null;
  area_recognized: boolean;
  matched_area: string | null;
  matched_area_label: string | null;
  providers: NearbyProvider[];
  count: number;
};

/**
 * Location serviceability only (does Cuure operate here?). Independent of provider availability.
 */
export type ServiceabilityStatus = "serviceable" | "not_serviceable" | "invalid_coordinates";

export type ServiceabilityCheckResult = {
  serviceable: boolean;
  /** What the backend decided; `message` is what to show the user. */
  status: ServiceabilityStatus;
  message: string;
  zone: string | null;
  zoneLabel: string | null;
};

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkServiceability(params: {
  lat: number;
  lng: number;
  address?: string;
  placeId?: string;
  locality?: string;
  city?: string;
  pincode?: string;
  /** "google_places" | "current_location" — logging only, never affects the decision. */
  source?: string;
}): Promise<ServiceabilityCheckResult> {
  const url = `${API_BASE_URL}/providers/check-serviceability`;
  logger.info("SERVICEABILITY", `→ POST source=${params.source ?? "-"} ${params.address ?? ""}`, {
    lat: params.lat,
    lng: params.lng,
  });
  const res = await fetchWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      lat: params.lat,
      lng: params.lng,
      address: params.address,
      place_id: params.placeId,
      locality: params.locality,
      city: params.city,
      pincode: params.pincode,
      source: params.source,
    }),
  });
  const body = await res.json().catch(() => ({}));
  // 400 = the backend judged the coordinates unusable. That is an answer, not a failure.
  if (res.status === 400 && body?.status === "invalid_coordinates") {
    return {
      serviceable: false,
      status: "invalid_coordinates",
      message: typeof body?.message === "string" ? body.message : "Please pick a valid location.",
      zone: null,
      zoneLabel: null,
    };
  }
  if (!res.ok) {
    const detail =
      typeof body?.message === "string"
        ? body.message
        : typeof body?.detail === "string"
          ? body.detail
          : "Failed to check serviceability";
    throw new Error(detail);
  }
  // Only an explicit `serviceable: true` with status "serviceable" counts; anything else is a no.
  const serviceable = body?.serviceable === true && body?.status === "serviceable";
  return {
    serviceable,
    status: serviceable ? "serviceable" : "not_serviceable",
    message: typeof body?.message === "string" ? body.message : "",
    zone: body?.zone ?? null,
    zoneLabel: body?.zone_label ?? null,
  };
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
  const res = await fetchWithTimeout(url);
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
  const res = await fetchWithTimeout(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : "Failed to fetch service areas";
    throw new Error(detail);
  }
  return (body.service_areas as ServiceArea[]) || [];
}

/** Providers for a location, matched from its coordinates only (address text is never sent). */
export async function fetchProvidersByArea(params: {
  lat: number;
  lng: number;
  providerType?: NearbyProviderFilter;
}): Promise<ProvidersByAreaResponse> {
  const qs = new URLSearchParams({ lat: String(params.lat), lng: String(params.lng) });
  if (params.providerType) qs.append("provider_type", params.providerType);

  const url = `${API_BASE_URL}/providers/by-area?${qs.toString()}`;
  logger.info("nearby", `→ GET ${url}`);
  const res = await fetchWithTimeout(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : "Failed to find providers by area";
    throw new Error(detail);
  }
  return body as ProvidersByAreaResponse;
}
