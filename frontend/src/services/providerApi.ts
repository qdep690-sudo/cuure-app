import { Platform } from "react-native";
import { logger } from "../utils/logger";

const API_BASE_URL =
  Platform.OS === "android" ? "http://10.0.2.2:8000" : "http://127.0.0.1:8000";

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
  patient_name: string;
  patient_phone: string;
  patient_email: string;
  date: string;
  slot: string;
  mode: string;
  symptoms: string;
  status: string;
  created_at: string;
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

export const resolveIdentity = async (
  q?: string
): Promise<{
  match: ProviderIdentity | null;
  doctors: ProviderIdentity[];
  careStaff: ProviderIdentity[];
}> => {
  const qs = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
  const url = `${API_BASE_URL}/api/identity/resolve${qs}`;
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

export const getDoctorBookings = async (doctorId: string): Promise<DoctorBooking[]> => {
  const url = `${API_BASE_URL}/api/bookings/doctor/${encodeURIComponent(doctorId)}`;
  logger.info("provider", `→ GET doctor bookings ${doctorId}`);
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.detail ?? "Failed to load bookings");
  return Array.isArray(body) ? body : [];
};

export const getCareBookings = async (nurseId: string): Promise<CareBooking[]> => {
  const url = `${API_BASE_URL}/api/nurse-bookings/nurse/${encodeURIComponent(nurseId)}`;
  logger.info("provider", `→ GET care bookings ${nurseId}`);
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.detail ?? "Failed to load care bookings");
  return Array.isArray(body) ? body : [];
};

export const getProviderApiBaseUrl = () => API_BASE_URL;
