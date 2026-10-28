import { logger } from "../utils/logger";
import { API_BASE_URL } from "./apiConfig";

export type DayMode = "scheduled" | "full_busy" | "leave";
export type SlotStatus = "available" | "busy" | "booked";
export type SlotSource = "weekly" | "custom";

export type WeeklySlot = {
  id: string;
  weekday: number; // 0=Mon .. 6=Sun
  time: string;
  group: string;
  enabled: boolean;
};

export type DaySlot = {
  id: string | null;
  time: string;
  group: string;
  status: SlotStatus;
  source: SlotSource;
  booking_id: number | null;
};

export type DaySchedule = {
  doctor_id: string;
  date: string;
  day_mode: DayMode;
  slots: DaySlot[];
};

export type MonthDateSummary = {
  has_availability: boolean;
  day_mode: DayMode;
  has_bookings: boolean;
  is_custom: boolean;
};

export type MonthSummary = {
  doctor_id: string;
  year: number;
  month: number;
  dates: Record<string, MonthDateSummary>;
};

const errorMessage = (body: any, fallback: string): string => {
  const detail = body?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length) {
    return detail.map((d: any) => d?.msg ?? String(d)).join(", ");
  }
  return fallback;
};

const authHeaders = (accessToken: string): Record<string, string> => ({
  Authorization: `Bearer ${accessToken}`,
});

async function request(
  path: string,
  accessToken: string,
  init?: RequestInit
): Promise<any> {
  const url = `${API_BASE_URL}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      ...authHeaders(accessToken),
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers || {}),
    },
  });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    logger.error("schedule", `${init?.method ?? "GET"} ${path} failed: ${errorMessage(body, res.statusText)}`);
    throw new Error(errorMessage(body, "Schedule request failed"));
  }
  return body;
}

export const getWeeklySchedule = async (
  doctorId: string,
  accessToken: string
): Promise<WeeklySlot[]> => {
  const body = await request(`/doctors/${encodeURIComponent(doctorId)}/schedule/weekly`, accessToken);
  return Array.isArray(body?.slots) ? body.slots : [];
};

export const putWeeklySchedule = async (
  doctorId: string,
  slots: { weekday: number; time: string; enabled: boolean }[],
  accessToken: string
): Promise<WeeklySlot[]> => {
  const body = await request(`/doctors/${encodeURIComponent(doctorId)}/schedule/weekly`, accessToken, {
    method: "PUT",
    body: JSON.stringify({ slots }),
  });
  return Array.isArray(body?.slots) ? body.slots : [];
};

export const getDaySchedule = async (
  doctorId: string,
  date: string,
  accessToken: string
): Promise<DaySchedule> => {
  const params = new URLSearchParams({ date });
  return request(`/doctors/${encodeURIComponent(doctorId)}/schedule/day?${params}`, accessToken);
};

export const addDaySlot = async (
  doctorId: string,
  date: string,
  time: string,
  accessToken: string
): Promise<DaySlot> => {
  return request(`/doctors/${encodeURIComponent(doctorId)}/schedule/day`, accessToken, {
    method: "POST",
    body: JSON.stringify({ date, time }),
  });
};

export const addDayRange = async (
  doctorId: string,
  date: string,
  fromTime: string,
  toTime: string,
  accessToken: string,
  stepMinutes = 30,
  replace = false
): Promise<DaySlot[]> => {
  const body = await request(`/doctors/${encodeURIComponent(doctorId)}/schedule/day/range`, accessToken, {
    method: "POST",
    body: JSON.stringify({ date, from_time: fromTime, to_time: toTime, step_minutes: stepMinutes, replace }),
  });
  return Array.isArray(body) ? body : [];
};

export const setDaySlotStatus = async (
  doctorId: string,
  date: string,
  time: string,
  status: "available" | "busy",
  accessToken: string
): Promise<void> => {
  const params = new URLSearchParams({ date, time, status });
  await request(`/doctors/${encodeURIComponent(doctorId)}/schedule/day/status?${params}`, accessToken, {
    method: "PATCH",
  });
};

export const deleteDaySlot = async (
  doctorId: string,
  date: string,
  time: string,
  accessToken: string
): Promise<void> => {
  const params = new URLSearchParams({ date, time });
  await request(`/doctors/${encodeURIComponent(doctorId)}/schedule/day?${params}`, accessToken, {
    method: "DELETE",
  });
};

export const setDayMode = async (
  doctorId: string,
  date: string,
  mode: DayMode,
  accessToken: string
): Promise<void> => {
  await request(`/doctors/${encodeURIComponent(doctorId)}/schedule/day-mode`, accessToken, {
    method: "PUT",
    body: JSON.stringify({ date, mode }),
  });
};

export const getMonthSummary = async (
  doctorId: string,
  year: number,
  month: number,
  accessToken: string
): Promise<MonthSummary> => {
  const params = new URLSearchParams({ year: String(year), month: String(month) });
  return request(`/doctors/${encodeURIComponent(doctorId)}/schedule/month?${params}`, accessToken);
};
