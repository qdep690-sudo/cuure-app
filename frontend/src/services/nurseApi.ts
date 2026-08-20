import { Platform } from "react-native";
import { logger } from "../utils/logger";
import { API_ROOT_URL } from "./apiConfig";
import { loggedFetch } from "./apiDiagnostics";

export type Nurse = {
  id: string;
  name: string;
  role: string;
  rating: number;
  fee: number;
  clinic?: string;
  initials?: string;
  email?: string;
  photo?: string;
  certificate_image?: string;
  about?: string;
  experience: { years: number; months?: number };
};

export type CreateNurseBookingPayload = {
  nurseId: string;
  nurseName: string;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  patientAge?: string;
  patientAddress?: string;
  patientNotes?: string;
  date: string;
  slot: string;
  mode: string;
  careNeeds?: string;
  carePackage?: string;
};

const normalizeNurse = (raw: any): Nurse => ({
  id: String(raw?.id ?? ""),
  name: String(raw?.name ?? ""),
  role: String(raw?.role ?? ""),
  rating: Number(raw?.rating ?? 0),
  fee: Number(raw?.fee ?? 0),
  clinic: raw?.clinic ?? "",
  initials: raw?.initials ?? "",
  email: raw?.email ?? "",
  photo: raw?.photo,
  certificate_image: raw?.certificate_image,
  about: raw?.about,
  experience: {
    years: Number(raw?.experience?.years ?? raw?.experience_years ?? 0),
    months: Number(raw?.experience?.months ?? raw?.experience_months ?? 0),
  },
});

export const nurseApi = {
  async getAll(role?: string): Promise<Nurse[]> {
    const qs = role ? `?role=${encodeURIComponent(role)}` : "";
    const url = `${API_ROOT_URL}/api/nurses${qs}`;
    logger.info("nurseApi", `→ GET ${url}`);
    const res = await loggedFetch("nurseApi", "GET", url);
    const body = await res.json();
    if (!res.ok) throw new Error(body?.detail ?? "Failed to load nurses");
    const list = Array.isArray(body?.nurses) ? body.nurses : [];
    return list.map(normalizeNurse);
  },
};

export const getNurseAvailableSlots = async (
  nurseId: string,
  date: string
): Promise<string[]> => {
  const url = `${API_ROOT_URL}/api/nurses/${encodeURIComponent(nurseId)}/available-slots?date=${encodeURIComponent(date)}`;
  logger.info("nurseBooking", `→ GET slots nurse=${nurseId} date=${date}`);
  const res = await loggedFetch("nurseBooking", "GET", url);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.detail ?? "Failed to load available slots");
  return Array.isArray(body?.slots) ? body.slots : [];
};

export type NurseBooking = {
  id: number;
  nurse_id: string;
  nurse_name: string;
  patient_name: string;
  patient_phone: string;
  patient_email: string;
  date: string;
  slot: string;
  mode: string;
  care_needs: string;
  care_package: string;
  patient_age: string;
  patient_address: string;
  patient_notes: string;
  status: string;
  created_at: string;
};

const mapNurseBooking = (b: any): NurseBooking => ({
  id: Number(b.id),
  nurse_id: String(b.nurse_id ?? ""),
  nurse_name: String(b.nurse_name ?? ""),
  patient_name: String(b.patient_name ?? ""),
  patient_phone: String(b.patient_phone ?? ""),
  patient_email: String(b.patient_email ?? ""),
  date: String(b.date ?? "").slice(0, 10),
  slot: String(b.slot ?? ""),
  mode: String(b.mode ?? ""),
  care_needs: String(b.care_needs ?? ""),
  care_package: String(b.care_package ?? ""),
  patient_age: String(b.patient_age ?? ""),
  patient_address: String(b.patient_address ?? ""),
  patient_notes: String(b.patient_notes ?? ""),
  status: String(b.status ?? ""),
  created_at: String(b.created_at ?? ""),
});

export const getNurseBookings = async (opts?: {
  phone?: string;
  email?: string;
}): Promise<NurseBooking[]> => {
  const params = new URLSearchParams();
  if (opts?.phone?.trim()) params.set("phone", opts.phone.trim());
  if (opts?.email?.trim()) params.set("email", opts.email.trim());
  const qs = params.toString();
  const url = `${API_ROOT_URL}/api/nurse-bookings${qs ? `?${qs}` : ""}`;
  logger.info("nurseBooking", `→ GET bookings ${qs || "(all)"}`);
  const res = await loggedFetch("nurseBooking", "GET", url);
  const body = await res.json();
  if (!res.ok) {
    logger.error("nurseBooking", `List failed: ${body?.detail ?? res.status}`);
    throw new Error(body?.detail ?? "Failed to load nursing appointments");
  }
  const rows = Array.isArray(body) ? body : body?.bookings ?? [];
  logger.info("nurseBooking", `← ${rows.length} bookings`);
  return rows.map(mapNurseBooking);
};

export const createNurseBooking = async (payload: CreateNurseBookingPayload) => {
  logger.info("nurseBooking", "Creating nurse booking", {
    nurseId: payload.nurseId,
    date: payload.date,
    slot: payload.slot,
    mode: payload.mode,
    carePackage: payload.carePackage,
  });

  const url = `${API_ROOT_URL}/api/nurse-bookings`;
  const res = await loggedFetch("nurseBooking", "POST", url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nurse_id: payload.nurseId,
      patient_name: payload.patientName.trim(),
      patient_phone: payload.patientPhone.trim(),
      patient_email: payload.patientEmail.trim(),
      patient_age: (payload.patientAge || "").trim(),
      patient_address: (payload.patientAddress || "").trim(),
      patient_notes: (payload.patientNotes || "").trim(),
      date: payload.date,
      slot: payload.slot,
      mode: payload.mode,
      care_needs: (payload.careNeeds || "").trim(),
      care_package: (payload.carePackage || "Single visit").trim(),
    }),
  });

  const body = await res.json();
  if (!res.ok) throw new Error(body?.detail ?? "Booking failed");
  logger.info("nurseBooking", `Confirmed id=${body?.id ?? "?"}`);
  return body;
};

export const getNurseApiBaseUrl = () => API_ROOT_URL;
