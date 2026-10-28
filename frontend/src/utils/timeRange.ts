import type React from "react";
import { MaterialCommunityIcons } from "@expo/vector-icons";

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

export type PresetId = "morning" | "afternoon" | "evening" | "night" | "full_day";

export type PresetRange = {
  id: PresetId;
  label: string;
  icon: IconName;
  from: string;
  to: string;
};

/**
 * Canonical quick-add windows. "Night" and "Full Day" are scoped to the
 * selected calendar date only (no wrap into the next date) since slots are
 * stored per-date — a doctor wanting the 12 AM-6 AM portion of an overnight
 * shift uses Custom Time Range on the next date.
 */
export const PRESET_RANGES: PresetRange[] = [
  { id: "morning", label: "Morning", icon: "weather-sunny", from: "6:00 AM", to: "12:00 PM" },
  { id: "afternoon", label: "Afternoon", icon: "weather-partly-cloudy", from: "12:00 PM", to: "5:00 PM" },
  { id: "evening", label: "Evening", icon: "weather-night", from: "5:00 PM", to: "10:00 PM" },
  { id: "night", label: "Night", icon: "moon-waning-crescent", from: "10:00 PM", to: "11:59 PM" },
  { id: "full_day", label: "Full Day", icon: "calendar-today", from: "12:00 AM", to: "11:59 PM" },
];

const TIME_RE = /^(\d{1,2}):(\d{2})\s?(AM|PM)$/i;

export const parseTimeLabel = (raw: string): number | null => {
  const match = raw.trim().toUpperCase().match(TIME_RE);
  if (!match) return null;
  let hour = Number(match[1]) % 12;
  const minute = Number(match[2]);
  if (match[3] === "PM") hour += 12;
  return hour * 60 + minute;
};

export const validateTimeRange = (from: string, to: string): { ok: boolean; message?: string } => {
  const fromMinutes = parseTimeLabel(from);
  const toMinutes = parseTimeLabel(to);
  if (fromMinutes === null || toMinutes === null) {
    return { ok: false, message: "Use a time like 10:00 AM." };
  }
  if (toMinutes <= fromMinutes) {
    return { ok: false, message: "End time must be after start time." };
  }
  return { ok: true };
};

const toLabel = (totalMinutes: number): string => {
  const hour24 = Math.floor(totalMinutes / 60) % 24;
  const minute = totalMinutes % 60;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${period}`;
};

/** Client-side expansion, used only by the weekly tab (day-level ranges expand server-side). */
export const expandRangeToTimes = (from: string, to: string, stepMinutes = 30): string[] => {
  const fromMinutes = parseTimeLabel(from);
  const toMinutes = parseTimeLabel(to);
  if (fromMinutes === null || toMinutes === null || toMinutes <= fromMinutes || stepMinutes <= 0) return [];
  const labels: string[] = [];
  for (let m = fromMinutes; m < toMinutes; m += stepMinutes) {
    labels.push(toLabel(m));
  }
  return labels;
};
