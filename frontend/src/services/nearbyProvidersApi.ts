import { API_ROOT_URL } from "./apiConfig";
import { logger } from "../utils/logger";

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

export async function checkServiceability(params: {
  lat: number;
  lng: number;
}): Promise<{ serviceable: boolean }> {
  const qs = new URLSearchParams({
    lat: String(params.lat),
    lng: String(params.lng),
  });
  const url = `${API_ROOT_URL}/api/providers/check-serviceability?${qs.toString()}`;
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
  const url = `${API_ROOT_URL}/api/providers/nearby?${qs.toString()}`;
  logger.info("nearby", `→ GET ${url}`);
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : "Failed to find nearby providers";
    throw new Error(detail);
  }
  return body as NearbyProvidersResponse;
}
