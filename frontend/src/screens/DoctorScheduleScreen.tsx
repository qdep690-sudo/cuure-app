import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { IconButton, Surface, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSession } from "../context/SessionContext";
import CustomTimeSlotPicker from "../components/CustomTimeSlotPicker";
import {
  addDaySlot,
  deleteDaySlot,
  getDaySchedule,
  getMonthSummary,
  getWeeklySchedule,
  putWeeklySchedule,
  setDayMode,
  setDaySlotStatus,
  type DayMode,
  type DaySchedule,
  type DaySlot,
  type MonthDateSummary,
  type WeeklySlot,
} from "../services/scheduleApi";
import { colors, radii } from "../styles/colors";

const WEEK_DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const GROUP_ORDER = ["Morning", "Afternoon", "Evening"];
const GROUP_META: Record<string, { icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"]; accent: string; accentSoft: string }> = {
  Morning: { icon: "weather-sunny", accent: "#D97706", accentSoft: "#FFF7ED" },
  Afternoon: { icon: "weather-partly-cloudy", accent: colors.sky, accentSoft: colors.skySoft },
  Evening: { icon: "weather-night", accent: colors.primary, accentSoft: colors.primarySoft },
};

const toDateKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const parseDateKey = (key: string): Date => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
};

const sameDate = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const startOfToday = (): Date => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};


const buildMonthGrid = (viewYear: number, viewMonth: number) => {
  const first = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const startWeekday = first.getDay();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(viewYear, viewMonth, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
};

const groupSlots = (slots: DaySlot[]) => {
  const grouped: Record<string, DaySlot[]> = { Morning: [], Afternoon: [], Evening: [] };
  slots.forEach((s) => {
    (grouped[s.group] ??= []).push(s);
  });
  return GROUP_ORDER.map((title) => ({ title, slots: grouped[title] ?? [] })).filter(
    (g) => g.slots.length > 0 || true
  );
};

const notify = (title: string, message: string) => {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
};

const confirmAction = (title: string, message: string, onConfirm: () => void) => {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Confirm", style: "destructive", onPress: onConfirm },
  ]);
};

const DAY_MODE_OPTIONS: { id: DayMode; label: string; icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"] }[] = [
  { id: "scheduled", label: "As scheduled", icon: "calendar-check-outline" },
  { id: "full_busy", label: "Fully busy", icon: "calendar-remove-outline" },
  { id: "leave", label: "Leave", icon: "airplane" },
];

