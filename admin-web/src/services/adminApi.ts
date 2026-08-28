// Typed calls to the admin-only endpoints exposed by the FastAPI backend
// (app/controllers/admin_controller.py). These read from the same
// doctors / nurses / appointment_requests / nurse_bookings tables used by
// the patient-facing and provider-facing apps — there is no mock data here.

import { apiRequest } from "./apiClient";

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

  getNurses: () => apiRequest<AdminNurse[]>("/admin/nurses"),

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
};
