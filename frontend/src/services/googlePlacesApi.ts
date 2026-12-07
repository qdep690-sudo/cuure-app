/**
 * Google Places API (New) + Geocoding helpers.
 *
 * Google only *identifies* a location (address + coordinates). Whether Cuure
 * serves it is decided by the backend (`/api/providers/check-serviceability`).
 *
 * The key is read from EXPO_PUBLIC_GOOGLE_MAPS_API_KEY (frontend/.env, not committed).
 * Both endpoints below allow browser CORS, so the same code runs on Expo web and native.
 */
import { logger } from "../utils/logger";

const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";
const PLACES_BASE = "https://places.googleapis.com/v1";
const GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json";
const TAG = "GOOGLE_PLACES";

/** Bias (not restrict) suggestions toward Cuure's home city so local results rank first. */
const DEFAULT_BIAS = { latitude: 12.2958, longitude: 76.6394, radiusMeters: 50000 };

export type PlaceSuggestion = {
  placeId: string;
  mainText: string;
  secondaryText: string;
  fullText: string;
};

export type ResolvedPlace = {
  placeId?: string;
  formattedAddress: string;
  /** Short name for headers, e.g. "Vijayanagar, Mysuru". */
  shortLabel: string;
  lat: number;
  lng: number;
  locality?: string;
  city?: string;
  pincode?: string;
};

export class GooglePlacesError extends Error {
  constructor(message: string, public kind: "config" | "network" | "api") {
    super(message);
  }
}

export const isGooglePlacesConfigured = () => API_KEY.length > 0;

function requireKey() {
  if (!API_KEY) {
    logger.error(TAG, "EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is not set");
    throw new GooglePlacesError("Location search is not configured.", "config");
  }
}

/** Autocomplete session token: groups keystrokes + the details call into one billed session. */
export function newPlacesSessionToken(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

async function googleFetch(url: string, init: RequestInit): Promise<any> {
  let res: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    res = await fetch(url, { ...init, signal: controller.signal });
  } catch (e: any) {
    logger.error(TAG, `Network error: ${e?.message ?? e}`);
    throw new GooglePlacesError("Network error. Check your connection and try again.", "network");
  } finally {
    clearTimeout(timeout);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body?.error?.message || `HTTP ${res.status}`;
    logger.error(TAG, `API error: ${msg}`);
    throw new GooglePlacesError("Location search is unavailable right now.", "api");
  }
  return body;
}

type AddressComponent = { longText?: string; long_name?: string; types: string[] };

function pickComponent(components: AddressComponent[], ...types: string[]): string | undefined {
  for (const t of types) {
    const c = components.find((x) => x.types?.includes(t));
    const text = c?.longText ?? c?.long_name;
    if (text) return text;
  }
  return undefined;
}

function toResolvedPlace(args: {
  placeId?: string;
  formattedAddress: string;
  displayName?: string;
  lat: number;
  lng: number;
  components: AddressComponent[];
}): ResolvedPlace {
  const c = args.components;
  const locality = pickComponent(c, "sublocality_level_1", "sublocality", "neighborhood");
  const city = pickComponent(c, "locality", "administrative_area_level_3", "administrative_area_level_2");
  const pincode = pickComponent(c, "postal_code");
  const head = args.displayName || locality;
  const shortLabel =
    [head, city].filter((v, i, arr) => !!v && arr.indexOf(v) === i).join(", ") || args.formattedAddress;
  return {
    placeId: args.placeId,
    formattedAddress: args.formattedAddress,
    shortLabel,
    lat: args.lat,
    lng: args.lng,
    locality,
    city,
    pincode,
  };
}

/** Places Autocomplete (New). Accepts any address, locality, landmark, pincode, city or area. */
export async function autocompletePlaces(
  input: string,
  sessionToken: string,
  bias?: { lat: number; lng: number }
): Promise<PlaceSuggestion[]> {
  requireKey();
  const text = input.trim();
  if (text.length < 2) return [];
  const center = bias
    ? { latitude: bias.lat, longitude: bias.lng }
    : { latitude: DEFAULT_BIAS.latitude, longitude: DEFAULT_BIAS.longitude };

  logger.debug(TAG, `Autocomplete "${text}"`);
  const body = await googleFetch(`${PLACES_BASE}/places:autocomplete`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": API_KEY },
    body: JSON.stringify({
      input: text,
      sessionToken,
      includedRegionCodes: ["in"],
      locationBias: { circle: { center, radius: DEFAULT_BIAS.radiusMeters } },
    }),
  });

  const suggestions: PlaceSuggestion[] = (body?.suggestions ?? [])
    .map((s: any) => s?.placePrediction)
    .filter((p: any) => p?.placeId)
    .map((p: any) => ({
      placeId: p.placeId,
      mainText: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "",
      secondaryText: p.structuredFormat?.secondaryText?.text ?? "",
      fullText: p.text?.text ?? "",
    }));
  logger.info(TAG, `Autocomplete "${text}" → ${suggestions.length} suggestions`);
  return suggestions;
}

/** Place Details (New): resolve a suggestion to formatted address + coordinates. */
export async function getPlaceDetails(placeId: string, sessionToken?: string): Promise<ResolvedPlace> {
  requireKey();
  const qs = sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : "";
  const body = await googleFetch(`${PLACES_BASE}/places/${encodeURIComponent(placeId)}${qs}`, {
    method: "GET",
    headers: {
      "X-Goog-Api-Key": API_KEY,
      "X-Goog-FieldMask": "id,formattedAddress,location,addressComponents,displayName",
    },
  });
  const lat = body?.location?.latitude;
  const lng = body?.location?.longitude;
  if (typeof lat !== "number" || typeof lng !== "number") {
    logger.error(TAG, `Place ${placeId} has no coordinates`);
    throw new GooglePlacesError("Could not find coordinates for this place.", "api");
  }
  const place = toResolvedPlace({
    placeId: body.id ?? placeId,
    formattedAddress: body.formattedAddress ?? body.displayName?.text ?? "",
    displayName: body.displayName?.text,
    lat,
    lng,
    components: body.addressComponents ?? [],
  });
  logger.info(TAG, `Place selected: ${place.formattedAddress}`, {
    lat: place.lat,
    lng: place.lng,
    placeId: place.placeId,
    city: place.city,
    pincode: place.pincode,
  });
  return place;
}

/** Google Geocoding reverse lookup for GPS coordinates. */
export async function reverseGeocodeGoogle(lat: number, lng: number): Promise<ResolvedPlace> {
  requireKey();
  const body = await googleFetch(`${GEOCODE_URL}?latlng=${lat},${lng}&key=${encodeURIComponent(API_KEY)}`, {
    method: "GET",
  });
  if (body?.status !== "OK" || !body?.results?.length) {
    logger.warn(TAG, `Reverse geocode status=${body?.status} ${body?.error_message ?? ""}`.trim());
    throw new GooglePlacesError("Could not resolve an address for your location.", "api");
  }
  const r = body.results[0];
  const place = toResolvedPlace({
    placeId: r.place_id,
    formattedAddress: r.formatted_address,
    lat,
    lng,
    components: r.address_components ?? [],
  });
  logger.info(TAG, `Reverse geocoded: ${place.formattedAddress}`, { lat, lng });
  return place;
}
