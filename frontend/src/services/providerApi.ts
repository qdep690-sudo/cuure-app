import { Platform } from "react-native";
import { logger } from "../utils/logger";
import localAppointments from "../data/appointments.json";
import { API_BASE_URL } from "./apiConfig";

export type ProviderRole = "doctor" | "care";

export type DoctorVerificationStatus = "unsubmitted" | "pending" | "approved" | "rejected";

export type ProviderIdentity = {
  role: ProviderRole;
  id: string;
  name: string;
  email: string;
  title: string;
  /** Bearer token issued by the backend on register/login. */
  access_token?: string;
  verification_status?: DoctorVerificationStatus;
  license_number?: string;
  verification_rejection_reason?: string;
};

export type DoctorVerificationProfile = {
  doctor_id: string;
  name: string;
  email: string;
  license_number: string;
  license_document_url: string;
  license_document_name: string;
  verification_status: DoctorVerificationStatus;
  verification_submitted_at: string;
  verification_reviewed_at: string;
  verification_rejection_reason: string;
  service_areas?: string[];
};

export type CareVerificationProfile = {
  nurse_id: string;
  name: string;
  email: string;
  role: string;
  qualification: string;
  experience: string;
  certificate_url: string;
  certificate_name: string;
  verification_status: DoctorVerificationStatus;
  verification_submitted_at: string;
  verification_reviewed_at: string;
  verification_rejection_reason: string;
  service_areas: string[];
};

export type GoogleAuthenticatedIdentity = {
  role: "patient" | ProviderRole;
  id: string;
  name: string;
  email: string;
  phone?: string;
  title: string;
  access_token: string;
  verification_status?: DoctorVerificationStatus;
  license_number?: string;
  verification_rejection_reason?: string;
};

export type PatientAuthData = {
  name?: string;
  email?: string;
  phone: string;
  password: string;
  privacy_notice_version?: string;
  accept_privacy_notice?: boolean;
  marketing_consent?: boolean;
};

