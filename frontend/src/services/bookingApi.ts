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

export const getAvailableSlots = async (doctorId: string, date: string): Promise<string[]> => {
  const url = `${API_BASE_URL}/api/doctors/${encodeURIComponent(doctorId)}/available-slots?date=${encodeURIComponent(date)}`;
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