export default function DoctorScheduleScreen() {
  const { session } = useSession();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const doctorId = session && session.role === "doctor" ? session.id : "";
  const accessToken = session?.accessToken ?? "";
  const scrollViewRef = React.useRef<ScrollView>(null);

  const [view, setView] = useState<"calendar" | "weekly">("calendar");

  const today = useMemo(() => startOfToday(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(() => toDateKey(today));

  const [monthSummary, setMonthSummary] = useState<Record<string, MonthDateSummary>>({});
  const [monthLoading, setMonthLoading] = useState(false);

  const [daySchedule, setDaySchedule] = useState<DaySchedule | null>(null);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayBusy, setDayBusy] = useState(false);

  const [weeklySlots, setWeeklySlots] = useState<WeeklySlot[]>([]);
  const [weeklyLoading, setWeeklyLoading] = useState(false);
  const [weeklySaving, setWeeklySaving] = useState(false);
  const [weeklyDirty, setWeeklyDirty] = useState(false);

  const loadMonth = useCallback(
    async (year: number, month: number) => {
      if (!doctorId || !accessToken) return;
      setMonthLoading(true);
      try {
        const res = await getMonthSummary(doctorId, year, month + 1, accessToken);
        setMonthSummary(res.dates);
      } catch (e: any) {
        notify("Couldn't load calendar", e?.message ?? "Please try again.");
      } finally {
        setMonthLoading(false);
      }
    },
    [doctorId, accessToken]
  );

  const loadDay = useCallback(
    async (dateKey: string) => {
      if (!doctorId || !accessToken) return;
      setDayLoading(true);
      try {
        const res = await getDaySchedule(doctorId, dateKey, accessToken);
        setDaySchedule(res);
      } catch (e: any) {
        notify("Couldn't load this date", e?.message ?? "Please try again.");
      } finally {
        setDayLoading(false);
      }
    },
    [doctorId, accessToken]
  );

  const loadWeekly = useCallback(async () => {
    if (!doctorId || !accessToken) return;
    setWeeklyLoading(true);
    try {
      const res = await getWeeklySchedule(doctorId, accessToken);
      setWeeklySlots(res);
      setWeeklyDirty(false);
    } catch (e: any) {
      notify("Couldn't load weekly schedule", e?.message ?? "Please try again.");
    } finally {
      setWeeklyLoading(false);
    }
  }, [doctorId, accessToken]);

  useEffect(() => {
    loadMonth(viewYear, viewMonth);
  }, [viewYear, viewMonth, loadMonth]);

  useEffect(() => {
    loadDay(selectedDateKey);
    if (Platform.OS === "web" && view === "calendar") {
      setTimeout(() => {
        scrollViewRef.current?.scrollTo({ y: 200, animated: true });
      }, 100);
    }
  }, [selectedDateKey, loadDay, view]);

  useEffect(() => {
    if (view === "weekly") loadWeekly();
  }, [view, loadWeekly]);

  const refreshAfterDayChange = useCallback(() => {
    loadDay(selectedDateKey);
    loadMonth(viewYear, viewMonth);
  }, [loadDay, selectedDateKey, loadMonth, viewYear, viewMonth]);

  const atCurrentMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth();

  const goPrevMonth = () => {
    if (atCurrentMonth) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };
  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const selectedAsDate = useMemo(() => parseDateKey(selectedDateKey), [selectedDateKey]);

  const handleAddSlot = async (rawTime: string) => {
    if (!doctorId) return;
    try {
      await addDaySlot(doctorId, selectedDateKey, rawTime, accessToken);
      refreshAfterDayChange();
    } catch (e: any) {
      notify("Couldn't add slot", e?.message ?? "Please try again.");
    }
  };

  const handleToggleStatus = async (slot: DaySlot) => {
    if (!doctorId || slot.status === "booked") return;
    const nextStatus = slot.status === "available" ? "busy" : "available";
    setDayBusy(true);
    try {
      await setDaySlotStatus(doctorId, selectedDateKey, slot.time, nextStatus, accessToken);
      refreshAfterDayChange();
    } catch (e: any) {
      notify("Couldn't update slot", e?.message ?? "Please try again.");
    } finally {
      setDayBusy(false);
    }
  };

  const handleDeleteSlot = (slot: DaySlot) => {
    if (!doctorId || slot.status === "booked") return;
    confirmAction(
      "Remove this slot?",
      `${slot.time} will no longer be bookable on this date.`,
      async () => {
        setDayBusy(true);
        try {
          await deleteDaySlot(doctorId, selectedDateKey, slot.time, accessToken);
          refreshAfterDayChange();
        } catch (e: any) {
          notify("Couldn't remove slot", e?.message ?? "Please try again.");
        } finally {
          setDayBusy(false);
        }
      }
    );
  };

  const handleSetDayMode = async (mode: DayMode) => {
    if (!doctorId) return;
    setDayBusy(true);
    try {
      await setDayMode(doctorId, selectedDateKey, mode, accessToken);
      refreshAfterDayChange();
    } catch (e: any) {
      notify(
        mode === "scheduled" ? "Couldn't update" : "Can't mark this day unavailable",
        e?.message ?? "Please try again."
      );
    } finally {
      setDayBusy(false);
    }
  };

  const weeklyByWeekday = useMemo(() => {
    const map: Record<number, WeeklySlot[]> = {};
    for (let i = 0; i < 7; i++) map[i] = [];
    weeklySlots.forEach((s) => {
      (map[s.weekday] ??= []).push(s);
    });
    Object.values(map).forEach((list) =>
      list.sort((a, b) => a.time.localeCompare(b.time, undefined, { numeric: true }))
    );
    return map;
  }, [weeklySlots]);

  const addWeeklySlot = (weekday: number, rawTime: string) => {
    const trimmed = rawTime.trim();
    if (!trimmed) return;
    const exists = weeklyByWeekday[weekday]?.some((s) => s.time === trimmed);
    if (exists) {
      notify("Already added", `${trimmed} is already on ${WEEKDAY_NAMES[weekday]}.`);
      return;
    }
    setWeeklySlots((prev) => [
      ...prev,
      { id: `tmp-${weekday}-${trimmed}-${Date.now()}`, weekday, time: trimmed, group: "", enabled: true },
    ]);
    setWeeklyDirty(true);
  };

  const removeWeeklySlot = (weekday: number, time: string) => {
    setWeeklySlots((prev) => prev.filter((s) => !(s.weekday === weekday && s.time === time)));
    setWeeklyDirty(true);
  };

  const saveWeekly = async () => {
    if (!doctorId) return;
    setWeeklySaving(true);
    try {
      const payload = weeklySlots.map((s) => ({ weekday: s.weekday, time: s.time, enabled: s.enabled }));
      const res = await putWeeklySchedule(doctorId, payload, accessToken);
      setWeeklySlots(res);
      setWeeklyDirty(false);
      notify("Saved", "Your weekly default schedule has been updated.");
      loadMonth(viewYear, viewMonth);
      loadDay(selectedDateKey);
    } catch (e: any) {
      notify("Couldn't save weekly schedule", e?.message ?? "Please try again.");
    } finally {
      setWeeklySaving(false);
    }
  };

  const groups = useMemo(() => (daySchedule ? groupSlots(daySchedule.slots) : []), [daySchedule]);
  const selectedIsPast = selectedAsDate < today;
  const dayMode = daySchedule?.day_mode ?? "scheduled";

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 4) }]}>
        <IconButton
          icon="arrow-left"
          size={22}
          iconColor={colors.text}
          onPress={() => navigation.goBack()}
          style={styles.backIcon}
          accessibilityLabel="Go back"
        />
        <View style={{ flex: 1 }}>
          <Text variant="titleMedium" style={styles.pageTitle}>
            Schedule & Availability
          </Text>
          <Text variant="bodySmall" style={styles.pageSubtitle}>
            {view === "calendar" ? "Manage your calendar" : "Your default weekly hours"}
          </Text>
        </View>
      </View>

      <View style={styles.segmentRow}>
        <Pressable
          style={[styles.segmentBtn, view === "calendar" && styles.segmentBtnActive]}
          onPress={() => setView("calendar")}
        >
          <Text style={[styles.segmentText, view === "calendar" && styles.segmentTextActive]}>Calendar</Text>
        </Pressable>
        <Pressable
          style={[styles.segmentBtn, view === "weekly" && styles.segmentBtnActive]}
          onPress={() => setView("weekly")}
        >
          <Text style={[styles.segmentText, view === "weekly" && styles.segmentTextActive]}>Weekly default</Text>
        </Pressable>
      </View>

      <ScrollView ref={scrollViewRef} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {view === "calendar" ? (
          <>
            <Surface style={styles.calendarCard} elevation={1}>
              <View style={styles.calendarHeader}>
                <Pressable
                  onPress={goPrevMonth}
                  disabled={atCurrentMonth}
                  style={[styles.navBtn, atCurrentMonth && styles.navBtnDisabled]}
                >
                  <MaterialCommunityIcons
                    name="chevron-left"
                    size={20}
                    color={atCurrentMonth ? colors.gray : colors.text}
                  />
                </Pressable>
                <Text style={styles.monthLabel}>
                  {MONTHS[viewMonth]} {viewYear}
                </Text>
                <Pressable onPress={goNextMonth} style={styles.navBtn}>
                  <MaterialCommunityIcons name="chevron-right" size={20} color={colors.text} />
                </Pressable>
              </View>

              <View style={styles.weekRow}>
                {WEEK_DAYS_SHORT.map((w) => (
                  <Text key={w} style={styles.weekTxt}>
                    {w}
                  </Text>
                ))}
              </View>

              <View style={styles.grid}>
                {cells.map((c, idx) => {
                  if (!c) return <View key={`empty-${idx}`} style={styles.cell} />;
                  const key = toDateKey(c);
                  const isSelected = sameDate(c, selectedAsDate);
                  const isToday = sameDate(c, today);
                  const isPast = c < today;
                  const summary = monthSummary[key];
                  let dotColor: string | null = null;
                  if (summary) {
                    if (summary.day_mode === "leave" || summary.day_mode === "full_busy") {
                      dotColor = colors.danger;
                    } else if (summary.has_bookings) {
                      dotColor = colors.primary;
                    } else if (summary.has_availability) {
                      dotColor = colors.success;
                    }
                  }
                  return (
                    <Pressable
                      key={key}
                      style={styles.cell}
                      disabled={isPast}
                      onPress={() => setSelectedDateKey(key)}
                    >
                      <View
                        style={[
                          styles.dayPill,
                          isSelected && styles.dayPillSelected,
                          !isSelected && isToday && styles.dayPillToday,
                        ]}
                      >
                        <Text
                          style={[
                            styles.cellTxt,
                            isPast && styles.cellTxtPast,
                            isSelected && styles.cellTxtSelected,
                          ]}
                        >
                          {c.getDate()}
                        </Text>
                        {dotColor && !isSelected && <View style={[styles.dot, { backgroundColor: dotColor }]} />}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              {monthLoading && <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 8 }} />}
            </Surface>

            <Surface style={styles.dayModeCard} elevation={1}>
              <Text style={styles.sectionLabel}>
                {selectedAsDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              </Text>
              <View style={styles.dayModeRow}>
                {DAY_MODE_OPTIONS.map((opt) => {
                  const active = dayMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      disabled={selectedIsPast || dayBusy}
                      onPress={() => handleSetDayMode(opt.id)}
                      style={[
                        styles.dayModeChip,
                        active && styles.dayModeChipActive,
                        (selectedIsPast || dayBusy) && styles.dayModeChipDisabled,
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={opt.icon}
                        size={14}
                        color={active ? colors.onDark : colors.textMuted}
                      />
                      <Text style={[styles.dayModeChipText, active && styles.dayModeChipTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Surface>

            {selectedIsPast ? (
              <View style={styles.feedbackBox}>
                <MaterialCommunityIcons name="calendar-remove-outline" size={24} color={colors.textMuted} />
                <Text style={styles.feedbackText}>This date is in the past.</Text>
              </View>
            ) : dayLoading ? (
              <View style={styles.feedbackBox}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.feedbackText}>Loading schedule...</Text>
              </View>
            ) : dayMode !== "scheduled" ? (
              <View style={styles.feedbackBox}>
                <MaterialCommunityIcons
                  name={dayMode === "leave" ? "airplane" : "calendar-remove-outline"}
                  size={24}
                  color={colors.textMuted}
                />
                <Text style={styles.feedbackText}>
                  {dayMode === "leave" ? "Marked as leave for this date." : "Marked fully busy for this date."}
                </Text>
              </View>
            ) : (
              groups.map((g) => {
                const meta = GROUP_META[g.title];
                return (
                  <View key={g.title} style={[styles.groupCard, { backgroundColor: meta.accentSoft }]}>
                    <View style={styles.groupHead}>
                      <View style={styles.groupIconWrap}>
                        <MaterialCommunityIcons name={meta.icon} size={16} color={meta.accent} />
                      </View>
                      <Text style={[styles.groupTitle, { color: meta.accent }]}>{g.title}</Text>
                    </View>

                    {g.slots.length === 0 ? (
                      <Text style={styles.emptyGroupText}>No slots yet</Text>
                    ) : (
                      <View style={styles.slotsWrap}>
                        {g.slots.map((slot) => {
                          const isBooked = slot.status === "booked";
                          const isBusy = slot.status === "busy";
                          return (
                            <View
                              key={slot.time}
                              style={[
                                styles.slotChip,
                                isBusy && styles.slotChipBusy,
                                isBooked && styles.slotChipBooked,
                              ]}
                            >
                              <Pressable
                                onPress={() => handleToggleStatus(slot)}
                                disabled={isBooked || dayBusy}
                                style={styles.slotChipMain}
                              >
                                <Text
                                  style={[
                                    styles.slotTxt,
                                    isBusy && styles.slotTxtBusy,
                                    isBooked && styles.slotTxtBooked,
                                  ]}
                                >
                                  {slot.time}
                                </Text>
                                <Text
                                  style={[
                                    styles.slotStatusTxt,
                                    isBusy && styles.slotStatusTxtBusy,
                                    isBooked && styles.slotStatusTxtBooked,
                                  ]}
                                >
                                  {isBooked ? "Booked" : isBusy ? "Busy" : "Available"}
                                </Text>
                              </Pressable>
                              {!isBooked && (
                                <Pressable
                                  onPress={() => handleDeleteSlot(slot)}
                                  disabled={dayBusy}
                                  style={styles.slotDeleteBtn}
                                  hitSlop={8}
                                >
                                  <MaterialCommunityIcons name="trash-can-outline" size={14} color={colors.textMuted} />
                                </Pressable>
                              )}
                            </View>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })
            )}

            {!selectedIsPast && dayMode === "scheduled" && (
              <CustomTimeSlotPicker onApply={handleAddSlot} disabled={dayBusy} />
            )}
          </>
        ) : (
          <>
            {weeklyLoading ? (
              <View style={styles.feedbackBox}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.feedbackText}>Loading weekly schedule...</Text>
              </View>
            ) : (
              <>
                <View style={styles.feedbackBox}>
                  <MaterialCommunityIcons name="information-outline" size={20} color={colors.primary} />
                  <Text style={styles.feedbackText}>
                    This is the default schedule used for every future date. Open a specific day on the calendar
                    to override it.
                  </Text>
                </View>

                {WEEKDAY_NAMES.map((name, weekday) => {
                  const times = weeklyByWeekday[weekday] ?? [];
                  return (
                    <View key={name} style={styles.weekdayCard}>
                      <Text style={styles.weekdayTitle}>{name}</Text>
                      <View style={styles.slotsWrap}>
                        {times.map((s) => (
                          <View key={s.id} style={styles.weeklyChip}>
                            <Text style={styles.weeklyChipText}>{s.time}</Text>
                            <Pressable onPress={() => removeWeeklySlot(weekday, s.time)} hitSlop={8}>
                              <MaterialCommunityIcons name="close" size={14} color={colors.textMuted} />
                            </Pressable>
                          </View>
                        ))}
                        {times.length === 0 && <Text style={styles.emptyGroupText}>No default slots</Text>}
                      </View>
                      <CustomTimeSlotPicker
                        onApply={(time) => addWeeklySlot(weekday, time)}
                        disabled={weeklySaving}
                      />
                    </View>
                  );
                })}

                <Pressable
                  style={[styles.saveBtn, (!weeklyDirty || weeklySaving) && styles.saveBtnDisabled]}
                  onPress={saveWeekly}
                  disabled={!weeklyDirty || weeklySaving}
                >
                  {weeklySaving ? (
                    <ActivityIndicator size="small" color={colors.onDark} />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="content-save-outline" size={18} color={colors.onDark} />
                      <Text style={styles.saveBtnText}>Save weekly schedule</Text>
                    </>
                  )}
                </Pressable>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 4,
    gap: 4,
  },
  backIcon: { margin: 0, backgroundColor: colors.card, borderRadius: 12 },
  pageTitle: { fontWeight: "700", letterSpacing: -0.3, color: colors.text },
  pageSubtitle: { color: colors.textMuted, marginTop: 1 },
  segmentRow: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: colors.lightGray,
    borderRadius: radii.pill,
    padding: 4,
    gap: 4,
    alignSelf: "center",
    maxWidth: 600,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radii.pill,
    alignItems: "center",
  },
  segmentBtnActive: { backgroundColor: colors.secondary },
  segmentText: { color: colors.textMuted, fontWeight: "700", fontSize: 13 },
  segmentTextActive: { color: colors.onDark },
  scrollContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 40, gap: 14, maxWidth: 600, alignSelf: "center", width: "100%" },
  calendarCard: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    alignSelf: "center",
    width: "100%",
    maxWidth: 600,
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
  },
  navBtnDisabled: { backgroundColor: colors.lightGray, opacity: 0.6 },
  monthLabel: { fontSize: 15, fontWeight: "700", color: colors.text },
  weekRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 },
  weekTxt: { flex: 1, textAlign: "center", fontSize: 11, color: colors.textMuted, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  cell: { width: "14.28%", aspectRatio: 1, alignItems: "center", justifyContent: "center", marginVertical: 2 },
  dayPill: {
    width: "88%",
    maxWidth: 36,
    aspectRatio: 1,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  dayPillSelected: { backgroundColor: colors.secondary },
  dayPillToday: { borderWidth: 1.5, borderColor: colors.primary },
  cellTxt: { fontSize: 14, color: colors.text },
  cellTxtPast: { color: colors.gray },
  cellTxtSelected: { color: colors.onDark, fontWeight: "700" },
  dot: { position: "absolute", bottom: 2, width: 5, height: 5, borderRadius: 3 },
  dayModeCard: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
    alignSelf: "center",
    width: "100%",
    maxWidth: 600,
  },
  sectionLabel: { fontSize: 14, fontWeight: "700", color: colors.text },
  dayModeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  dayModeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  dayModeChipActive: { backgroundColor: colors.secondary, borderColor: colors.secondary },
  dayModeChipDisabled: { opacity: 0.5 },
  dayModeChipText: { fontSize: 12, fontWeight: "700", color: colors.textMuted },
  dayModeChipTextActive: { color: colors.onDark },
  feedbackBox: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    alignItems: "center",
    gap: 8,
    flexDirection: "row",
    justifyContent: "center",
    alignSelf: "center",
    width: "100%",
    maxWidth: 600,
  },
  feedbackText: { color: colors.textMuted, fontSize: 13, textAlign: "center", flexShrink: 1 },
  groupCard: { borderRadius: radii.lg, padding: 12, alignSelf: "center", width: "100%", maxWidth: 600 },
  groupHead: { flexDirection: "row", alignItems: "center", marginBottom: 10, gap: 8 },
  groupIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  groupTitle: { fontSize: 13, fontWeight: "700", flex: 1 },
  emptyGroupText: { color: colors.textMuted, fontSize: 12 },
  slotsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  slotChip: {
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 4,
  },
  slotChipBusy: { backgroundColor: colors.lightGray, borderColor: "transparent" },
  slotChipBooked: { backgroundColor: colors.primarySoft, borderColor: colors.primaryMuted },
  slotChipMain: { paddingHorizontal: 10, paddingVertical: 8, minWidth: 78 },
  slotTxt: { fontSize: 13, color: colors.text, fontWeight: "700" },
  slotTxtBusy: { color: colors.gray, textDecorationLine: "line-through" },
  slotTxtBooked: { color: colors.primary },
  slotStatusTxt: { fontSize: 10, color: colors.successDark, fontWeight: "700", marginTop: 2 },
  slotStatusTxtBusy: { color: colors.gray },
  slotStatusTxtBooked: { color: colors.primary },
  slotDeleteBtn: { paddingHorizontal: 8, paddingVertical: 8 },
  weekdayCard: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
    alignSelf: "center",
    width: "100%",
    maxWidth: 600,
  },
  weekdayTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  weeklyChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  weeklyChipText: { fontSize: 13, color: colors.text, fontWeight: "700" },
  saveBtn: {
    backgroundColor: colors.secondary,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    flexDirection: "row",
    gap: 8,
    alignSelf: "center",
    width: "100%",
    maxWidth: 600,
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText: { color: colors.onDark, fontWeight: "700", fontSize: 15 },
});