const patientAuth = async (path: string, data: PatientAuthData) => {
  const res = await fetch(`${API_BASE_URL}/patients/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorMessage(body, "Patient authentication failed"));
  return body as GoogleAuthenticatedIdentity;
};

export const registerPatient = (data: Required<Pick<PatientAuthData, "name" | "email">> & Omit<PatientAuthData, "name" | "email">) =>
  patientAuth("register", data);

export const loginPatient = (data: Omit<PatientAuthData, "name">) =>
  patientAuth("login", data);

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
  serviceAreas?: string[];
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
  return rows
    .filter((row) => String(row.doctorId) === doctorId)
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
  const url = `${API_BASE_URL}/identity/resolve${qs}`;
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

const errorMessage = (body: any, fallback: string): string => {
  const detail = body?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length) {
    return detail.map((d: any) => d?.msg ?? String(d)).join(", ");
  }
  return fallback;
};

export const googleCallback = async (data: {
  code: string;
  codeVerifier: string;
  platform: "web" | "android" | "ios";
  redirectUri?: string;
  role: "patient" | ProviderRole;
  specialization?: string;
  careRole?: string;
}): Promise<GoogleAuthenticatedIdentity> => {
  const url = `${API_BASE_URL}/auth/google/callback`;
  logger.info("identity", `→ POST ${url} (Google OAuth callback)`);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorMessage(body, "Google authentication failed"));
  return body as GoogleAuthenticatedIdentity;
};

export const googleNativeSignIn = async (data: {
  id_token: string;
  role: "patient" | ProviderRole;
  specialization?: string;
  care_role?: string;
}): Promise<GoogleAuthenticatedIdentity> => {
  const url = `${API_BASE_URL}/auth/google/native`;
  logger.info("identity", `→ POST ${url} (native Google sign-in)`);

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(errorMessage(body, "Google authentication failed"));
  }

  return body as GoogleAuthenticatedIdentity;
};


export type DoctorRegistrationData = {
  name: string;
  email: string;
  password: string;
  specialization?: string;
  clinic?: string;
  initials?: string;
  fee?: number;
  experience_years?: number;
  experience_months?: number;
  about?: string;
  available_from?: string;
  available_to?: string;
};

export type NurseRegistrationData = {
  name: string;
  email: string;
  password: string;
  role?: string;
  clinic?: string;
  initials?: string;
  fee?: number;
  experience_years?: number;
  experience_months?: number;
  about?: string;
  available_from?: string;
  available_to?: string;
};

export const registerDoctor = async (data: DoctorRegistrationData): Promise<ProviderIdentity> => {
  const url = `${API_BASE_URL}/doctors/register`;
  logger.info("identity", `→ POST ${url} (doctor registration)`);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: data.name,
      email: data.email,
      password: data.password,
      specialization: data.specialization || "",
      clinic: data.clinic || "",
      initials: data.initials || "",
      fee: data.fee ?? 500,
      experience_years: data.experience_years ?? 0,
      experience_months: data.experience_months ?? 0,
      about: data.about || "",
      available_from: data.available_from || "09:00",
      available_to: data.available_to || "18:00",
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(errorMessage(body, "Doctor registration failed"));
  return body as ProviderIdentity;
};

export const getDoctorVerification = async (
  accessToken?: string
): Promise<DoctorVerificationProfile> => {
  const url = `${API_BASE_URL}/doctors/me/verification`;
  if (!accessToken) throw new Error("Please sign in again to continue");
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorMessage(body, "Failed to load verification status"));
  return body as DoctorVerificationProfile;
};

export const submitDoctorVerification = async (
  accessToken: string | undefined,
  data: {
    name: string;
    email: string;
    licenseNumber: string;
    file: { uri: string; name: string; type: string };
    service_areas?: string[];
  }
): Promise<DoctorVerificationProfile> => {
  const url = `${API_BASE_URL}/doctors/me/verification`;
  if (!accessToken) throw new Error("Please sign in again to continue");
  const form = new FormData();
  form.append("name", data.name);
  form.append("email", data.email);
  form.append("license_number", data.licenseNumber);
  if (data.service_areas) {
    form.append("service_areas", JSON.stringify(data.service_areas));
  }
  if (data.file.uri.startsWith("blob:") || data.file.uri.startsWith("data:") || Platform.OS === "web") {
    const blobRes = await fetch(data.file.uri);
    const blob = await blobRes.blob();
    form.append("file", blob, data.file.name);
  } else {
    form.append("file", {
      uri: data.file.uri,
      name: data.file.name,
      type: data.file.type,
    } as any);
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorMessage(body, "Failed to submit verification"));
  return body as DoctorVerificationProfile;
};

export const getCareVerification = async (
  accessToken?: string
): Promise<CareVerificationProfile> => {
  const url = `${API_BASE_URL}/nurses/me/verification`;
  if (!accessToken) throw new Error("Please sign in again to continue");
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorMessage(body, "Failed to load verification status"));
  return body as CareVerificationProfile;
};

export const submitCareVerification = async (
  accessToken: string | undefined,
  data: {
    name: string;
    email: string;
    role: "Nurse" | "Caretaker";
    qualification: string;
    experience: string;
    service_areas: string[];
    file: { uri: string; name: string; type: string };
  }
): Promise<CareVerificationProfile> => {
  const url = `${API_BASE_URL}/nurses/me/verification`;
  if (!accessToken) throw new Error("Please sign in again to continue");
  const form = new FormData();
  form.append("name", data.name);
  form.append("email", data.email);
  form.append("role", data.role);
  form.append("qualification", data.qualification);
  form.append("experience", data.experience);
  form.append("service_areas", JSON.stringify(data.service_areas));
  if (data.file.uri.startsWith("blob:") || data.file.uri.startsWith("data:") || Platform.OS === "web") {
    const blobRes = await fetch(data.file.uri);
    const blob = await blobRes.blob();
    form.append("file", blob, data.file.name);
  } else {
    form.append("file", {
      uri: data.file.uri,
      name: data.file.name,
      type: data.file.type,
    } as any);
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorMessage(body, "Failed to submit verification"));
  return body as CareVerificationProfile;
};

export class DoctorPasswordUnsupportedError extends Error {}

export const loginDoctor = async (
  email: string,
  password: string
): Promise<ProviderIdentity> => {
  const url = `${API_BASE_URL}/doctors/login`;
  logger.info("identity", `→ POST ${url} (doctor login)`);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (res.status === 409) {
    // Legacy doctor without a stored password - caller falls back to id/email lookup.
    throw new DoctorPasswordUnsupportedError(errorMessage(body, "Password login unavailable"));
  }
  if (!res.ok) throw new Error(errorMessage(body, "Doctor login failed"));
  return body as ProviderIdentity;
};

export type DoctorProfileUpdateData = {
  name?: string;
  email?: string;
  specialization?: string;
  clinic?: string;
  initials?: string;
  fee?: number;
  experience_years?: number;
  experience_months?: number;
  about?: string;
  available_from?: string;
  available_to?: string;
  service_areas?: string[];
};

export const updateDoctorProfile = async (
  doctorId: string,
  data: DoctorProfileUpdateData,
  accessToken?: string
): Promise<ProviderIdentity> => {
  const url = `${API_BASE_URL}/doctors/${encodeURIComponent(doctorId)}`;
  logger.info("provider", `→ PUT ${url} (doctor profile update)`);
  if (!accessToken) {
    throw new Error("Please sign in again to update your profile");
  }
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(data),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(errorMessage(body, "Failed to update profile"));
  return body as ProviderIdentity;
};

export const updateCareProfile = async (
  nurseId: string,
  data: DoctorProfileUpdateData,
  accessToken?: string
): Promise<ProviderIdentity> => {
  const url = `${API_BASE_URL}/nurses/${encodeURIComponent(nurseId)}`;
  logger.info("provider", `→ PUT ${url} (care profile update)`);
  if (!accessToken) {
    throw new Error("Please sign in again to update your profile");
  }
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      ...data,
      role: data.specialization,
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(errorMessage(body, "Failed to update care profile"));
  return body as ProviderIdentity;
};

export const deleteProviderAccount = async (accessToken?: string): Promise<void> => {
  const url = `${API_BASE_URL}/account/me`;
  logger.info("provider", `→ DELETE ${url} (self delete)`);
  if (!accessToken) {
    throw new Error("Please sign in again to delete your account");
  }
  const res = await fetch(url, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(errorMessage(body, "Failed to delete account"));
  }
};

export const deletePatientData = async (payload: {
  phone?: string;
  email?: string;
}): Promise<{ deleted_doctor_bookings: number; deleted_nurse_bookings: number }> => {
  const url = `${API_BASE_URL}/account/delete-patient-data`;
  logger.info("patient", `→ POST ${url} (delete patient data)`);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      phone: payload.phone?.trim() || "",
      email: payload.email?.trim().toLowerCase() || "",
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorMessage(body, "Failed to delete patient data"));
  return body;
};

export const registerNurse = async (data: NurseRegistrationData): Promise<ProviderIdentity> => {
  const url = `${API_BASE_URL}/nurses/register`;
  logger.info("identity", `→ POST ${url} (nurse registration)`);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: data.name,
      email: data.email,
      password: data.password,
      role: data.role || "Nurse",
      clinic: data.clinic || "",
      initials: data.initials || "",
      fee: data.fee ?? 400,
      experience_years: data.experience_years ?? 0,
      experience_months: data.experience_months ?? 0,
      about: data.about || "",
      available_from: data.available_from || "09:00",
      available_to: data.available_to || "18:00",
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.detail ?? "Nurse registration failed");
  return body as ProviderIdentity;
};

export class CarePasswordUnsupportedError extends Error {}

export const loginNurse = async (
  email: string,
  password: string
): Promise<ProviderIdentity> => {
  const url = `${API_BASE_URL}/nurses/login`;
  logger.info("identity", `→ POST ${url} (nurse login)`);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (res.status === 409) {
    throw new CarePasswordUnsupportedError(body?.detail ?? "Password login unavailable");
  }
  if (!res.ok) throw new Error(body?.detail ?? "Care login failed");
  return body as ProviderIdentity;
};

export const getDoctorProfile = async (doctorId: string): Promise<ProviderProfile | null> => {
  const url = `${API_BASE_URL}/doctors`;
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
    serviceAreas: Array.isArray(d.service_areas) ? d.service_areas.map(String) : [],
  };
};

export const getCareProfile = async (nurseId: string): Promise<ProviderProfile | null> => {
  const url = `${API_BASE_URL}/nurses`;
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

export const getDoctorBookings = async (
  doctorId: string,
  accessToken?: string
): Promise<DoctorBooking[]> => {
  const url = `${API_BASE_URL}/bookings/doctor/${encodeURIComponent(doctorId)}`;
  logger.info("provider", `→ GET doctor bookings ${doctorId}`);
  const localRows = loadLocalDoctorBookings(doctorId);
  try {
    const headers: Record<string, string> = {};
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    const res = await fetch(url, { headers });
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

export const getCareBookings = async (
  nurseId: string,
  accessToken?: string
): Promise<CareBooking[]> => {
  const url = `${API_BASE_URL}/nurse-bookings/nurse/${encodeURIComponent(nurseId)}`;
  logger.info("provider", `→ GET care bookings ${nurseId}`);
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(url, { headers });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.detail ?? "Failed to load care bookings");
  return Array.isArray(body) ? body : [];
};

export const getProviderApiBaseUrl = () => API_BASE_URL;
