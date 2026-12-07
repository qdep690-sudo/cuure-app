// Typed calls to the admin-only endpoints exposed by the FastAPI backend
// (app/controllers/admin_controller.py). These read from the same
// doctors / nurses / appointment_requests / nurse_bookings tables used by
// the patient-facing and provider-facing apps — there is no mock data here.

import { apiRequest, API_BASE_URL, getAdminToken } from "./apiClient";

export type DashboardStats = {
  total_patients: number;
  total_doctors: number;
  total_nurses: number;
  total_appointments: number;
  pending_appointments: number;
  confirmed_appointments: number;
  completed_appointments: number;
  cancelled_appointments: number;
  doctor_appointments: number;
  nurse_appointments: number;
};

export type AdminDoctor = {
  id: string;
  name: string;
  email: string;
  specialization: string;
  clinic: string;
  fee: number;
  rating: number;
  experience_years: number;
  experience_months: number;
  available_from: string | null;
  available_to: string | null;
  appointments_completed: number;
  appointments_total: number;
  license_number: string;
  license_document_url: string;
  license_document_name: string;
  verification_status: "unsubmitted" | "pending" | "approved" | "rejected";
  verification_submitted_at: string;
  verification_reviewed_at: string;
  verification_rejection_reason: string;
};

export type AdminNurse = {
  id: string;
  name: string;
  role: string;
  email: string;
  clinic: string;
  fee: number;
  rating: number;
  experience_years: number;
  experience_months: number;
  available_from: string | null;
  available_to: string | null;
  bookings_completed: number;
  bookings_total: number;
  qualification: string;
certificate_image: string;
about: string;
verification_status: "pending" | "approved" | "rejected";
verification_submitted_at: string;
verification_reviewed_at: string;
verification_rejection_reason: string;
};

export type AdminPatient = {
  key: string;
  name: string;
  phone: string;
  email: string;
  total_doctor_appointments: number;
  total_nurse_bookings: number;
  total_appointments: number;
  first_seen: string | null;
  last_seen: string | null;
};

export type AdminAppointment = {
  id: number;
  type: "doctor" | "nurse";
  provider_id: string;
  provider_name: string;
  provider_role: string;
  patient_name: string;
  patient_phone: string;
  patient_email: string;
  date: string;
  slot: string;
  mode: string;
  status: string;
  outcome: string;
  created_at: string;
};

export type AdminPrivacyRequest = {
  id: number;
  patient_id?: number;
  request_type: "access" | "correction" | "deletion";
  status: string;
  description: string;
  requested_changes: string;
  retention_summary: string;
  admin_note: string;
  created_at: string;
  updated_at: string;
  completed_at?: string;
};

export type AdminIncident = {
  id: number;
  reference: string;
  severity: string;
  status: string;
  data_categories: string;
  affected_patient_ids: string;
  description: string;
  remedial_actions: string;
  notification_status: string;
  resolution_summary: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  resolved_at?: string;
};

export type AdminLoginResponse = {
  access_token: string;
  token_type: string;
  username: string;
};

export const adminApi = {
  login: (username: string, password: string) =>
    apiRequest<AdminLoginResponse>("/admin/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  getDashboardStats: () => apiRequest<DashboardStats>("/admin/dashboard"),

  getPatients: () => apiRequest<AdminPatient[]>("/admin/patients"),

  getDoctors: () => apiRequest<AdminDoctor[]>("/admin/doctors"),

  reviewDoctorVerification: (doctorId: string, action: "approve" | "reject", reason = "") =>
    apiRequest<AdminDoctor>(`/admin/doctors/${encodeURIComponent(doctorId)}/verification`, {
      method: "POST",
      body: JSON.stringify({ action, reason }),
    }),

  doctorLicenseDocumentUrl: (doctorId: string) =>
    `${API_BASE_URL}/admin/doctors/${encodeURIComponent(doctorId)}/license-document`,
  nurseCertificateUrl: (nurseId: string) =>
  `${API_BASE_URL}/admin/nurses/${encodeURIComponent(nurseId)}/certificate`,

openNurseCertificate: async (nurseId: string) => {
  const token = getAdminToken();

  const res = await fetch(
    `${API_BASE_URL}/admin/nurses/${encodeURIComponent(nurseId)}/certificate`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    },
  );

  if (!res.ok) {
    throw new Error("Could not open the Nurse certificate");
  }

  const blob = await res.blob();
  const href = URL.createObjectURL(blob);

  window.open(href, "_blank", "noopener,noreferrer");
},

  openDoctorLicense: async (doctorId: string, fallbackName = "license") => {
    const token = getAdminToken();
    const res = await fetch(`${API_BASE_URL}/admin/doctors/${encodeURIComponent(doctorId)}/license-document`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!res.ok) throw new Error("Could not open the license document");
    const blob = await res.blob();
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.download = fallbackName;
    link.click();
    window.open(href, "_blank", "noopener,noreferrer");
  },

  getDoctorLicensePreview: async (doctorId: string) => {
    const token = getAdminToken();
    const res = await fetch(`${API_BASE_URL}/admin/doctors/${encodeURIComponent(doctorId)}/license-document`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!res.ok) throw new Error("Could not load the license document");
    const blob = await res.blob();
    return { url: URL.createObjectURL(blob), contentType: blob.type };
  },

  getNurses: () => apiRequest<AdminNurse[]>("/admin/nurses"),
  reviewNurseVerification: (
  nurseId: string,
  action: "approve" | "reject",
  reason = "",
) =>
  apiRequest<AdminNurse>(
    `/admin/nurses/${encodeURIComponent(nurseId)}/verification`,
    {
      method: "POST",
      body: JSON.stringify({ action, reason }),
    },
  ),

  getAppointments: (filters?: { type?: "doctor" | "nurse"; status?: string }) => {
    const params = new URLSearchParams();
    if (filters?.type) params.set("type", filters.type);
    if (filters?.status) params.set("status", filters.status);
    const qs = params.toString();
    return apiRequest<AdminAppointment[]>(`/admin/appointments${qs ? `?${qs}` : ""}`);
  },

  // Reuses the existing patient-facing/provider-facing booking endpoint — doctor
  // appointments can be cancelled this way; there is no equivalent PATCH endpoint
  // for nurse bookings yet (see report: "gaps" section).
  cancelDoctorAppointment: (id: number) =>
    apiRequest(`/bookings/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "cancelled" }),
    }),

  getPrivacyRequests: () => apiRequest<AdminPrivacyRequest[]>("/admin/privacy/requests"),
  reviewPrivacyRequest: (id: number, status: string, admin_note = "", retention_summary = "") =>
    apiRequest<AdminPrivacyRequest>(`/admin/privacy/requests/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status, admin_note, retention_summary }),
    }),
  getPrivacyConsents: () => apiRequest("/admin/privacy/consents"),
  getPrivacyAuditHistory: () => apiRequest("/admin/privacy/audit-history"),
  getIncidents: () => apiRequest<AdminIncident[]>("/admin/privacy/incidents"),
  createIncident: (payload: Partial<AdminIncident> & { description: string }) =>
    apiRequest<AdminIncident>("/admin/privacy/incidents", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  reviewIncident: (id: number, payload: Partial<AdminIncident>) =>
    apiRequest<AdminIncident>(`/admin/privacy/incidents/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
