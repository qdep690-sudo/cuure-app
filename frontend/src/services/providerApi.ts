import { Platform } from "react-native";
import { logger } from "../utils/logger";
import localAppointments from "../data/appointments.json";
import { API_ROOT_URL } from "./apiConfig";

export type ProviderRole = "doctor" | "care";

export type ProviderIdentity = {
  role: ProviderRole;
  id: string;
  name: string;
  email: string;
  title: string;
};

export type DoctorBooking = {
  id: number;
  doctor_id: string;
  doctor_name?: string;
  patient_name: string;
  patient_phone: string;
  patient_email: string;
  date: string;
  slot: string;
  mode: string;
  symptoms: string;
  status: string;
  created_at: string;
  outcome?: string;
  outcome_note?: string;
  outcome_marked_by?: string;
  doctor_note?: string;
  doctor_media_url?: string;
  doctor_media_name?: string;
  reschedule_notice?: string;
};

export type CareBooking = {
  id: number;
  nurse_id: string;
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

export type ProviderProfile = {
  role: ProviderRole;
  id: string;
  name: string;
  email: string;
  title: string;
  rating: number;
  fee: number;
  clinic: string;
  about: string;
  experienceYears: number;
  experienceMonths: number;
  recommendation: number;
  availableFrom: string;
  availableTo: string;
  photo?: string;
  initials: string;
};

type LocalAppointment = {
  id: string;
  doctorId: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  date: string;
  time: string;
  type: string;
  status: string;
  reason: string;
  symptoms: string[];
  createdAt: string;
};

const mapLocalAppointment = (
  row: LocalAppointment,
  doctorIdOverride?: string
): DoctorBooking => ({
  id: (Number(String(row.id).replace(/\D/g, "")) || 0) * -1,
  doctor_id: String(doctorIdOverride || row.doctorId),
  patient_name: String(row.patientName),
  patient_phone: String(row.patientPhone),
  patient_email: String(row.patientEmail),
  date: String(row.date),
  slot: String(row.time),
  mode: String(row.type),
  symptoms: Array.isArray(row.symptoms) ? row.symptoms.join(", ") : "",
  status: String(row.status),
  created_at: String(row.createdAt),
});

const loadLocalDoctorBookings = (doctorId: string): DoctorBooking[] => {
  const rows = (localAppointments as LocalAppointment[]) || [];
  const matchedRows = rows.filter((row) => String(row.doctorId) === doctorId);
  const sourceRows = matchedRows.length > 0 ? matchedRows : rows;

  return rows
    .filter((row) => sourceRows.includes(row))
    .map((row) => mapLocalAppointment(row, doctorId))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
};

const bookingIdentityKey = (booking: DoctorBooking) =>
  [
    String(booking.doctor_id || "").trim().toLowerCase(),
    String(booking.patient_email || "").trim().toLowerCase(),
    String(booking.patient_phone || "").trim(),
    String(booking.date || "").trim(),
    String(booking.slot || "").trim().toLowerCase(),
  ].join("|");

const mergeDoctorBookings = (
  backendRows: DoctorBooking[],
  localRows: DoctorBooking[]
): DoctorBooking[] => {
  const merged = new Map<string, DoctorBooking>();

  for (const row of backendRows) {
    merged.set(bookingIdentityKey(row), row);
  }

  for (const row of localRows) {
    const key = bookingIdentityKey(row);
    if (!merged.has(key)) {
      merged.set(key, row);
    }
  }

  return [...merged.values()].sort((a, b) => {
    const dateCompare = String(b.date || "").localeCompare(String(a.date || ""));
    if (dateCompare !== 0) return dateCompare;
    return String(b.created_at || "").localeCompare(String(a.created_at || ""));
  });
};

const formatTime = (raw: unknown): string => {
  if (!raw) return "";
  if (typeof raw === "string") {
    const m = raw.match(/^(\d{1,2}):(\d{2})/);
    if (!m) return raw;
    const h = Number(m[1]);
    const min = m[2];
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = ((h + 11) % 12) + 1;
    return `${h12}:${min} ${ampm}`;
  }
  return String(raw);
};

export const resolveIdentity = async (
  q?: string
): Promise<{
  match: ProviderIdentity | null;
  doctors: ProviderIdentity[];
  careStaff: ProviderIdentity[];
}> => {
  const qs = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
  const url = `${API_ROOT_URL}/api/identity/resolve${qs}`;
  logger.info("identity", `→ GET ${url}`);
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.detail ?? "Could not resolve identity");
  return {
    match: body?.match ?? null,
    doctors: Array.isArray(body?.doctors) ? body.doctors : [],
    careStaff: Array.isArray(body?.care_staff) ? body.care_staff : [],
  };
};

