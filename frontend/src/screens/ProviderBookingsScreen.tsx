import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import { useSession } from "../context/SessionContext";
import {
  getCareBookings,
  getDoctorBookings,
  type CareBooking,
  type DoctorBooking,
} from "../services/providerApi";
import {
  mediaAbsoluteUrl,
  updateBooking,
  uploadBookingMedia,
  type VisitOutcome,
} from "../services/bookingApi";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";
import {
  isMissedVisit,
  isVisitLocked,
  displayOutcome,
  visitStatus,
  notifyUser,
  DOCTOR_CANCEL_OPTION,
} from "../utils/visitOutcome";
import FloatingCallFab from "../components/common/FloatingCallFab";
import { Surface } from "react-native-paper";

type Filter = "upcoming" | "past" | "all";
type StatusFilter = "all" | "upcoming" | "completed" | "cancelled";
type TypeFilter = "all" | "video" | "inperson" | "clinic";

type CarePackageFilter = "all" | "Single visit" | "Weekly" | "Monthly" | "Lifetime";

type AdvancedFilterState = {
  status: StatusFilter;
  type: TypeFilter;
  carePackage: CarePackageFilter;
  dateFrom: string;
  dateTo: string;
};

type UnifiedBooking = {
  id: string;
  rawId: number;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  date: string;
  slot: string;
  mode: string;
  status: string;
  detail: string;
  extra?: string;
  outcome: string;
  outcomeNote: string;
  outcomeMarkedBy: string;
  doctorNote: string;
  doctorMediaUrl: string;
  doctorMediaName: string;
  rescheduleNotice: string;
  isDoctorBooking: boolean;
};

type BookingSection = {
  key: string;
  title: string;
  bookings: UnifiedBooking[];
};

const EMPTY_ADVANCED_FILTERS: AdvancedFilterState = {
  status: "all",
  type: "all",
  carePackage: "all",
  dateFrom: "",
  dateTo: "",
};

const toDateKey = (raw: string) => String(raw).slice(0, 10);

const toLocalDateKey = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const parseDateKey = (value: string) => {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const parsed = new Date(year, month, day);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
};

