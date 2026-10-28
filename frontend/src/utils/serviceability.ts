import { checkServiceability } from "../services/nearbyProvidersApi";
import type { GeoPoint } from "./location";
import { logger } from "./logger";

export const NOT_SERVING_MESSAGE = "We are not serving in this area yet.";
export const PICK_A_RESULT_MESSAGE =
  "We couldn't pin down that location. Please pick a result from the suggestions or use your current location.";
export const VERIFY_FAILED_MESSAGE = "Unable to verify this location right now. Please try again.";

export type ServiceabilityOutcome =
  | { status: "serviceable" }
  | { status: "not_serviceable"; message: string }
  | { status: "invalid"; message: string }
  | { status: "error"; message: string };

/** True only for finite numbers inside valid WGS84 ranges — strings are never coerced. */
export function hasValidCoordinates(point: Pick<GeoPoint, "lat" | "lng">): point is { lat: number; lng: number } {
  const { lat, lng } = point;
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

const SOURCE_LOG_LABEL: Record<NonNullable<GeoPoint["source"]>, string> = {
  google: "google_places",
  gps: "current_location",
};

/**
 * Ask the Cuure backend whether this location is serviceable. Every flow — GPS, Places search,
 * reverse-geocoded fallback — goes through here, and only the coordinates decide the answer.
 * Location-only: it never depends on whether a provider is currently available.
 *
 * Anything other than an explicit "serviceable" from the backend (including a network error)
 * keeps the user out; a failed check is never treated as serviceable.
 */
export async function checkLocationServiceability(point: GeoPoint): Promise<ServiceabilityOutcome> {
  if (!hasValidCoordinates(point)) {
    return { status: "invalid", message: PICK_A_RESULT_MESSAGE };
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
      `source=${sourceLabel} zone=${res.zone ?? "-"} result=${res.status}`,
      { lat: point.lat, lng: point.lng }
    );
    if (res.status === "serviceable") return { status: "serviceable" };
    if (res.status === "invalid_coordinates") {
      return { status: "invalid", message: res.message || PICK_A_RESULT_MESSAGE };
    }
    return { status: "not_serviceable", message: NOT_SERVING_MESSAGE };
  } catch (e: any) {
    logger.error("SERVICEABILITY", `Check failed: ${e?.message ?? e}`);
    return { status: "error", message: VERIFY_FAILED_MESSAGE };
  }
}
