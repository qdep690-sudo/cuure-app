import type React from "react";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors } from "../styles/colors";

export type GroupIcon = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

export const GROUP_ORDER = ["Morning", "Afternoon", "Evening", "Night"] as const;
export type GroupTitle = (typeof GROUP_ORDER)[number];

export const GROUP_META: Record<GroupTitle, { icon: GroupIcon; accent: string; accentSoft: string }> = {
  Morning: { icon: "weather-sunny", accent: colors.warningDark, accentSoft: colors.warningSoft },
  Afternoon: { icon: "weather-partly-cloudy", accent: colors.sky, accentSoft: colors.skySoft },
  Evening: { icon: "weather-night", accent: colors.primary, accentSoft: colors.primarySoft },
  Night: { icon: "moon-waning-crescent", accent: "#4C1D95", accentSoft: "#F3E8FF" },
};

/** Mirrors backend `schedule_service.group_for_time`. */
export const getGroupTitle = (label: string): GroupTitle => {
  const match = label.match(/^(\d{1,2}):(\d{2})\s?(AM|PM)$/i);
  if (!match) return "Morning";
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hour += 12;
  if (hour < 6 || hour >= 22) return "Night";
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
};