const formatDate = (raw: string) => {
  const d = new Date(`${toDateKey(raw)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
};

const isUpcoming = (raw: string) => {
  const key = toDateKey(raw);
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return key >= todayKey;
};

const todayKey = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
};

const addDaysKey = (baseKey: string, days: number) => {
  const date = new Date(`${baseKey}T12:00:00`);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const parseSlotTime = (rawSlot: string) => {
  const match = String(rawSlot)
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s?(AM|PM)$/i);
  if (!match) return { hour: 12, minute: 0 };

  let hour = Number(match[1]) % 12;
  const minute = Number(match[2]);
  if (match[3].toUpperCase() === "PM") hour += 12;

  return { hour, minute };
};

const slotSortValue = (rawSlot: string) => {
  const { hour, minute } = parseSlotTime(rawSlot);
  return hour * 60 + minute;
};

const formatSectionDate = (dateKey: string, useFriendlyLabel: boolean) => {
  const today = todayKey();
  const tomorrow = addDaysKey(today, 1);

  if (useFriendlyLabel && dateKey === today) return "Today";
  if (useFriendlyLabel && dateKey === tomorrow) return "Tomorrow";

  const date = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
};

const sortUpcomingBookings = (a: UnifiedBooking, b: UnifiedBooking) => {
  const dateCompare = toDateKey(a.date).localeCompare(toDateKey(b.date));
  if (dateCompare !== 0) return dateCompare;
  return slotSortValue(a.slot) - slotSortValue(b.slot);
};

const sortPastBookings = (a: UnifiedBooking, b: UnifiedBooking) => {
  const dateCompare = toDateKey(b.date).localeCompare(toDateKey(a.date));
  if (dateCompare !== 0) return dateCompare;
  return slotSortValue(a.slot) - slotSortValue(b.slot);
};

const groupBookingsByDate = (rows: UnifiedBooking[], useFriendlyLabel: boolean) => {
  return rows.reduce<BookingSection[]>((sections, booking) => {
    const key = toDateKey(booking.date);
    const last = sections[sections.length - 1];

    if (!last || last.key !== key) {
      sections.push({
        key,
        title: formatSectionDate(key, useFriendlyLabel),
        bookings: [booking],
      });
      return sections;
    }

    last.bookings.push(booking);
    return sections;
  }, []);
};

const normalizeStatus = (value: string) => String(value || "").trim().toLowerCase();

const normalizeOutcome = (value: string) => String(value || "").trim().toLowerCase();

const isCancelledLike = (status: string, outcome: string) => {
  const combined = `${status} ${outcome}`;
  return (
    combined.includes("cancel") ||
    combined.includes("no_show") ||
    combined.includes("no show")
  );
};

const isCompletedLike = (status: string, outcome: string) => {
  const combined = `${status} ${outcome}`;
  return combined.includes("completed") || combined.includes("consulted");
};

const matchesStatusFilter = (booking: UnifiedBooking, status: StatusFilter) => {
  if (status === "all") return true;
  const normalized = normalizeStatus(booking.status);
  const outcome = normalizeOutcome(booking.outcome);

  if (status === "upcoming") {
    return (
      isUpcoming(booking.date) &&
      !isCompletedLike(normalized, outcome) &&
      !isCancelledLike(normalized, outcome)
    );
  }

  if (status === "completed") {
    return isCompletedLike(normalized, outcome);
  }

  return isCancelledLike(normalized, outcome);
};

const matchesTypeFilter = (booking: UnifiedBooking, type: TypeFilter) => {
  if (type === "all") return true;
  const normalized = String(booking.mode || "").toLowerCase();
  if (type === "video") return normalized.includes("video");
  if (type === "clinic") return normalized.includes("clinic");
  return (
    normalized.includes("in-person") ||
    normalized.includes("in person") ||
    normalized.includes("at-home") ||
    normalized.includes("at home") ||
    normalized.includes("home care")
  );
};

const matchesCarePackageFilter = (booking: UnifiedBooking, carePackage: CarePackageFilter) => {
  if (carePackage === "all") return true;
  const normalized = String(booking.mode || "").toLowerCase();
  const packageValue = String(booking.detail || "").toLowerCase();
  const isPackageMatch =
    packageValue.includes(carePackage.toLowerCase()) ||
    normalized.includes(carePackage.toLowerCase());
  return isPackageMatch;
};

const mapDoctorRow = (b: DoctorBooking): UnifiedBooking => ({
  id: `d-${b.id}`,
  rawId: Number(b.id),
  patientName: b.patient_name,
  patientPhone: b.patient_phone,
  patientEmail: b.patient_email,
  date: b.date,
  slot: b.slot,
  mode: b.mode,
  status: b.status,
  detail: b.symptoms || "No symptoms noted",
  outcome: b.outcome || "",
  outcomeNote: b.outcome_note || "",
  outcomeMarkedBy: b.outcome_marked_by || "",
  doctorNote: b.doctor_note || "",
  doctorMediaUrl: b.doctor_media_url || "",
  doctorMediaName: b.doctor_media_name || "",
  rescheduleNotice: b.reschedule_notice || "",
  isDoctorBooking: true,
});

const statusAccent = (label: string) => {
  const normalized = normalizeStatus(label);
  if (normalized.includes("completed") || normalized.includes("consulted")) {
    return { bg: colors.successSoft, fg: colors.successDark };
  }
  if (normalized.includes("cancel")) {
    return { bg: "#FEF2F2", fg: "#B91C1C" };
  }
  return { bg: "#EAF0FF", fg: colors.primary };
};

const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("") || "P";

const AUTO_APPLY_SCROLL_Y = 760;

const sameAdvancedFilters = (a: AdvancedFilterState, b: AdvancedFilterState) =>
  a.status === b.status &&
  a.type === b.type &&
  a.carePackage === b.carePackage &&
  a.dateFrom === b.dateFrom &&
  a.dateTo === b.dateTo;

const ProviderBookingsScreen = () => {
  const { session } = useSession();
  const layout = useResponsive();
  const route = useRoute<any>();
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [doctorRows, setDoctorRows] = useState<DoctorBooking[]>([]);
  const [careRows, setCareRows] = useState<CareBooking[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [appliedFilters, setAppliedFilters] = useState<AdvancedFilterState>(EMPTY_ADVANCED_FILTERS);
  const [draftFilters, setDraftFilters] = useState<AdvancedFilterState>(EMPTY_ADVANCED_FILTERS);
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickerDate, setPickerDate] = useState<Date>(new Date());
  const [pickerTarget, setPickerTarget] = useState<"single" | "from" | "to">("single");

  const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const webSingleDateRef = useRef<HTMLInputElement | null>(null);
  const webFromDateRef = useRef<HTMLInputElement | null>(null);
  const webToDateRef = useRef<HTMLInputElement | null>(null);

  const isDoctor = session?.role === "doctor";
  const providerId = session && session.role !== "patient" ? session.id : "";
  const providerToken = session && session.role !== "patient" ? session.accessToken : "";
  const highlightBookingId = route?.params?.highlightBookingId as number | undefined;

  useEffect(() => {
    if (typeof highlightBookingId === "number") {
      setFilter("all");
      setExpandedId(`d-${highlightBookingId}`);
    }
  }, [highlightBookingId]);

  useFocusEffect(
    useCallback(() => {
      if (session?.role === "doctor") {
        setFilter("all");
      }
    }, [session?.role])
  );

  const load = useCallback(async () => {
    if (!providerId || !session || session.role === "patient") return;
    setError("");
    try {
      if (session.role === "doctor") {
        setDoctorRows(await getDoctorBookings(providerId, providerToken));
        setCareRows([]);
      } else {
        setCareRows(await getCareBookings(providerId, providerToken));
        setDoctorRows([]);
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to load bookings");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [providerId, providerToken, session]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load])
  );

  const bookings: UnifiedBooking[] = useMemo(() => {
    if (isDoctor) {
      return doctorRows.map(mapDoctorRow);
    }
    return careRows.map((b) => ({
      id: `c-${b.id}`,
      rawId: b.id,
      patientName: b.patient_name,
      patientPhone: b.patient_phone,
      patientEmail: b.patient_email,
      date: b.date,
      slot: b.slot,
      mode: `${b.mode} · ${b.care_package}`,
      status: b.status,
      detail: b.care_needs || "Care needs not specified",
      extra: [b.patient_age ? `Age ${b.patient_age}` : "", b.patient_notes, b.patient_address]
        .filter(Boolean)
        .join(" · "),
      outcome: "",
      outcomeNote: "",
      outcomeMarkedBy: "",
      doctorNote: "",
      doctorMediaUrl: "",
      doctorMediaName: "",
      rescheduleNotice: "",
      isDoctorBooking: false,
    }));
  }, [isDoctor, doctorRows, careRows]);

  const hasAdvancedFilters = useMemo(() => {
    return (
      appliedFilters.status !== "all" ||
      appliedFilters.type !== "all" ||
      appliedFilters.carePackage !== "all" ||
      !!appliedFilters.dateFrom ||
      !!appliedFilters.dateTo
    );
  }, [appliedFilters]);

  const hasPendingDraftFilters = useMemo(
    () => !sameAdvancedFilters(draftFilters, appliedFilters),
    [draftFilters, appliedFilters]
  );

  const filtered = useMemo(() => {
    const queryWords = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const dateKey = dateFilter.trim();
    const dateFrom = appliedFilters.dateFrom.trim();
    const dateTo = appliedFilters.dateTo.trim();

    return bookings.filter((b) => {
      const up = isUpcoming(b.date);
      if (filter === "upcoming" && !up) return false;
      if (filter === "past" && up) return false;

      if (dateKey && toDateKey(b.date) !== dateKey) return false;
      if (dateFrom && toDateKey(b.date) < dateFrom) return false;
      if (dateTo && toDateKey(b.date) > dateTo) return false;

      if (queryWords.length) {
        const haystack = [
          b.patientName,
          b.patientPhone,
          b.patientEmail,
          b.date,
          b.slot,
          b.mode,
          b.detail,
          b.extra,
          b.status,
          b.outcome,
          b.outcomeNote,
          b.doctorNote,
          b.rescheduleNotice,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        // Every word in the query must appear somewhere (in any order)
        if (!queryWords.every((word) => haystack.includes(word))) return false;
      }

      if (!matchesStatusFilter(b, appliedFilters.status)) return false;
      if (!matchesTypeFilter(b, appliedFilters.type)) return false;
      if (!isDoctor && !matchesCarePackageFilter(b, appliedFilters.carePackage)) return false;

      return true;
    });
  }, [bookings, filter, appliedFilters, searchQuery, dateFilter, isDoctor]);

  const upcomingSections = useMemo(() => {
    const rows = filtered
      .filter((booking) => isUpcoming(booking.date))
      .sort(sortUpcomingBookings);
    return groupBookingsByDate(rows, true);
  }, [filtered]);

  const pastSections = useMemo(() => {
    const rows = filtered
      .filter((booking) => !isUpcoming(booking.date))
      .sort(sortPastBookings);
    return groupBookingsByDate(rows, false);
  }, [filtered]);

  const applyDoctorUpdate = (updated: Awaited<ReturnType<typeof updateBooking>>) => {
    setDoctorRows((prev) =>
      prev.map((row) =>
        Number(row.id) === Number(updated.id)
          ? {
              ...row,
              ...updated,
              id: updated.id,
            }
          : row
      )
    );
    setNoteDrafts((prev) => ({
      ...prev,
      [updated.id]: updated.doctor_note || "",
    }));
  };

  const markOutcome = async (bookingId: number, outcome: VisitOutcome) => {
    setSavingId(bookingId);
    try {
      const updated = await updateBooking(bookingId, {
        outcome,
        marked_by: "doctor",
      }, { accessToken: providerToken });
      applyDoctorUpdate(updated);
      notifyUser("Saved", "Visit cancelled. Visible on patient side too.");
    } catch (e: any) {
      notifyUser("Update failed", e?.message ?? "Try again");
    } finally {
      setSavingId(null);
    }
  };

  const saveNote = async (bookingId: number) => {
    const note = (noteDrafts[bookingId] ?? "").trim();
    if (!note) {
      notifyUser("Empty note", "Write a description before saving.");
      return;
    }
    setSavingId(bookingId);
    try {
      const updated = await updateBooking(bookingId, {
        doctor_note: note,
        outcome: "completed",
        marked_by: "doctor",
      }, { accessToken: providerToken });
      applyDoctorUpdate(updated);
      notifyUser("Saved as Consulted", "Note saved and visit marked Consulted.");
    } catch (e: any) {
      notifyUser("Save failed", e?.message ?? "Try again");
    } finally {
      setSavingId(null);
    }
  };

  const onPickFile = async (bookingId: number, file: File) => {
    setSavingId(bookingId);
    try {
      const uri = URL.createObjectURL(file);
      const updated = await uploadBookingMedia(bookingId, {
        uri,
        name: file.name,
        type: file.type || "application/octet-stream",
      }, { accessToken: providerToken });
      applyDoctorUpdate(updated);
      notifyUser("Uploaded", "Attachment saved and visit marked Consulted.");
    } catch (e: any) {
      notifyUser("Upload failed", e?.message ?? "Try again");
    } finally {
      setSavingId(null);
    }
  };

  const callPatient = (phone: string) => {
    if (!phone) {
      Alert.alert("No phone", "Patient phone not available");
      return;
    }
    Linking.openURL(`tel:${phone}`);
  };

  const messagePatient = (phone: string) => {
    if (!phone) {
      Alert.alert("No phone", "Patient phone not available");
      return;
    }
    const digits = phone.replace(/\D/g, "");
    const wa = `https://wa.me/91${digits.replace(/^91/, "")}`;
    Linking.openURL(wa);
  };

  const openDatePicker = (target: "single" | "from" | "to" = "single") => {
    const current =
      target === "from"
        ? draftFilters.dateFrom
        : target === "to"
          ? draftFilters.dateTo
          : dateFilter;
    setPickerTarget(target);

    // Web: skip the intermediate "select then calendar" step and open the
    // native browser calendar directly on the hidden input for this field.
    if (Platform.OS === "web") {
      const ref =
        target === "from" ? webFromDateRef : target === "to" ? webToDateRef : webSingleDateRef;
      const el = ref.current as any;
      if (el && typeof el.showPicker === "function") {
        try {
          el.showPicker();
          return;
        } catch {
          // fall through to focus-based fallback below
        }
      }
      el?.focus?.();
      return;
    }

    setPickerDate(parseDateKey(current) ?? new Date());
    setShowDatePicker(true);
  };

  const onPickerChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (!selected) return;
    setPickerDate(selected);
  };

  const applyPickedDate = () => {
    const key = toLocalDateKey(pickerDate);
    if (pickerTarget === "from") {
      setDraftFilters((prev) => ({ ...prev, dateFrom: key }));
    } else if (pickerTarget === "to") {
      setDraftFilters((prev) => ({ ...prev, dateTo: key }));
    } else {
      setDateFilter(key);
    }
    setShowDatePicker(false);
  };

  const renderBookingCard = (b: UnifiedBooking) => {
    const expanded = expandedId === b.id;
    const upcoming = isUpcoming(b.date);
    const effective = displayOutcome({
      outcome: b.outcome,
      doctorNote: b.doctorNote,
      doctorMediaUrl: b.doctorMediaUrl,
      isUpcoming: upcoming,
    });
    const locked = isVisitLocked({
      outcome: b.outcome,
      doctorNote: b.doctorNote,
      doctorMediaUrl: b.doctorMediaUrl,
      isUpcoming: upcoming,
    });
    const missed = isMissedVisit(effective);
    const status = visitStatus({
      outcome: b.outcome,
      doctorNote: b.doctorNote,
      doctorMediaUrl: b.doctorMediaUrl,
      markedBy: b.outcomeMarkedBy,
      isUpcoming: upcoming,
    });
    const accent = statusAccent(status.label);

    return (
      <View key={b.id} style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.patientAvatar}>
            <Text style={styles.patientInitials}>{initials(b.patientName)}</Text>
          </View>

          <View style={styles.cardMain}>
            <View style={styles.cardTitleRow}>
              <Text style={styles.patientName}>{b.patientName}</Text>
              <View style={styles.quickContactRow}>
                <Pressable
                  style={styles.iconBtn}
                  onPress={() => callPatient(b.patientPhone)}
                  accessibilityLabel="Call patient"
                >
                  <MaterialCommunityIcons name="phone" size={16} color={colors.primary} />
                </Pressable>

                <Pressable
                  style={styles.iconBtn}
                  onPress={() => messagePatient(b.patientPhone)}
                  accessibilityLabel="Message patient"
                >
                  <MaterialCommunityIcons name="message-text-outline" size={16} color={colors.primary} />
                </Pressable>

                <View style={[styles.statusPill, { backgroundColor: accent.bg }]}>
                  <Text style={[styles.statusText, { color: accent.fg }]}>{status.label}</Text>
                </View>
              </View>
            </View>

            <View style={styles.statusMetaRow}>
              <Text style={styles.meta}>{`${formatDate(b.date)} • ${b.slot}`}</Text>
            </View>

            <Text style={styles.modeText} numberOfLines={1}>{b.mode}</Text>
            <Text style={styles.detailText} numberOfLines={2}>{b.detail}</Text>
          </View>
        </View>

        {!!b.extra && <Text style={styles.extraText}>{b.extra}</Text>}
        {!!b.doctorNote && <Text style={styles.notePreview}>Note: {b.doctorNote}</Text>}

        {!!b.doctorMediaUrl && (
          <Pressable onPress={() => Linking.openURL(mediaAbsoluteUrl(b.doctorMediaUrl))}>
            <Text style={styles.mediaLink}>Attachment: {b.doctorMediaName || "Open file"}</Text>
          </Pressable>
        )}

        {!!b.rescheduleNotice && (
          <View style={styles.rescheduleBanner}>
            <MaterialCommunityIcons name="calendar-alert" size={16} color="#B45309" />
            <View style={{ flex: 1 }}>
              <Text style={styles.rescheduleTitle}>Patient rescheduled</Text>
              <Text style={styles.rescheduleText}>{b.rescheduleNotice}</Text>
            </View>
            <Pressable
              onPress={async () => {
                try {
                  const updated = await updateBooking(b.rawId, {
                    reschedule_notice: "",
                  }, { accessToken: providerToken });
                  applyDoctorUpdate(updated);
                } catch (e: any) {
                  notifyUser("Update failed", e?.message ?? "Try again");
                }
              }}
              hitSlop={8}
            >
              <Text style={styles.rescheduleDismiss}>Got it</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.cardActionsRow}>
          <Pressable
            style={styles.viewButton}
            onPress={() => setExpandedId(expanded ? null : b.id)}
          >
            <Text style={styles.viewButtonText}>{expanded ? "Hide" : "View"}</Text>
            <MaterialCommunityIcons
              name={expanded ? "chevron-up" : "arrow-right"}
              size={16}
              color={colors.primary}
            />
          </Pressable>
        </View>

        {b.isDoctorBooking && expanded && (
          <View style={styles.actionsBox}>
            {locked ? (
              <View style={styles.lockedBox}>
                <MaterialCommunityIcons name="lock-outline" size={18} color={colors.textMuted} />
                <Text style={styles.lockedText}>
                  {missed ? `${status.label} - no reports found.` : "Consulted - actions locked."}
                </Text>
              </View>
            ) : (
              <>
                <Pressable
                  style={styles.cancelBtn}
                  disabled={savingId === b.rawId}
                  onPress={() => markOutcome(b.rawId, DOCTOR_CANCEL_OPTION.value)}
                >
                  <Text style={styles.cancelBtnText}>Cancel Appointment</Text>
                </Pressable>

                <Text style={[styles.actionsLabel, { marginTop: 12 }]}>Description</Text>
                <TextInput
                  style={styles.noteInput}
                  multiline
                  placeholder="Write visit summary, advice, or remarks..."
                  placeholderTextColor={colors.gray}
                  value={noteDrafts[b.rawId] ?? b.doctorNote ?? ""}
                  onChangeText={(t) =>
                    setNoteDrafts((prev) => ({
                      ...prev,
                      [b.rawId]: t,
                    }))
                  }
                />
                <Pressable
                  style={styles.primaryBtn}
                  disabled={savingId === b.rawId}
                  onPress={() => saveNote(b.rawId)}
                >
                  <Text style={styles.primaryBtnText}>Save Description</Text>
                </Pressable>

                <Text style={[styles.actionsLabel, { marginTop: 12 }]}>Camera / File Upload</Text>
                <View style={styles.uploadRow}>
                  {Platform.OS === "web" ? (
                    <input
                      ref={(el: HTMLInputElement | null) => {
                        fileInputRefs.current[b.rawId] = el;
                      }}
                      type="file"
                      accept="image/*,application/pdf"
                      capture="environment"
                      style={{ display: "none" }}
                      onChange={(e: any) => {
                        const file = e?.target?.files?.[0];
                        if (file) onPickFile(b.rawId, file);
                        e.target.value = "";
                      }}
                    />
                  ) : null}
                  <Pressable
                    style={styles.secondaryBtn}
                    disabled={savingId === b.rawId}
                    onPress={() => {
                      if (Platform.OS === "web") {
                        fileInputRefs.current[b.rawId]?.click();
                      } else {
                        notifyUser("Upload", "Open this screen on web to upload photos/PDFs.");
                      }
                    }}
                  >
                    <MaterialCommunityIcons name="camera-plus-outline" size={18} color={colors.primary} />
                    <Text style={styles.secondaryBtnText}>Camera / Upload</Text>
                  </Pressable>
                </View>
              </>
            )}
            {savingId === b.rawId && (
              <ActivityIndicator color={colors.primary} style={{ marginTop: 10 }} />
            )}
          </View>
        )}
      </View>
    );
  };

  if (!session || session.role === "patient") {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.error}>Provider session required</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {isDoctor && layout.isMdUp ? (
        <View
          style={[
            styles.heroOuterDesktop,
            { paddingHorizontal: layout.pad, maxWidth: layout.maxWidth, alignSelf: "center", width: "100%" },
          ]}
        >
          <Surface style={styles.heroDesktop} elevation={0}>
            <View style={styles.heroGlowDesktop} />
            <View style={styles.heroGlowSoftDesktop} />
            <Text style={styles.pageTitleDesktop}>Appointments</Text>
            <Text style={styles.pageSubtitleDesktop}>Manage your upcoming and past appointments</Text>
          </Surface>
        </View>
      ) : (
        <View
          style={[
            styles.headBlock,
            layout.isMdUp && {
              paddingHorizontal: layout.pad,
              maxWidth: layout.maxWidth,
              alignSelf: "center",
              width: "100%",
            },
          ]}
        >
          <Text style={styles.pageTitle}>Appointments</Text>
          <Text style={styles.pageSubtitle}>Manage your upcoming and past appointments</Text>
        </View>
      )}

      <View
        style={[
          styles.filterBarRow,
          layout.isMdUp && {
            paddingHorizontal: layout.pad,
            maxWidth: layout.maxWidth,
            alignSelf: "center",
            width: "100%",
          },
        ]}
      >
        <View style={styles.tabsTopRow}>
          <View style={styles.tabsRow}>
            {(["upcoming", "past", "all"] as Filter[]).map((f) => {
              const active = filter === f;
              return (
                <Pressable
                  key={f}
                  onPress={() => setFilter(f)}
                  style={[styles.tabButton, active && styles.tabButtonActive]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {f === "upcoming" ? "Upcoming" : f === "past" ? "Past" : "All"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            onPress={() => {
              setDraftFilters(appliedFilters);
              setFilterModalVisible(true);
            }}
            style={[styles.funnelButton, hasAdvancedFilters && styles.funnelButtonActive]}
            accessibilityLabel="Open filters"
          >
            <MaterialCommunityIcons
              name="filter-variant"
              size={18}
              color={hasAdvancedFilters ? colors.primary : "#5D6B82"}
            />
          </Pressable>
        </View>

        <View style={styles.searchDateRow}>
          <View style={styles.inlineSearchWrap}>
            <MaterialCommunityIcons name="magnify" size={18} color="#6C7D97" />
            <TextInput
              style={styles.inlineSearchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search anything (name, symptom, mode...)"
              placeholderTextColor={colors.gray}
            />
          </View>

          <View style={styles.inlineDateWrap}>
            <Pressable style={styles.inlineDatePress} onPress={() => openDatePicker("single")}>
              <MaterialCommunityIcons name="calendar-outline" size={16} color="#6C7D97" />
              <Text style={[styles.inlineDateText, !dateFilter && styles.inlineDatePlaceholder]}>
                {dateFilter || "Pick date"}
              </Text>
            </Pressable>
            {!!dateFilter && (
              <Pressable
                onPress={() => setDateFilter("")}
                hitSlop={8}
                accessibilityLabel="Clear date filter"
              >
                <MaterialCommunityIcons name="close-circle" size={16} color="#93A4BF" />
              </Pressable>
            )}
            {Platform.OS === "web" && (
              <input
                ref={(el: any) => (webSingleDateRef.current = el)}
                type="date"
                value={dateFilter}
                onChange={(e: any) => setDateFilter(e?.target?.value || "")}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  opacity: 0,
                  pointerEvents: "none",
                  border: "none",
                }}
              />
            )}
          </View>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.list,
            layout.isMdUp && {
              paddingHorizontal: layout.pad,
              maxWidth: layout.maxWidth,
              alignSelf: "center",
              width: "100%",
            },
          ]}
          onScroll={(e) => {
            if (!hasPendingDraftFilters) return;
            if (e.nativeEvent.contentOffset.y < AUTO_APPLY_SCROLL_Y) return;
            setAppliedFilters(draftFilters);
          }}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {!!error && <Text style={styles.error}>{error}</Text>}

          {!filtered.length && !error && (
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons name="calendar-blank-outline" size={34} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No matching appointments</Text>
              <Text style={styles.emptySub}>Adjust filters or switch tab to view more records.</Text>
            </View>
          )}

          {filter !== "past" && upcomingSections.map((section) => (
            <View key={section.key} style={styles.sectionBlock}>
              <Text style={styles.sectionHeading}>{section.title}</Text>
              {section.bookings.map(renderBookingCard)}
            </View>
          ))}

          {(filter === "past" || filter === "all") && pastSections.length > 0 && (
            <Text style={styles.sectionGroupHeading}>Past Appointments</Text>
          )}

          {filter !== "upcoming" && pastSections.map((section) => (
            <View key={section.key} style={styles.sectionBlock}>
              <Text style={styles.sectionHeading}>{section.title}</Text>
              {section.bookings.map(renderBookingCard)}
            </View>
          ))}
        </ScrollView>
      )}

      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setFilterModalVisible(false)} />
        <View style={styles.sheetWrap}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>FILTER APPOINTMENTS</Text>

          <Text style={styles.sheetLabel}>Status</Text>
          <View style={styles.sheetChipRow}>
            {(["upcoming", "completed", "cancelled"] as StatusFilter[]).map((status) => {
              const active = draftFilters.status === status;
              return (
                <Pressable
                  key={status}
                  onPress={() =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      status: prev.status === status ? "all" : status,
                    }))
                  }
                  style={[styles.sheetChip, active && styles.sheetChipActive]}
                >
                  <Text style={[styles.sheetChipText, active && styles.sheetChipTextActive]}>
                    {status === "upcoming"
                      ? "Upcoming"
                      : status === "completed"
                        ? "Completed"
                        : "Cancelled"}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {!isDoctor ? (
            <>
              <Text style={styles.sheetLabel}>Care package</Text>
              <View style={styles.sheetChipRow}>
                {([
                  { key: "all", label: "All" },
                  { key: "Single visit", label: "Single" },
                  { key: "Weekly", label: "Weekly" },
                  { key: "Monthly", label: "Monthly" },
                  { key: "Lifetime", label: "Lifetime" },
                ] as Array<{ key: CarePackageFilter; label: string }>).map((item) => {
                  const active = draftFilters.carePackage === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() =>
                        setDraftFilters((prev) => ({
                          ...prev,
                          carePackage: prev.carePackage === item.key ? "all" : item.key,
                        }))
                      }
                      style={[styles.sheetChip, active && styles.sheetChipActive]}
                    >
                      <Text style={[styles.sheetChipText, active && styles.sheetChipTextActive]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : (
            <>
              <Text style={styles.sheetLabel}>Consultation type</Text>
              <View style={styles.sheetChipRow}>
                {([
                  { key: "video", label: "Video" },
                  { key: "inperson", label: "In-person" },
                  { key: "clinic", label: "Clinic" },
                ] as Array<{ key: TypeFilter; label: string }>).map((item) => {
                  const active = draftFilters.type === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() =>
                        setDraftFilters((prev) => ({
                          ...prev,
                          type: prev.type === item.key ? "all" : item.key,
                        }))
                      }
                      style={[styles.sheetChip, active && styles.sheetChipActive]}
                    >
                      <Text style={[styles.sheetChipText, active && styles.sheetChipTextActive]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <Text style={styles.sheetLabel}>Date range</Text>
          <View style={styles.rangeRow}>
            <View style={[styles.rangeDateBox, styles.rangeInput]}>
              <Pressable style={styles.inlineDatePress} onPress={() => openDatePicker("from")}>
                <MaterialCommunityIcons name="calendar-outline" size={16} color="#6C7D97" />
                <Text
                  style={[
                    styles.inlineDateText,
                    !draftFilters.dateFrom && styles.inlineDatePlaceholder,
                  ]}
                >
                  {draftFilters.dateFrom || "From date"}
                </Text>
              </Pressable>
              {!!draftFilters.dateFrom && (
                <Pressable
                  onPress={() => setDraftFilters((prev) => ({ ...prev, dateFrom: "" }))}
                  hitSlop={8}
                  accessibilityLabel="Clear from date"
                >
                  <MaterialCommunityIcons name="close-circle" size={16} color="#93A4BF" />
                </Pressable>
              )}
              {Platform.OS === "web" && (
                <input
                  ref={(el: any) => (webFromDateRef.current = el)}
                  type="date"
                  value={draftFilters.dateFrom}
                  onChange={(e: any) =>
                    setDraftFilters((prev) => ({ ...prev, dateFrom: e?.target?.value || "" }))
                  }
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    opacity: 0,
                    pointerEvents: "none",
                    border: "none",
                  }}
                />
              )}
            </View>

            <View style={[styles.rangeDateBox, styles.rangeInput]}>
              <Pressable style={styles.inlineDatePress} onPress={() => openDatePicker("to")}>
                <MaterialCommunityIcons name="calendar-outline" size={16} color="#6C7D97" />
                <Text
                  style={[
                    styles.inlineDateText,
                    !draftFilters.dateTo && styles.inlineDatePlaceholder,
                  ]}
                >
                  {draftFilters.dateTo || "To date"}
                </Text>
              </Pressable>
              {!!draftFilters.dateTo && (
                <Pressable
                  onPress={() => setDraftFilters((prev) => ({ ...prev, dateTo: "" }))}
                  hitSlop={8}
                  accessibilityLabel="Clear to date"
                >
                  <MaterialCommunityIcons name="close-circle" size={16} color="#93A4BF" />
                </Pressable>
              )}
              {Platform.OS === "web" && (
                <input
                  ref={(el: any) => (webToDateRef.current = el)}
                  type="date"
                  value={draftFilters.dateTo}
                  onChange={(e: any) =>
                    setDraftFilters((prev) => ({ ...prev, dateTo: e?.target?.value || "" }))
                  }
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    opacity: 0,
                    pointerEvents: "none",
                    border: "none",
                  }}
                />
              )}
            </View>
          </View>

          <View style={styles.sheetActionsRow}>
            <Pressable
              style={styles.clearBtn}
              onPress={() => {
                setDraftFilters(EMPTY_ADVANCED_FILTERS);
                setAppliedFilters(EMPTY_ADVANCED_FILTERS);
                setSearchQuery("");
                setDateFilter("");
                setFilterModalVisible(false);
              }}
            >
              <Text style={styles.clearBtnText}>Clear Filters</Text>
            </Pressable>
            <Pressable
              style={styles.applyBtn}
              onPress={() => {
                setAppliedFilters(draftFilters);
                setFilterModalVisible(false);
              }}
            >
              <Text style={styles.applyBtnText}>Apply Filters</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showDatePicker && Platform.OS !== "web"}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDatePicker(false)}
      >
        <Pressable style={styles.datePickerBackdrop} onPress={() => setShowDatePicker(false)} />
        <View style={styles.datePickerWrap}>
          <Text style={styles.datePickerTitle}>
            {pickerTarget === "from" ? "From Date" : pickerTarget === "to" ? "To Date" : "Select Date"}
          </Text>
          <DateTimePicker
            value={pickerDate}
            mode="date"
            display={Platform.OS === "ios" ? "inline" : "default"}
            onChange={onPickerChange}
          />
          <View style={styles.datePickerActionsRow}>
            <Pressable
              style={styles.dateCancelBtn}
              onPress={() => setShowDatePicker(false)}
            >
              <Text style={styles.dateCancelText}>Cancel</Text>
            </Pressable>
            <Pressable style={styles.dateApplyBtn} onPress={applyPickedDate}>
              <Text style={styles.dateApplyText}>Apply</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <FloatingCallFab mode="support" stackIndex={0} />
    </SafeAreaView>
  );
};

export default ProviderBookingsScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F8FC",
  },
  headBlock: {
    paddingHorizontal: 18,
    marginTop: 8,
    marginBottom: 10,
  },
  pageTitle: {
    color: "#0F1D39",
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    color: "#66758E",
    marginTop: 3,
    fontSize: 13,
  },
  heroOuterDesktop: {
    marginTop: 8,
    marginBottom: 14,
  },
  heroDesktop: {
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    paddingHorizontal: 24,
    paddingVertical: 26,
    overflow: "hidden",
  },
  heroGlowDesktop: {
    position: "absolute",
    right: -46,
    top: -46,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: colors.glow,
  },
  heroGlowSoftDesktop: {
    position: "absolute",
    left: -50,
    bottom: -50,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.glowSoft,
  },
  pageTitleDesktop: {
    color: colors.onDark,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  pageSubtitleDesktop: {
    color: colors.onDarkMuted,
    marginTop: 4,
    fontSize: 13,
  },
  filterBarRow: {
    gap: 10,
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  tabsTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  tabsRow: {
    flexDirection: "row",
    gap: 8,
    flex: 1,
  },
  tabButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "#DFE7F5",
  },
  tabButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabText: {
    color: "#405373",
    fontWeight: "700",
    fontSize: 13,
  },
  tabTextActive: {
    color: colors.onDark,
  },
  funnelButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "#DFE7F5",
  },
  funnelButtonActive: {
    borderColor: "#BFD4FF",
    backgroundColor: "#EEF4FF",
  },
  searchDateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  inlineSearchWrap: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#DFE7F5",
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  inlineSearchInput: {
    flex: 1,
    color: "#1D2B47",
    fontSize: 13,
    paddingVertical: 0,
  },
  inlineDateWrap: {
    width: 132,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#DFE7F5",
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  inlineDatePress: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  inlineDateText: {
    flex: 1,
    color: "#1D2B47",
    fontSize: 12,
    fontWeight: "600",
  },
  inlineDatePlaceholder: {
    color: colors.gray,
    fontWeight: "500",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    padding: 18,
    paddingBottom: 162,
  },
  error: {
    color: colors.danger,
    marginBottom: 10,
  },
  emptyBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    marginTop: 10,
    color: "#1B2A49",
    fontWeight: "700",
    fontSize: 16,
  },
  emptySub: {
    marginTop: 6,
    color: "#73839E",
    textAlign: "center",
    fontSize: 13,
  },
  sectionGroupHeading: {
    marginTop: 4,
    marginBottom: 8,
    color: "#1B2A49",
    fontSize: 16,
    fontWeight: "800",
  },
  sectionBlock: {
    marginBottom: 8,
  },
  sectionHeading: {
    marginTop: 4,
    marginBottom: 8,
    paddingHorizontal: 2,
    color: "#66758E",
    fontSize: 13,
    fontWeight: "700",
    textTransform: "none",
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E1E9F8",
    marginBottom: 10,
    shadowColor: "#2A497C",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  cardMain: {
    flex: 1,
    minWidth: 0,
  },
  cardTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  quickContactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 1,
  },
  statusMetaRow: {
    marginTop: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 8,
  },
  patientAvatar: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  patientInitials: {
    color: colors.primary,
    fontWeight: "800",
    fontSize: 12,
  },
  patientName: {
    color: "#122447",
    fontWeight: "800",
    fontSize: 15,
    flex: 1,
  },
  meta: {
    color: "#62738F",
    fontSize: 12,
    flex: 1,
  },
  modeText: {
    color: "#1F365D",
    fontSize: 13,
    marginTop: 3,
    fontWeight: "600",
  },
  detailText: {
    color: "#6C7D97",
    fontSize: 12,
    marginTop: 3,
    lineHeight: 16,
  },
  extraText: {
    color: "#72839E",
    fontSize: 12,
    marginTop: 4,
  },
  statusPill: {
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 5,
    maxWidth: 124,
  },
  statusText: {
    fontWeight: "700",
    fontSize: 11,
  },
  cardActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 11,
    justifyContent: "flex-end",
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  viewButton: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#EEF3FF",
  },
  viewButtonText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 13,
  },
  notePreview: {
    marginTop: 6,
    fontSize: 12,
    color: "#5D6E89",
  },
  mediaLink: {
    marginTop: 6,
    fontSize: 12,
    color: colors.primary,
    fontWeight: "600",
  },
  rescheduleBanner: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 10,
    padding: 10,
  },
  rescheduleTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#B45309",
  },
  rescheduleText: {
    marginTop: 2,
    fontSize: 12,
    color: "#92400E",
    lineHeight: 16,
  },
  rescheduleDismiss: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  actionsBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#E8EEF9",
  },
  lockedBox: {
    marginTop: 8,
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    backgroundColor: "#F3F6FB",
    borderRadius: 10,
    padding: 12,
  },
  lockedText: {
    flex: 1,
    fontSize: 12,
    color: "#6D7A90",
    lineHeight: 17,
  },
  cancelBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: "#FEE2E2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  cancelBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#B91C1C",
  },
  actionsLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 8,
  },
  noteInput: {
    minHeight: 80,
    borderWidth: 1,
    borderColor: "#DDE6F5",
    borderRadius: 10,
    padding: 10,
    textAlignVertical: "top",
    color: colors.text,
    backgroundColor: colors.white,
    fontSize: 13,
  },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  primaryBtnText: {
    color: colors.onDark,
    fontWeight: "700",
    fontSize: 13,
  },
  uploadRow: {
    flexDirection: "row",
    gap: 8,
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.primarySoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  secondaryBtnText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 13,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.38)",
  },
  sheetWrap: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    borderTopWidth: 1,
    borderColor: "#E2EAF8",
  },
  sheetHandle: {
    width: 46,
    height: 5,
    borderRadius: 4,
    backgroundColor: "#D7E1F1",
    alignSelf: "center",
    marginBottom: 10,
  },
  sheetTitle: {
    color: "#0F1D39",
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 12,
  },
  sheetLabel: {
    color: "#5E6D86",
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
    marginTop: 8,
  },
  sheetInput: {
    borderWidth: 1,
    borderColor: "#DDE6F5",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#1D2B47",
    backgroundColor: "#FAFCFF",
    fontSize: 13,
  },
  rangeRow: {
    flexDirection: "row",
    gap: 10,
  },
  rangeInput: {
    flex: 1,
  },
  rangeDateBox: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#DDE6F5",
    backgroundColor: "#FAFCFF",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sheetChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  sheetChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: "#DDE6F5",
    backgroundColor: "#F8FAFE",
  },
  sheetChipActive: {
    borderColor: colors.primary,
    backgroundColor: "#EAF1FF",
  },
  sheetChipText: {
    color: "#42536F",
    fontSize: 12,
    fontWeight: "700",
  },
  sheetChipTextActive: {
    color: colors.primary,
  },
  sheetActionsRow: {
    flexDirection: "row",
    marginTop: 18,
    gap: 10,
  },
  clearBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#D6E1F3",
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
    backgroundColor: "#F8FAFE",
  },
  clearBtnText: {
    color: "#4C5D78",
    fontWeight: "700",
    fontSize: 13,
  },
  applyBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
    backgroundColor: colors.primary,
  },
  applyBtnText: {
    color: colors.onDark,
    fontWeight: "700",
    fontSize: 13,
  },
  datePickerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.3)",
  },
  datePickerWrap: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
    borderTopWidth: 1,
    borderColor: "#E2EAF8",
  },
  datePickerTitle: {
    color: "#0F1D39",
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 8,
  },
  datePickerActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  dateCancelBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#D6E1F3",
    backgroundColor: "#F8FAFE",
    alignItems: "center",
    paddingVertical: 11,
  },
  dateCancelText: {
    color: "#4C5D78",
    fontWeight: "700",
    fontSize: 13,
  },
  dateApplyBtn: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    paddingVertical: 11,
  },
  dateApplyText: {
    color: colors.onDark,
    fontWeight: "700",
    fontSize: 13,
  },
});