import * as Location from "expo-location";
import { checkServiceability } from "../services/nearbyProvidersApi";
import { reverseGeocodeGoogle, type ResolvedPlace } from "../services/googlePlacesApi";
import { logger } from "./logger";

export type GeoPoint = {
  lat?: number;
  lng?: number;
  /** Display label (short, e.g. "Vijayanagar, Mysuru"). */
  label: string;
  /** Full Google formatted address, when known. */
  formattedAddress?: string;
  placeId?: string;
  locality?: string;
  city?: string;
  pincode?: string;
  source?: "google" | "gps";
};

export type LocationPermissionResult =
  | { ok: true; point: GeoPoint }
  | { ok: false; reason: "denied" | "unavailable" | "timeout" | "error"; message: string };

const TAG = "LOCATION";

export function geoPointFromPlace(place: ResolvedPlace, source: GeoPoint["source"]): GeoPoint {
  return {
    lat: place.lat,
    lng: place.lng,
    label: place.shortLabel || place.formattedAddress,
    formattedAddress: place.formattedAddress,
    placeId: place.placeId,
    locality: place.locality,
    city: place.city,
    pincode: place.pincode,
    source,
  };
}

/** Fallback reverse geocoder (OpenStreetMap Nominatim) used if Google Geocoding fails. */
async function reverseGeocodeOsm(lat: number, lng: number): Promise<GeoPoint | null> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
      { headers: { "Accept-Language": "en" } }
    );
    const data = await response.json();
    const address = data.address || {};
    const locality = address.suburb || address.neighbourhood || address.village;
    const city = address.city || address.town || address.county;
    const label = [locality, city].filter(Boolean).join(", ") || data.display_name;
    if (!label) return null;
    return {
      lat,
      lng,
      label,
      formattedAddress: data.display_name || label,
      locality,
      city,
      pincode: address.postcode,
      source: "gps",
    };
  } catch (error: any) {
    logger.warn(TAG, `OSM reverse geocode failed: ${error?.message ?? error}`);
    return null;
  }
}

/** Resolve GPS coordinates to an address. Never throws; falls back to raw coordinates. */
export async function reverseGeocode(lat: number, lng: number): Promise<GeoPoint> {
  try {
    return geoPointFromPlace(await reverseGeocodeGoogle(lat, lng), "gps");
  } catch {
    logger.warn(TAG, "Google reverse geocode unavailable, trying fallback");
  }
  const osm = await reverseGeocodeOsm(lat, lng);
  if (osm) return osm;
  const label = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  return { lat, lng, label, formattedAddress: label, source: "gps" };
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Object.assign(new Error("timeout"), { code: 3 })), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

/**
 * Root cause of GPS sometimes landing outside the service zone even when the patient was
 * physically inside it: on Expo web, `expo-location`'s web shim calls
 * `navigator.geolocation.getCurrentPosition` with `maximumAge: Infinity` unless told
 * otherwise (see expo-location/src/ExpoLocation.web.ts) — so a browser can silently hand
 * back an arbitrarily stale cached fix (e.g. from a different city on a laptop, or an old
 * Wi-Fi based fix) forever. It also only enables high-accuracy mode when the requested
 * accuracy is above `Balanced`, so a `Balanced` request degrades to coarse network/IP-based
 * positioning, which is frequently off by several kilometers on Indian ISPs. Forcing a fresh,
 * high-accuracy read below fixes both.
 */
const GPS_ACCURACY = Location.Accuracy.High;
/** A fix worse than this (meters) is logged as suspect — still used, since we can't block a
 *  real user, but it explains "sometimes wrong" results when debugging. */
const LOW_ACCURACY_WARN_METERS = 5000;

/** Ask for GPS permission, read coordinates and reverse geocode them (web + Android). */
export async function requestCurrentLocation(timeoutMs = 15000): Promise<LocationPermissionResult> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") {
      logger.warn(TAG, `GPS permission ${perm.status}`);
      return {
        ok: false,
        reason: "denied",
        message: "Location permission was denied. Search for your area instead.",
      };
    }

    const pos = await withTimeout(
      Location.getCurrentPositionAsync({
        accuracy: GPS_ACCURACY,
        // Web-only field, not in expo-location's native TS type — forces a live fix instead
        // of an indefinitely-cached one. Harmless on native, which ignores unknown keys.
        maximumAge: 0,
      } as Location.LocationOptions),
      timeoutMs
    );
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    logger.info(TAG, `source=current_location lat=${lat} lng=${lng} accuracy_m=${accuracy ?? "?"}`);
    if (typeof accuracy === "number" && accuracy > LOW_ACCURACY_WARN_METERS) {
      logger.warn(
        TAG,
        `Low-accuracy GPS fix (±${Math.round(accuracy)}m) — serviceability near a zone edge may be unreliable`
      );
    }

    const point = await reverseGeocode(lat, lng);
    logger.info(TAG, `GPS address: ${point.formattedAddress}`, { lat, lng });
    return { ok: true, point };
  } catch (err: any) {
    const code = err?.code;
    if (code === 1 || code === "E_LOCATION_UNAUTHORIZED") {
      return { ok: false, reason: "denied", message: "Location permission was denied. Search for your area instead." };
    }
    if (code === 3 || err?.message === "timeout") {
      return { ok: false, reason: "timeout", message: "Location request timed out. Search for your area instead." };
    }
    if (code === "E_LOCATION_SERVICES_DISABLED" || code === 2) {
      return { ok: false, reason: "unavailable", message: "Location services are off. Turn on GPS or search for your area." };
    }
    logger.error(TAG, `GPS error: ${err?.message ?? err}`);
    return { ok: false, reason: "error", message: "Could not get your location. Search for your area instead." };
  }
}

export const NOT_SERVING_MESSAGE =
  "We are not serving in this area yet. Please select a nearby serviceable location.";

export type ServiceabilityOutcome =
  | { status: "serviceable" }
  | { status: "not_serviceable"; message: string }
  | { status: "error"; message: string };

/**
 * Ask the Cuure backend whether this location is serviceable.
 * This is location-only — it never depends on whether a provider is currently available.
 */
const SOURCE_LOG_LABEL: Record<NonNullable<GeoPoint["source"]>, string> = {
  google: "google_places",
  gps: "current_location",
};

export async function checkLocationServiceability(point: GeoPoint): Promise<ServiceabilityOutcome> {
  if (typeof point.lat !== "number" || typeof point.lng !== "number") {
    return { status: "error", message: "Please pick a location from the suggestions." };
  }
  const sourceLabel = point.source ? SOURCE_LOG_LABEL[point.source] : "unknown";
  logger.info("LOCATION", `source=${sourceLabel} lat=${point.lat} lng=${point.lng}`);
  try {
    const res = await checkServiceability({
      lat: point.lat,
      lng: point.lng,
      address: point.formattedAddress ?? point.label,
      placeId: point.placeId,
      locality: point.locality,
      city: point.city,
      pincode: point.pincode,
      source: sourceLabel,
    });
    logger.info(
      "SERVICEABILITY",
      `source=${sourceLabel} zone=${res.zone ?? "-"} result=${res.serviceable ? "serviceable" : "not_serviceable"}`,
      { lat: point.lat, lng: point.lng }
    );
    return res.serviceable ? { status: "serviceable" } : { status: "not_serviceable", message: NOT_SERVING_MESSAGE };
  } catch (e: any) {
    logger.error("SERVICEABILITY", `Check failed: ${e?.message ?? e}`);
    return { status: "error", message: "Unable to verify this location right now. Please try again." };
  }
}
