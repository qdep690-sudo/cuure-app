import { Platform } from "react-native";

export type GeoPoint = {
  lat?: number;
  lng?: number;
  label: string;
};

/** Curated places for manual fallback when GPS is denied. Mysuru and surrounding areas. */
export const LOCATION_PRESETS: GeoPoint[] = [
  { lat: 12.2958, lng: 76.6394, label: "Mysuru City Center (570001)" },
  { lat: 12.2954, lng: 76.6340, label: "Mandi Mohalla, Mysuru" },
  { lat: 12.3016, lng: 76.6421, label: "Vijayanagar, Mysuru" },
  { lat: 12.3050, lng: 76.6450, label: "Vidyaranyapuram, Mysuru" },
  { lat: 12.3100, lng: 76.6500, label: "JP Nagar, Mysuru" },
  { lat: 12.2900, lng: 76.6300, label: "Dattagalli, Mysuru" },
  { lat: 12.2850, lng: 76.6250, label: "Kuvempu Nagar, Mysuru" },
  { lat: 12.3150, lng: 76.6550, label: "Siddhartha Layout, Mysuru" },
  { lat: 12.2800, lng: 76.6200, label: "Jayalakshmipuram, Mysuru" },
  { lat: 12.2750, lng: 76.6150, label: "Saraswathipuram, Mysuru" },
  { lat: 12.3200, lng: 76.6600, label: "Hebbal, Mysuru" },
  { lat: 12.2650, lng: 76.6000, label: "Bannur Road, Mysuru" },
  { lat: 12.2600, lng: 76.6100, label: "Bogadi, Mysuru" },
  { lat: 12.2700, lng: 76.6350, label: "Hootagalli, Mysuru" },
  { lat: 12.3250, lng: 76.6700, label: "Hebbal Industrial Area, Mysuru" },
];

export type LocationPermissionResult =
  | { ok: true; point: GeoPoint }
  | { ok: false; reason: "denied" | "unavailable" | "timeout" | "error"; message: string };

const hasGeolocation =
  typeof navigator !== "undefined" && typeof navigator.geolocation !== "undefined";

export function requestCurrentLocation(
  timeoutMs = 12000
): Promise<LocationPermissionResult> {
  if (!hasGeolocation) {
    return Promise.resolve({
      ok: false,
      reason: "unavailable",
      message: "Location is not available on this device.",
    });
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          ok: true,
          point: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: Platform.OS === "web" ? "Current location" : "Current location",
          },
        });
      },
      (err) => {
        const code = err?.code;
        if (code === 1) {
          resolve({
            ok: false,
            reason: "denied",
            message: "Location permission was denied. Choose a place below.",
          });
        } else if (code === 3) {
          resolve({
            ok: false,
            reason: "timeout",
            message: "Location request timed out. Choose a place below.",
          });
        } else {
          resolve({
            ok: false,
            reason: "error",
            message: err?.message || "Could not get your location.",
          });
        }
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 }
    );
  });
}

export function filterLocationPresets(query: string): GeoPoint[] {
  const q = query.trim().toLowerCase();
  if (!q) return LOCATION_PRESETS;

  // Filter predefined locations
  const filtered = LOCATION_PRESETS.filter((p) => p.label.toLowerCase().includes(q));

  // If the query is a pincode or custom location and not exactly matching any preset,
  // return presets that match plus a note that custom entries are supported
  return filtered;
}
