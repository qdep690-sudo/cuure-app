import React, { useCallback, useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { X, ArrowRight, ChevronLeft, ChevronRight } from "lucide-react-native";
import { colors, radii } from "../styles/colors";

export type DateItem = {
  day: string;
  dayNum: number;
  key: string;
};

type DateSelectorProps = {
  dates: DateItem[];
  selectedDateKey: string;
  onSelectDate: (dateKey: string) => void;
  onCalendarToggle?: (open: boolean) => void;
};

const WEEK_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const parseDateKey = (key: string): Date => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
};

const toDateKey = (date: Date): string => {
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, "0");
  const da = String(date.getDate()).padStart(2, "0");
  return `${y}-${mo}-${da}`;
};

const sameDate = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** Midnight today in the device's timezone — the earliest bookable day. */
const startOfToday = (): Date => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const buildMonthGrid = (viewYear: number, viewMonth: number) => {
  const first = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const startWeekday = first.getDay(); // 0 = Sunday
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(new Date(viewYear, viewMonth, d));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
};

const DateSelector = ({
  dates,
  selectedDateKey,
  onSelectDate,
  onCalendarToggle,
}: DateSelectorProps) => {
  const [calendarOpen, setCalendarOpen] = useState(false);

  const selectedAsDate = useMemo(() => {
    const d = parseDateKey(selectedDateKey);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [selectedDateKey]);

  const [viewYear, setViewYear] = useState(selectedAsDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(selectedAsDate.getMonth());

  const toggleCalendar = useCallback(() => {
    setCalendarOpen((prev) => {
      const next = !prev;
      if (next) {
        // Jump the calendar view to the currently-selected month when opening
        setViewYear(selectedAsDate.getFullYear());
        setViewMonth(selectedAsDate.getMonth());
      }
      onCalendarToggle?.(next);
      return next;
    });
  }, [selectedAsDate, onCalendarToggle]);

  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const today = useMemo(() => startOfToday(), []);
  const atCurrentMonth =
    viewYear === today.getFullYear() && viewMonth === today.getMonth();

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

  const handlePickDate = (d: Date) => {
    if (d < today) return;
    onSelectDate(toDateKey(d));
    setCalendarOpen(false);
    onCalendarToggle?.(false);
  };

  return (
    <View>
      {/* TOP ROW: chips + arrow */}
      <View style={styles.row}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.dateScroll}
          contentContainerStyle={styles.dateRow}
        >
          {dates.map((d) => {
            const isSelected = d.key === selectedDateKey;
            const isPast = parseDateKey(d.key) < today;
            return (
              <TouchableOpacity
                key={d.key}
                style={[
                  styles.dateChip,
                  isSelected && styles.dateChipSelected,
                  isPast && styles.dateChipDisabled,
                ]}
                disabled={isPast}
                accessibilityState={{ disabled: isPast, selected: isSelected }}
                onPress={() => onSelectDate(d.key)}
              >
                <Text
                  style={[
                    styles.dateChipDay,
                    isSelected && styles.dateChipTextSelected,
                    isPast && styles.dateChipTextDisabled,
                  ]}
                >
                  {d.day}
                </Text>
                <Text
                  style={[
                    styles.dateChipNum,
                    isSelected && styles.dateChipTextSelected,
                    isPast && styles.dateChipTextDisabled,
                  ]}
                >
                  {d.dayNum}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity
          style={[styles.arrowBtn, calendarOpen && styles.arrowBtnActive]}
          onPress={toggleCalendar}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={calendarOpen ? "Close calendar" : "Open calendar"}
        >
          {calendarOpen ? (
            <X size={22} color={colors.onDark} />
          ) : (
            <ArrowRight size={22} color={colors.text} />
          )}
        </TouchableOpacity>
      </View>

      {/* INLINE CALENDAR — expands in-place, pushes content below it down */}
      {calendarOpen && (
        <View style={styles.calendarWrap}>
          <View style={styles.calendarHeader}>
            <TouchableOpacity
              onPress={goPrevMonth}
              disabled={atCurrentMonth}
              accessibilityState={{ disabled: atCurrentMonth }}
              style={[styles.navBtn, atCurrentMonth && styles.navBtnDisabled]}
            >
              <ChevronLeft size={20} color={atCurrentMonth ? colors.gray : colors.text} />
            </TouchableOpacity>
            <Text style={styles.monthLabel}>
              {MONTHS[viewMonth]} {viewYear}
            </Text>
            <TouchableOpacity onPress={goNextMonth} style={styles.navBtn}>
              <ChevronRight size={20} color={colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekRow}>
            {WEEK_DAYS.map((w) => (
              <Text key={w} style={styles.weekTxt}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((c, idx) => {
              if (!c) {
                return <View key={`empty-${idx}`} style={styles.cell} />;
              }
              const isSelected = sameDate(c, selectedAsDate);
              const isToday = sameDate(c, new Date());
              const isPast = c < today;
              return (
                <TouchableOpacity
                  key={toDateKey(c)}
                  style={styles.cell}
                  onPress={() => handlePickDate(c)}
                  disabled={isPast}
                  accessibilityState={{ disabled: isPast, selected: isSelected }}
                  activeOpacity={0.7}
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
                        isSelected && styles.cellTxtSelected,
                        isPast && styles.cellTxtPast,
                      ]}
                    >
                      {c.getDate()}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
};

export default DateSelector;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 15,
    gap: 8,
  },
  dateScroll: { flex: 1, height: 76 },
  dateRow: { paddingHorizontal: 8, gap: 5, paddingRight: 8 },
  dateChip: {
    width: 64,
    height: 76,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  dateChipSelected: { backgroundColor: colors.secondary, borderColor: colors.secondary },
  dateChipDisabled: { backgroundColor: colors.lightGray, opacity: 0.55 },
  dateChipDay: { fontSize: 12, color: colors.textMuted },
  dateChipNum: { fontSize: 20, fontWeight: "700", color: colors.text },
  dateChipTextSelected: { color: colors.onDark },
  dateChipTextDisabled: { color: colors.gray },

  arrowBtn: {
    width: 52,
    height: 76,
    marginLeft: 6,
    marginRight: 16,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  arrowBtnActive: { backgroundColor: colors.secondary, borderColor: colors.secondary },
  arrowIcon: { fontSize: 22, color: colors.text },
  arrowIconActive: { color: colors.onDark },

  calendarWrap: {
    marginTop: 12,
    marginHorizontal: 16,
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    shadowColor: colors.secondary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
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
  navTxt: { fontSize: 20, color: colors.text, lineHeight: 22 },
  monthLabel: { fontSize: 15, fontWeight: "700", color: colors.text },
  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  weekTxt: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: "600",
  },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: {
    width: "14.2857%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
  },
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
  cellTxtPast: { color: colors.gray, textDecorationLine: "line-through" },
  cellTxtSelected: { color: colors.onDark, fontWeight: "700" },
});
