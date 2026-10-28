import { Platform } from "react-native";
import { logger } from "../utils/logger";
import { API_BASE_URL } from "./apiConfig";

export type CreateBookingPayload = {
  doctorId: string;
  doctorName: string;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  date: string;
  slot: string;
  mode: string;
  symptoms?: string;
  location?: {
    lat?: number;
    lng?: number;
    label?: string;
  };
};

export type DoctorAvailabilityOption = {
  doctor_id: string;
  name: string;
  specialization: string;
  distance_km: number;
  available_at: string;
};

export type AlternativeSlotOption = {
  doctor_id: string;
  name: string;
  specialization: string;
  date: string;
  time: string;
  distance_km: number;
};

export type FindAvailabilityResponse = {
  serviceable: boolean;
  zone_label: string | null;
  requested_time: string;
  preferred_doctor_id: string | null;
  preferred_doctor_name: string | null;
  preferred_doctor_status: "available" | "unavailable" | "not_eligible" | null;
  available_doctors: DoctorAvailabilityOption[];
  next_available_for_preferred_doctor: AlternativeSlotOption[];
  alternatives: AlternativeSlotOption[];
  message: string | null;
};

export const findAvailability = async (payload: {
  date: string;
  requestedTime: string;
  latitude: number;
  longitude: number;
  doctorId?: string | null;
}): Promise<FindAvailabilityResponse> => {
  const url = `${API_BASE_URL}/bookings/find-availability`;
  logger.info("booking", `→ POST find-availability date=${payload.date} time=${payload.requestedTime}`);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      date: payload.date,
      requested_time: payload.requestedTime,
      latitude: payload.latitude,
      longitude: payload.longitude,
      doctor_id: payload.doctorId || null,
    }),
  });
  const body = await res.json();
  if (!res.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : "Failed to search availability";
    logger.error("booking", `find-availability failed: ${detail}`);
    throw new Error(detail);
  }
  return body as FindAvailabilityResponse;
};

export const getAvailableSlots = async (
  doctorId: string,
  date: string,
  opts?: { excludeBookingId?: number }
): Promise<string[]> => {
  const params = new URLSearchParams({ date });
  if (opts?.excludeBookingId != null) {
    params.set("exclude_booking_id", String(opts.excludeBookingId));
  }
  const url = `${API_BASE_URL}/doctors/${encodeURIComponent(doctorId)}/available-slots?${params}`;
  logger.info("booking", `→ GET slots doctor=${doctorId} date=${date}`);
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) {
    logger.error("booking", `Slots failed: ${body?.detail ?? res.status}`);
    throw new Error(body?.detail ?? "Failed to load available slots");
  }
  const slots = Array.isArray(body?.slots) ? body.slots : [];
  logger.info("booking", `← ${slots.length} slots available`);
  return slots;
};

export const createBooking = async (payload: CreateBookingPayload, accessToken?: string) => {
  logger.info("booking", "Creating booking", {
    doctorId: payload.doctorId,
    doctorName: payload.doctorName,
    date: payload.date,
    slot: payload.slot,
    mode: payload.mode,
    email: payload.patientEmail,
  });

  let resolvedDoctorId = payload.doctorId.trim();
  if (!resolvedDoctorId) {
    throw new Error("Missing doctor id for this booking");
  }

  const url = `${API_BASE_URL}/bookings`;
  const bookingBody: any = {
    doctor_id: resolvedDoctorId,
    patient_name: payload.patientName.trim(),
    patient_phone: payload.patientPhone.trim(),
    patient_email: payload.patientEmail.trim(),
    date: payload.date,
    slot: payload.slot,
    mode: payload.mode,
    symptoms: (payload.symptoms || "").trim(),
  };
  if (payload.location) {
    if (payload.location.lat !== undefined) {
      bookingBody.location_lat = String(payload.location.lat);
    }
    if (payload.location.lng !== undefined) {
      bookingBody.location_lng = String(payload.location.lng);
    }
    if (payload.location.label) {
      bookingBody.location_label = payload.location.label;
    }
  }
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(bookingBody),
  });

  const body = await res.json();
  if (!res.ok) {
    let errorMessage = "Booking failed";
    if (body?.detail) {
      errorMessage = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } else if (body?.message) {
      errorMessage = body.message;
    } else if (body?.error) {
      errorMessage = typeof body.error === "string" ? body.error : JSON.stringify(body.error);
    }
    logger.error("booking", `Booking failed: ${errorMessage}`);
    throw new Error(errorMessage);
  }

  logger.info("booking", `Booking confirmed id=${body?.id ?? "?"}`);
  return body;
};

export const getBookingApiBaseUrl = () => API_BASE_URL;