export const getDoctorProfile = async (doctorId: string): Promise<ProviderProfile | null> => {
  const url = `${API_ROOT_URL}/api/doctors`;
  logger.info("provider", `→ GET doctors for profile ${doctorId}`);
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.detail ?? "Failed to load doctor profile");
  const list = Array.isArray(body?.doctors) ? body.doctors : Array.isArray(body) ? body : [];
  const d = list.find((x: any) => String(x?.id) === doctorId);
  if (!d) return null;
  return {
    role: "doctor",
    id: String(d.id),
    name: String(d.name ?? ""),
    email: String(d.email ?? ""),
    title: String(d.specialization ?? d.specialty ?? "Doctor"),
    rating: Number(d.rating ?? 0),
    fee: Number(d.fee ?? 0),
    clinic: String(d.clinic ?? ""),
    about: String(d.about ?? ""),
    experienceYears: Number(d.experience?.years ?? d.experience_years ?? 0),
    experienceMonths: Number(d.experience?.months ?? d.experience_months ?? 0),
    recommendation: Number(d.recommendation ?? 0),
    availableFrom: formatTime(d.available_from),
    availableTo: formatTime(d.available_to),
    photo: d.photo,
    initials: String(d.initials ?? ""),
  };
};

export const getCareProfile = async (nurseId: string): Promise<ProviderProfile | null> => {
  const url = `${API_ROOT_URL}/api/nurses`;
  logger.info("provider", `→ GET nurses for profile ${nurseId}`);
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.detail ?? "Failed to load care profile");
  const list = Array.isArray(body?.nurses) ? body.nurses : Array.isArray(body) ? body : [];
  const n = list.find((x: any) => String(x?.id) === nurseId);
  if (!n) return null;
  return {
    role: "care",
    id: String(n.id),
    name: String(n.name ?? ""),
    email: String(n.email ?? ""),
    title: String(n.role ?? "Care staff"),
    rating: Number(n.rating ?? 0),
    fee: Number(n.fee ?? 0),
    clinic: String(n.clinic ?? ""),
    about: String(n.about ?? ""),
    experienceYears: Number(n.experience?.years ?? n.experience_years ?? 0),
    experienceMonths: Number(n.experience?.months ?? n.experience_months ?? 0),
    recommendation: Number(n.recommendation ?? 0),
    availableFrom: formatTime(n.available_from),
    availableTo: formatTime(n.available_to),
    photo: n.photo,
    initials: String(n.initials ?? ""),
  };
};

export const getDoctorBookings = async (doctorId: string): Promise<DoctorBooking[]> => {
  const url = `${API_ROOT_URL}/api/bookings/doctor/${encodeURIComponent(doctorId)}`;
  logger.info("provider", `→ GET doctor bookings ${doctorId}`);
  const localRows = loadLocalDoctorBookings(doctorId);
  try {
    const res = await fetch(url);
    const body = await res.json();
    if (!res.ok) throw new Error(body?.detail ?? "Failed to load bookings");
    const backendRows = Array.isArray(body) ? body : [];
    return mergeDoctorBookings(backendRows, localRows);
  } catch (error: any) {
    logger.warn(
      "provider",
      `Falling back to local doctor bookings for ${doctorId}: ${error?.message ?? "request failed"}`
    );
    return localRows;
  }
};

export const getCareBookings = async (nurseId: string): Promise<CareBooking[]> => {
  const url = `${API_ROOT_URL}/api/nurse-bookings/nurse/${encodeURIComponent(nurseId)}`;
  logger.info("provider", `→ GET care bookings ${nurseId}`);
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.detail ?? "Failed to load care bookings");
  return Array.isArray(body) ? body : [];
};

export const getProviderApiBaseUrl = () => API_ROOT_URL;
