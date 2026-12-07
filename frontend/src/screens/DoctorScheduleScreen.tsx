import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import AvailabilityTypeCards, { type AvailabilityCardOption } from "../components/schedule/AvailabilityTypeCards";
import RangeConfigCard from "../components/schedule/RangeConfigCard";
import {
  addDayRange,
  deleteDaySlot,
  getDaySchedule,
  getMonthSummary,
  setDayMode,
  setDaySlotStatus,
  type DayMode,
  type DaySchedule,
  type DaySlot,
  type MonthDateSummary,
} from "../services/scheduleApi";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";
import { GROUP_META, GROUP_ORDER, type GroupTitle } from "../utils/scheduleGroups";
import { PRESET_RANGES } from "../utils/timeRange";

const WEEK_DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const DAY_CARD_OPTIONS: AvailabilityCardOption[] = [
  ...PRESET_RANGES.map((p) => ({ id: p.id, label: p.label, icon: p.icon, description: `${p.from} – ${p.to}` })),
  { id: "custom", label: "Custom Time", icon: "pencil-outline", description: "Choose From → To" },
];

const EXCLUSIVE_IDS = ["full_day", "custom"];
const BLOCK_IDS = ["morning", "afternoon", "evening", "night"];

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
  const grouped: Record<string, DaySlot[]> = { Morning: [], Afternoon: [], Evening: [], Night: [] };
  slots.forEach((s) => {
    (grouped[s.group] ??= []).push(s);
  });
  return GROUP_ORDER.map((title) => ({ title, slots: grouped[title] ?? [] }));
};

/** Slots within a group are already chronologically ordered by the backend. */
const rangeLabelForSlots = (slots: DaySlot[]): string | null => {
  if (slots.length === 0) return null;
  return slots.length > 1 ? `${slots[0].time} – ${slots[slots.length - 1].time}` : slots[0].time;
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
  { id: "leave", label: "Leave", icon: "airplane" },
];