export type PatientBooking = {
  id: number;
  doctor_id: string;
  doctor_name: string;
  doctor_specialization: string;
  patient_name: string;
  patient_phone: string;
  patient_email: string;
  date: string;
  slot: string;
  mode: string;
  symptoms: string;
  status: string;
  created_at: string;
  outcome: string;
  outcome_note: string;
  outcome_marked_by: string;
  doctor_note: string;
  doctor_media_url: string;
  doctor_media_name: string;
  reschedule_notice: string;
};

export type VisitOutcome =
  | ""
  | "completed"
  | "doctor_unavailable"
  | "patient_no_show"
  | "not_consulted";

const mapBooking = (b: any): PatientBooking => ({
  id: Number(b.id),
  doctor_id: String(b.doctor_id ?? ""),
  doctor_name: String(b.doctor_name ?? ""),
  doctor_specialization: String(b.doctor_specialization ?? ""),
  patient_name: String(b.patient_name ?? ""),
  patient_phone: String(b.patient_phone ?? ""),
  patient_email: String(b.patient_email ?? ""),
  date: String(b.date ?? "").slice(0, 10),
  slot: String(b.slot ?? ""),
  mode: String(b.mode ?? ""),
  symptoms: String(b.symptoms ?? ""),
  status: String(b.status ?? ""),
  created_at: String(b.created_at ?? ""),
  outcome: String(b.outcome ?? ""),
  outcome_note: String(b.outcome_note ?? ""),
  outcome_marked_by: String(b.outcome_marked_by ?? ""),
  doctor_note: String(b.doctor_note ?? ""),
  doctor_media_url: String(b.doctor_media_url ?? ""),
  doctor_media_name: String(b.doctor_media_name ?? ""),
  reschedule_notice: String(b.reschedule_notice ?? ""),
});

export const getPatientBookings = async (accessToken?: string): Promise<PatientBooking[]> => {
  // Patient identity is now determined server-side from the JWT token.
  // Query parameters (phone/email) are no longer used for authorization.
  const url = `${API_BASE_URL}/bookings`;
  logger.info("booking", `-> GET bookings (authenticated)`);
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(url, { headers });
  const body = await res.json();
  if (!res.ok) {
    logger.error("booking", `List failed: ${body?.detail ?? res.status}`);
    throw new Error(body?.detail ?? "Failed to load appointments");
  }
  const rows = Array.isArray(body) ? body : body?.bookings ?? [];
  logger.info("booking", `<- ${rows.length} bookings`);
  return rows.map(mapBooking);
};

export const updateBooking = async (
  bookingId: number,
  payload: {
    outcome?: VisitOutcome;
    outcome_note?: string;
    marked_by?: "patient" | "doctor";
    doctor_note?: string;
    doctor_media_url?: string;
    doctor_media_name?: string;
    status?: string;
    doctor_id?: string;
    patient_name?: string;
    patient_phone?: string;
    patient_email?: string;
    date?: string;
    slot?: string;
    mode?: string;
    symptoms?: string;
    reschedule_notice?: string;
  },
  options?: { accessToken?: string }
): Promise<PatientBooking> => {
  const url = `${API_BASE_URL}/bookings/${bookingId}`;
  logger.info("booking", `-> PATCH booking ${bookingId}`, payload);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options?.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }
  const res = await fetch(url, {
    method: "PATCH",
    headers,
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  if (!res.ok) {
    const detail = body?.detail;
    const message = Array.isArray(detail)
      ? detail
          .map((d: any) => {
            const loc = Array.isArray(d?.loc) ? d.loc.filter((x: any) => x !== "body").join(".") : "";
            return `${loc ? loc + ": " : ""}${d?.msg ?? String(d)}`;
          })
          .join("; ")
      : detail ?? "Failed to update appointment";
    throw new Error(message);
  }
  return mapBooking(body);
};

export const uploadBookingMedia = async (
  bookingId: number,
  file: { uri: string; name: string; type: string },
  options?: { accessToken?: string }
): Promise<PatientBooking> => {
  const url = `${API_BASE_URL}/bookings/${bookingId}/media`;
  logger.info("booking", `-> POST media booking ${bookingId} file=${file.name}`);
  const form = new FormData();

  if (typeof window !== "undefined" && file.uri.startsWith("blob:")) {
    const blob = await fetch(file.uri).then((r) => r.blob());
    form.append("file", blob, file.name);
  } else if (typeof window !== "undefined" && file.uri.startsWith("data:")) {
    const blob = await fetch(file.uri).then((r) => r.blob());
    form.append("file", blob, file.name);
  } else {
    // React Native FormData file shape
    form.append("file", {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as any);
  }

  const headers: Record<string, string> = {};
  if (options?.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: form,
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.detail ?? "Failed to upload file");
  }
  return mapBooking(body);
};

export const mediaAbsoluteUrl = (path: string) => {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  // API_BASE_URL ends with /api, so we need to use it for media URLs
  return `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
};
