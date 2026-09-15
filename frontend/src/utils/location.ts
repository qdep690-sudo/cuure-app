import { Platform } from "react-native";

export type GeoPoint = {
  lat: number;
  lng: number;
  label: string;
};

/** Curated places for manual fallback when GPS is denied. */
export const LOCATION_PRESETS: GeoPoint[] = [
  { lat: 12.9784, lng: 77.6408, label: "Indiranagar, Bengaluru (560038)" },
  { lat: 12.9716, lng: 77.5946, label: "MG Road, Bengaluru (560001)" },
  { lat: 12.9352, lng: 77.6245, label: "Koramangala, Bengaluru (560034)" },
  { lat: 13.0358, lng: 77.5970, label: "Hebbal, Bengaluru (560024)" },
  { lat: 12.9698, lng: 77.7500, label: "Whitefield, Bengaluru (560066)" },
  { lat: 19.0760, lng: 72.8777, label: "Mumbai (400001)" },
  { lat: 28.6139, lng: 77.2090, label: "New Delhi (110001)" },
  { lat: 17.3850, lng: 78.4867, label: "Hyderabad (500001)" },
  { lat: 13.0827, lng: 80.2707, label: "Chennai (600001)" },
  { lat: 18.5204, lng: 73.8567, label: "Pune (411001)" },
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
  return LOCATION_PRESETS.filter((p) => p.label.toLowerCase().includes(q));
}