export default function DoctorScheduleScreen() {
  const { session } = useSession();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const layout = useResponsive();
  const doctorId = session && session.role === "doctor" ? session.id : "";
  const accessToken = session?.accessToken ?? "";
  const scrollViewRef = React.useRef<ScrollView>(null);

  const dateSectionY = useRef(0);
  const summaryY = useRef(0);
  const configY = useRef(0);

  const today = useMemo(() => startOfToday(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(() => toDateKey(today));
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);

  const [monthSummary, setMonthSummary] = useState<Record<string, MonthDateSummary>>({});
  const [monthLoading, setMonthLoading] = useState(false);

  const [daySchedule, setDaySchedule] = useState<DaySchedule | null>(null);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayBusy, setDayBusy] = useState(false);

  const scrollToRef = useCallback(
    (ref: React.MutableRefObject<number>, delay = 120) => {
      // Side-by-side desktop layout keeps everything in view; only stacked layouts need to scroll.
      if (layout.isMdUp) return;
      setTimeout(() => {
        scrollViewRef.current?.scrollTo({ y: Math.max(ref.current - 12, 0), animated: true });
      }, delay);
    },
    [layout.isMdUp]
  );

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
        notify("Unable to load schedule", e?.message ?? "Please try again.");
      } finally {
        setDayLoading(false);
      }
    },
    [doctorId, accessToken]
  );

  useEffect(() => {
    loadMonth(viewYear, viewMonth);
  }, [viewYear, viewMonth, loadMonth]);

  useEffect(() => {
    loadDay(selectedDateKey);
    setSelectedTypes([]);
    scrollToRef(dateSectionY, 100);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDateKey, loadDay]);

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

  // Morning/Afternoon/Evening/Night can be combined; Full Day and Custom are exclusive.
  const handleSelectType = (id: string) => {
    if (EXCLUSIVE_IDS.includes(id)) {
      setSelectedTypes((prev) => (prev.includes(id) ? [] : [id]));
      if (id === "custom") scrollToRef(configY, 120);
      return;
    }
    setSelectedTypes((prev) => {
      if (prev.some((p) => EXCLUSIVE_IDS.includes(p))) return prev;
      return prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id];
    });
  };

  /** Saves ranges as the day's whole availability: the first replaces, the rest are added to it. */
  const saveDayRanges = async (ranges: { from: string; to: string }[]) => {
    if (!doctorId || ranges.length === 0) return;
    setDayBusy(true);
    try {
      for (let i = 0; i < ranges.length; i++) {
        await addDayRange(doctorId, selectedDateKey, ranges[i].from, ranges[i].to, accessToken, 30, i === 0);
      }
      setSelectedTypes([]);
      refreshAfterDayChange();
      notify("Saved", "Schedule saved successfully.");
      scrollToRef(summaryY, 150);
    } catch (e: any) {
      refreshAfterDayChange();
      notify("Couldn't update availability", e?.message ?? "Please try again.");
    } finally {
      setDayBusy(false);
    }
  };

  const handleAddDayRange = (from: string, to: string) => saveDayRanges([{ from, to }]);

  const handleApplySelected = () => {
    const ranges = PRESET_RANGES.filter((p) => selectedTypes.includes(p.id)).map((p) => ({
      from: p.from,
      to: p.to,
    }));
    saveDayRanges(ranges);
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
      setSelectedTypes([]);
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

  const groups = useMemo(() => (daySchedule ? groupSlots(daySchedule.slots) : []), [daySchedule]);
  const selectedIsPast = selectedAsDate < today;
  const dayMode = daySchedule?.day_mode ?? "scheduled";

  const slotStats = useMemo(() => {
    const all = daySchedule?.slots ?? [];
    return {
      total: all.length,
      available: all.filter((s) => s.status === "available").length,
      booked: all.filter((s) => s.status === "booked").length,
    };
  }, [daySchedule]);

  const isMd = layout.isMdUp;
  const exclusiveChosen = selectedTypes.some((t) => EXCLUSIVE_IDS.includes(t));

  const calendarEl = (
    <Surface style={[styles.calendarCard, isMd && styles.calendarCardSide]} elevation={0}>
      <View style={styles.calendarHeader}>
        <Text style={styles.monthLabel}>
          {MONTHS[viewMonth]} {viewYear}
        </Text>
        <View style={styles.navGroup}>
          <Pressable
            onPress={goPrevMonth}
            disabled={atCurrentMonth}
            style={[styles.navBtn, atCurrentMonth && styles.navBtnDisabled]}
            accessibilityLabel="Previous month"
          >
            <MaterialCommunityIcons
              name="chevron-left"
              size={18}
              color={atCurrentMonth ? colors.gray : colors.text}
            />
          </Pressable>
          <Pressable onPress={goNextMonth} style={styles.navBtn} accessibilityLabel="Next month">
            <MaterialCommunityIcons name="chevron-right" size={18} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <View style={styles.weekRow}>
        {WEEK_DAYS_SHORT.map((w) => (
          <Text key={w} style={styles.weekTxt}>
            {w.slice(0, 2)}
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
            <Pressable key={key} style={styles.cell} disabled={isPast} onPress={() => setSelectedDateKey(key)}>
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

      <View style={styles.legendRow}>
        {[
          { label: "Available", color: colors.success },
          { label: "Booked", color: colors.primary },
          { label: "Unavailable", color: colors.danger },
        ].map((l) => (
          <View key={l.label} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: l.color }]} />
            <Text style={styles.legendText}>{l.label}</Text>
          </View>
        ))}
        {monthLoading && <ActivityIndicator size="small" color={colors.primary} style={{ marginLeft: "auto" }} />}
      </View>
    </Surface>
  );

  const dayHeaderEl = (
    <Surface
      style={styles.panel}
      elevation={0}
      onLayout={(e) => {
        dateSectionY.current = e.nativeEvent.layout.y;
      }}
    >
      <View style={styles.dayHeadRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.dayTitle}>
            {selectedAsDate.toLocaleDateString("en-US", { weekday: "long" })}
          </Text>
          <Text style={styles.daySubtitle}>
            {selectedAsDate.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
            {sameDate(selectedAsDate, today) ? "  •  Today" : ""}
          </Text>
        </View>
        {!selectedIsPast && dayMode === "scheduled" && slotStats.total > 0 && (
          <View style={styles.statChips}>
            <View style={[styles.statChip, { backgroundColor: colors.successSoft }]}>
              <Text style={[styles.statChipText, { color: colors.successDark }]}>
                {`${slotStats.available} open`}
              </Text>
            </View>
            {slotStats.booked > 0 && (
              <View style={[styles.statChip, { backgroundColor: colors.primarySoft }]}>
                <Text style={[styles.statChipText, { color: colors.primary }]}>{`${slotStats.booked} booked`}</Text>
              </View>
            )}
          </View>
        )}
      </View>

      <View style={styles.modeTrack}>
        {DAY_MODE_OPTIONS.map((opt) => {
          const active = dayMode === opt.id;
          const disabled = selectedIsPast || dayBusy;
          return (
            <Pressable
              key={opt.id}
              disabled={disabled}
              onPress={() => handleSetDayMode(opt.id)}
              style={[styles.modeBtn, active && styles.modeBtnActive, disabled && styles.modeBtnDisabled]}
            >
              <MaterialCommunityIcons
                name={opt.icon}
                size={15}
                color={active ? colors.onDark : colors.textMuted}
              />
              <Text style={[styles.modeBtnText, active && styles.modeBtnTextActive]}>{opt.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Surface>
  );

  const availabilityEl = selectedIsPast ? (
    <View style={styles.feedbackBox}>
      <MaterialCommunityIcons name="calendar-remove-outline" size={22} color={colors.textMuted} />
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
        size={22}
        color={colors.textMuted}
      />
      <Text style={styles.feedbackText}>
        {dayMode === "leave" ? "Marked as leave for this date." : "Marked fully busy for this date."}
      </Text>
    </View>
  ) : (
    <Surface
      style={styles.panel}
      elevation={0}
      onLayout={(e) => {
        summaryY.current = e.nativeEvent.layout.y;
      }}
    >
      <View style={styles.panelHead}>
        <Text style={styles.panelTitle}>Availability</Text>
        <Text style={styles.panelHint}>Tap a slot to mark it busy</Text>
      </View>

      {groups.map((g, gi) => {
        const meta = GROUP_META[g.title as GroupTitle];
        const rangeLabel = rangeLabelForSlots(g.slots);
        return (
          <View key={g.title} style={[styles.groupRow, gi !== groups.length - 1 && styles.groupRowDivider]}>
            <View style={styles.groupHead}>
              <View style={[styles.groupIconWrap, { backgroundColor: meta.accentSoft }]}>
                <MaterialCommunityIcons name={meta.icon} size={16} color={meta.accent} />
              </View>
              <Text style={styles.groupTitle}>{g.title}</Text>
              {rangeLabel ? (
                <Text style={styles.groupRangeText}>{rangeLabel}</Text>
              ) : (
                <Text style={styles.emptyGroupText}>Not configured</Text>
              )}
            </View>

            {g.slots.length > 0 && (
              <View style={styles.slotsWrap}>
                {g.slots.map((slot) => {
                  const isBooked = slot.status === "booked";
                  const isBusy = slot.status === "busy";
                  const dot = isBooked ? colors.primary : isBusy ? colors.gray : colors.success;
                  return (
                    <View
                      key={slot.time}
                      style={[styles.slotChip, isBusy && styles.slotChipBusy, isBooked && styles.slotChipBooked]}
                    >
                      <Pressable
                        onPress={() => handleToggleStatus(slot)}
                        disabled={isBooked || dayBusy}
                        style={styles.slotChipMain}
                        accessibilityLabel={`${slot.time}, ${isBooked ? "booked" : isBusy ? "busy" : "available"}`}
                      >
                        <View style={[styles.slotDot, { backgroundColor: dot }]} />
                        <Text
                          style={[
                            styles.slotTxt,
                            isBusy && styles.slotTxtBusy,
                            isBooked && styles.slotTxtBooked,
                          ]}
                        >
                          {slot.time}
                        </Text>
                      </Pressable>
                      {!isBooked && (
                        <Pressable
                          onPress={() => handleDeleteSlot(slot)}
                          disabled={dayBusy}
                          style={styles.slotDeleteBtn}
                          hitSlop={8}
                          accessibilityLabel={`Remove ${slot.time}`}
                        >
                          <MaterialCommunityIcons name="close" size={13} color={colors.gray} />
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </Surface>
  );

  const addEl =
    !selectedIsPast && dayMode === "scheduled" ? (
      <Surface style={styles.panel} elevation={0}>
        <View style={styles.panelHead}>
          <Text style={styles.panelTitle}>Add availability</Text>
          <Text style={styles.panelHint}>Pick one or more time blocks</Text>
        </View>
        <AvailabilityTypeCards
          options={DAY_CARD_OPTIONS}
          selectedIds={selectedTypes}
          lockedIds={exclusiveChosen ? BLOCK_IDS : []}
          checkIds={BLOCK_IDS}
          disabled={dayBusy}
          onSelect={handleSelectType}
        />
        {exclusiveChosen && (
          <Text style={styles.panelHint}>
            {selectedTypes[0] === "custom" ? "Custom Time" : "Full Day"} can't be combined with other blocks. Tap it
            again to pick blocks instead.
          </Text>
        )}
        {selectedTypes.includes("custom") && (
          <View
            onLayout={(e) => {
              configY.current = e.nativeEvent.layout.y;
            }}
          >
            <RangeConfigCard custom busy={dayBusy} onAdd={handleAddDayRange} />
          </View>
        )}
        {selectedTypes.length > 0 && !selectedTypes.includes("custom") && (
          <Pressable
            style={[styles.applyBtn, dayBusy && styles.applyBtnDisabled]}
            onPress={handleApplySelected}
            disabled={dayBusy}
          >
            {dayBusy ? (
              <ActivityIndicator size="small" color={colors.onDark} />
            ) : (
              <>
                <MaterialCommunityIcons name="check" size={18} color={colors.onDark} />
                <Text style={styles.applyBtnText}>
                  {selectedTypes.includes("full_day")
                    ? "Set hours: Full Day"
                    : `Set hours: ${PRESET_RANGES.filter((p) => selectedTypes.includes(p.id))
                        .map((p) => p.label)
                        .join(" + ")}`}
                </Text>
              </>
            )}
          </Pressable>
        )}
      </Surface>
    ) : null;

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.topBarWrap}>
        <View
          style={[
            styles.topBar,
            { maxWidth: layout.maxWidth, paddingTop: Math.max(insets.top, 4), paddingHorizontal: layout.pad },
          ]}
        >
          <IconButton
            icon="arrow-left"
            size={20}
            iconColor={colors.text}
            onPress={() => navigation.goBack()}
            style={styles.backIcon}
            accessibilityLabel="Go back"
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.pageTitle}>Schedule & Availability</Text>
            <Text style={styles.pageSubtitle}>
              Manage your calendar
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={[styles.scrollContent, { paddingHorizontal: layout.pad }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.contentInner, { maxWidth: layout.maxWidth }]}>
            <View style={[styles.split, isMd && styles.splitDesktop]}>
              <View style={isMd ? styles.splitSide : undefined}>{calendarEl}</View>
              <View style={[styles.splitMain, isMd && { flex: 1 }]}>
                {dayHeaderEl}
                {availabilityEl}
                {addEl}
              </View>
            </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const CARD = {
  backgroundColor: colors.white,
  borderRadius: radii.lg,
  borderWidth: 1,
  borderColor: colors.border,
} as const;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  topBarWrap: { backgroundColor: colors.background },
  topBar: {
    width: "100%",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 6,
    gap: 10,
  },
  backIcon: { margin: 0, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  pageTitle: { fontSize: 18, fontWeight: "800", letterSpacing: -0.3, color: colors.text },
  pageSubtitle: { fontSize: 12, color: colors.textMuted, marginTop: 1 },

  scrollContent: { paddingTop: 10, paddingBottom: 48 },
  contentInner: { width: "100%", alignSelf: "center", gap: 14 },

  split: { gap: 14 },
  splitDesktop: { flexDirection: "row", alignItems: "flex-start", gap: 20 },
  splitSide: { width: 340 },
  splitMain: { gap: 14 },

  calendarCard: { ...CARD, padding: 14 },
  calendarCardSide: {},
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  monthLabel: { fontSize: 15, fontWeight: "800", color: colors.text },
  navGroup: { flexDirection: "row", gap: 6 },
  navBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.lightGray,
  },
  navBtnDisabled: { opacity: 0.5 },
  weekRow: { flexDirection: "row", paddingVertical: 6 },
  weekTxt: { flex: 1, textAlign: "center", fontSize: 11, color: colors.textMuted, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: "14.2857%", height: 38, alignItems: "center", justifyContent: "center" },
  dayPill: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  dayPillSelected: { backgroundColor: colors.secondary },
  dayPillToday: { borderWidth: 1.5, borderColor: colors.primary },
  cellTxt: { fontSize: 13, color: colors.text, fontWeight: "600" },
  cellTxtPast: { color: "#C3CAD5", fontWeight: "500" },
  cellTxtSelected: { color: colors.onDark, fontWeight: "800" },
  dot: { position: "absolute", bottom: 1, width: 4, height: 4, borderRadius: 2 },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.lightGray,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendDot: { width: 6, height: 6, borderRadius: 3 },
  legendText: { fontSize: 11, color: colors.textMuted, fontWeight: "600" },

  panel: { ...CARD, padding: 16, gap: 12 },
  panelHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  panelTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
  panelHint: { fontSize: 12, color: colors.textMuted, fontWeight: "600" },

  dayHeadRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  dayTitle: { fontSize: 20, fontWeight: "800", color: colors.text, letterSpacing: -0.3 },
  daySubtitle: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  statChips: { flexDirection: "row", gap: 6 },
  statChip: { borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 4 },
  statChipText: { fontSize: 11, fontWeight: "700" },

  modeTrack: {
    flexDirection: "row",
    backgroundColor: colors.lightGray,
    borderRadius: radii.md,
    padding: 3,
    gap: 3,
  },
  modeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: radii.md - 3,
  },
  modeBtnActive: { backgroundColor: colors.secondary },
  modeBtnDisabled: { opacity: 0.5 },
  modeBtnText: { fontSize: 12, fontWeight: "700", color: colors.textMuted },
  modeBtnTextActive: { color: colors.onDark },

  feedbackBox: {
    ...CARD,
    padding: 18,
    alignItems: "center",
    gap: 8,
    flexDirection: "row",
    justifyContent: "center",
  },
  feedbackText: { color: colors.textMuted, fontSize: 13, textAlign: "center", flexShrink: 1 },

  groupRow: { gap: 10, paddingBottom: 14 },
  groupRowDivider: { borderBottomWidth: 1, borderBottomColor: colors.lightGray },
  groupHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  groupIconWrap: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  groupTitle: { fontSize: 14, fontWeight: "700", color: colors.text, flex: 1 },
  groupRangeText: { fontSize: 12, fontWeight: "700", color: colors.textMuted },
  emptyGroupText: { color: colors.gray, fontSize: 12, fontWeight: "600" },
  slotsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  slotChip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: "#BBF7D0",
    backgroundColor: colors.successSoft,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 4,
  },
  slotChipBusy: { backgroundColor: colors.lightGray, borderColor: colors.border },
  slotChipBooked: { backgroundColor: colors.primarySoft, borderColor: colors.primaryMuted },
  slotChipMain: { flexDirection: "row", alignItems: "center", gap: 7, paddingLeft: 12, paddingRight: 6, paddingVertical: 7 },
  slotDot: { width: 6, height: 6, borderRadius: 3 },
  slotTxt: { fontSize: 13, color: colors.successDark, fontWeight: "700" },
  slotTxtBusy: { color: colors.gray, textDecorationLine: "line-through" },
  slotTxtBooked: { color: colors.primary },
  slotDeleteBtn: { paddingHorizontal: 6, paddingVertical: 6 },
  applyBtn: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.primary,
  },
  applyBtnDisabled: { opacity: 0.6 },
  applyBtnText: { color: colors.onDark, fontWeight: "700", fontSize: 14 },

});
