import { Platform } from "react-native";
import { logger } from "../utils/logger";

const API_BASE_URL = Platform.OS === "android" ? "http://10.0.2.2:8000" : "http://127.0.0.1:8000";

type BackendDoctor = {
  id: string;
  name: string;
  fee: number;
};

const normalizeName = (value: string) => value.toLowerCase().replace(/[^a-z]/g, "");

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
  const url = `${API_BASE_URL}/api/doctors/${encodeURIComponent(doctorId)}/available-slots?${params}`;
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

export const createBooking = async (payload: CreateBookingPayload) => {
  logger.info("booking", "Creating booking", {
    doctorId: payload.doctorId,
    doctorName: payload.doctorName,
    date: payload.date,
    slot: payload.slot,
    mode: payload.mode,
    email: payload.patientEmail,
  });

  let resolvedDoctorId = payload.doctorId;

  const doctorsRes = await fetch(`${API_BASE_URL}/api/doctors`);
  if (doctorsRes.ok) {
    const doctorsPayload = await doctorsRes.json();
    const doctorsList: BackendDoctor[] = Array.isArray(doctorsPayload?.doctors)
      ? doctorsPayload.doctors
      : [];
    const byName = doctorsList.find(
      (d) => normalizeName(d.name) === normalizeName(payload.doctorName)
    );
    if (byName?.id) {
      resolvedDoctorId = byName.id;
      logger.debug("booking", `Resolved doctor id by name → ${resolvedDoctorId}`);
    }
  } else {
    logger.warn("booking", `Could not resolve doctor list (${doctorsRes.status})`);
  }

  const res = await fetch(`${API_BASE_URL}/api/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      doctor_id: resolvedDoctorId,
      patient_name: payload.patientName.trim(),
      patient_phone: payload.patientPhone.trim(),
      patient_email: payload.patientEmail.trim(),
      date: payload.date,
      slot: payload.slot,
      mode: payload.mode,
      symptoms: (payload.symptoms || "").trim(),
    }),
  });

  const body = await res.json();
  if (!res.ok) {
    logger.error("booking", `Booking failed: ${body?.detail ?? res.status}`);
    throw new Error(body?.detail ?? "Booking failed");
  }

  logger.info("booking", `Booking confirmed id=${body?.id ?? "?"}`);
  return body;
};

export const getBookingApiBaseUrl = () => API_BASE_URL;

export type PatientBooking = {
  id: number;
  doctor_id: string;
  doctor_name: string;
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

export const getPatientBookings = async (opts?: {
  phone?: string;
  email?: string;
}): Promise<PatientBooking[]> => {
  const params = new URLSearchParams();
  if (opts?.phone?.trim()) params.set("phone", opts.phone.trim());
  if (opts?.email?.trim()) params.set("email", opts.email.trim());
  const qs = params.toString();
  const url = `${API_BASE_URL}/api/bookings${qs ? `?${qs}` : ""}`;
  logger.info("booking", `-> GET bookings ${qs || "(all)"}`);
  const res = await fetch(url);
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
  }
): Promise<PatientBooking> => {
  const url = `${API_BASE_URL}/api/bookings/${bookingId}`;
  logger.info("booking", `-> PATCH booking ${bookingId}`, payload);
  const res = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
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
  file: { uri: string; name: string; type: string }
): Promise<PatientBooking> => {
  const url = `${API_BASE_URL}/api/bookings/${bookingId}/media`;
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

  const res = await fetch(url, { method: "POST", body: form });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.detail ?? "Failed to upload file");
  }
  return mapBooking(body);
};

export const mediaAbsoluteUrl = (path: string) => {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
};
