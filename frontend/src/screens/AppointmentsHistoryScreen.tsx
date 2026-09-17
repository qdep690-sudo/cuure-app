import React, { useCallback, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import AppointmentsTimeline, {
  type AppointmentTimelineItem,
} from "../components/appointments/AppointmentsTimeline";
import { getPatientBookings, type PatientBooking } from "../services/bookingApi";
import { getNurseBookings, type NurseBooking } from "../services/nurseApi";
import { prescriptionApi, type Prescription } from "../services/api";
import { useSession } from "../context/SessionContext";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";

const toDateKey = (raw: string) => String(raw).slice(0, 10);

const formatDateLabel = (raw: string) => {
  const d = new Date(`${toDateKey(raw)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const todayKey = () => {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(
    t.getDate()
  ).padStart(2, "0")}`;
};

const normalizeDateLoose = (raw: string) => {
  // Supports "2026-04-16" and "16 Apr 2026"
  const iso = toDateKey(raw);
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
  }
  return raw.toLowerCase();
};

const matchRemarks = (booking: PatientBooking, prescriptions: Prescription[]) => {
  const bookingDate = normalizeDateLoose(booking.date);
  // Only attach prescriptions that match this appointment's doctor + date
  // (no fallback — avoids showing old Rx under upcoming visits)
  return prescriptions.filter(
    (p) =>
      p.doctor_id === booking.doctor_id &&
      normalizeDateLoose(p.date) === bookingDate
  );
};

export default function AppointmentsHistoryScreen() {
  const { session } = useSession();
  const layout = useResponsive();
  const [bookings, setBookings] = useState<PatientBooking[]>([]);
  const [nurseBookings, setNurseBookings] = useState<NurseBooking[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const phone = session?.role === "patient" ? session.phone : "";
  const accessToken = session?.role === "patient" ? session.accessToken : undefined;

  const load = useCallback(async () => {
    setError(null);
    if (!accessToken) {
      setBookings([]);
      setNurseBookings([]);
      setPrescriptions([]);
      setError("Please log in again to see your appointments.");
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const settled = await Promise.allSettled([
        getPatientBookings(accessToken),
        getNurseBookings(accessToken),
        prescriptionApi.getAll(phone ? { phone } : undefined).catch(() => [] as Prescription[]),
      ]);

      const doctorResult = settled[0];
      const nurseResult = settled[1];
      const rxResult = settled[2];

      if (doctorResult.status === "rejected" && nurseResult.status === "rejected") {
        throw doctorResult.reason instanceof Error
          ? doctorResult.reason
          : new Error("Failed to load appointments");
      }

      setBookings(doctorResult.status === "fulfilled" ? doctorResult.value : []);
      setNurseBookings(nurseResult.status === "fulfilled" ? nurseResult.value : []);
      setPrescriptions(rxResult.status === "fulfilled" ? rxResult.value : []);

      if (doctorResult.status === "rejected") {
        setError(doctorResult.reason?.message ?? "Could not load doctor appointments");
      }
    } catch (err: any) {
      setError(err?.message ?? "Failed to load appointments");
      setBookings([]);
      setNurseBookings([]);
      setPrescriptions([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [phone, accessToken]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load])
  );

  const items: AppointmentTimelineItem[] = useMemo(() => {
    const today = todayKey();
    const q = query.trim().toLowerCase();

    // Combine doctor bookings and nursing bookings
    const allItems: AppointmentTimelineItem[] = [
      ...bookings.map((b) => {
        const key = toDateKey(b.date);
        return {
          id: String(b.id),
          bookingId: b.id,
          date: key,
          dateLabel: formatDateLabel(b.date),
          slot: b.slot,
          mode: b.mode,
          status: b.status,
          doctorName: b.doctor_name,
          symptoms: b.symptoms,
          isUpcoming: key >= today,
          outcome: b.outcome,
          outcomeNote: b.outcome_note,
          outcomeMarkedBy: b.outcome_marked_by,
          doctorNote: b.doctor_note,
          doctorMediaUrl: b.doctor_media_url,
          doctorMediaName: b.doctor_media_name,
          remarks: matchRemarks(b, prescriptions),
        };
      }),
      ...nurseBookings.map((n) => {
        const key = toDateKey(n.date);
        return {
          id: `nurse-${n.id}`,
          bookingId: n.id,
          date: key,
          dateLabel: formatDateLabel(n.date),
          slot: n.slot,
          mode: n.mode,
          status: n.status,
          doctorName: `${n.nurse_name} (Nurse)`,
          symptoms: `${n.care_needs} • ${n.care_package}`,
          isUpcoming: key >= today,
          outcome: "",
          outcomeNote: "",
          outcomeMarkedBy: "",
          doctorNote: n.patient_notes,
          doctorMediaUrl: "",
          doctorMediaName: "",
          remarks: [],
        };
      }),
    ];

    return allItems
      .filter((item) => {
        if (!q) return true;
        const hay = [
          item.doctorName,
          item.dateLabel,
          item.date,
          item.slot,
          item.mode,
          item.status,
          item.symptoms,
          item.outcome,
          item.doctorNote,
          ...item.remarks.map((r) => `${r.title} ${r.detail} ${r.date}`),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        if (a.isUpcoming !== b.isUpcoming) return a.isUpcoming ? -1 : 1;
        if (a.isUpcoming) return a.date.localeCompare(b.date);
        return b.date.localeCompare(a.date);
      });
  }, [bookings, nurseBookings, prescriptions, query]);

  const upcomingCount = items.filter((i) => i.isUpcoming).length;
  const pastCount = items.length - upcomingCount;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: layout.pad,
            maxWidth: layout.maxWidth,
            width: "100%",
            alignSelf: "center",
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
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
      >
        <Text style={[styles.title, { fontSize: layout.titleSize }]}>Know your appointments</Text>
        <Text style={styles.subtitle}>
          Past and upcoming visits, with doctor notes below each booking
        </Text>

        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color={colors.gray} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search doctor, date, mode, notes..."
            placeholderTextColor={colors.gray}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          {!!query && (
            <TouchableOpacity onPress={() => setQuery("")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.gray} />
            </TouchableOpacity>
          )}
        </View>

        {!loading && !error && (
          <Text style={styles.counts}>
            {upcomingCount} upcoming · {pastCount} past
            {query ? ` · ${items.length} match${items.length === 1 ? "" : "es"}` : ""}
          </Text>
        )}

        {loading && (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.hint}>Loading appointments...</Text>
          </View>
        )}

        {!loading && error && (
          <View style={styles.centered}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={load}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading && !error && items.length === 0 && (
          <View style={styles.centered}>
            <Text style={styles.hint}>
              {query
                ? "No appointments match your search."
                : "No appointments yet. Book a doctor to see them here."}
            </Text>
          </View>
        )}

        {!loading && !error && items.length > 0 && (
          <AppointmentsTimeline items={items} onUpdated={load} />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: {
    paddingVertical: 16,
    flexGrow: 1,
    paddingBottom: 120,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.3,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 14,
    color: colors.textMuted,
    marginBottom: 14,
    lineHeight: 20,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    padding: 0,
  },
  counts: {
    marginTop: 12,
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: "600",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 60,
    gap: 12,
  },
  hint: { fontSize: 14, color: colors.textMuted, textAlign: "center" },
  errorText: { fontSize: 14, color: colors.danger, textAlign: "center" },
  retryBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  retryText: { color: colors.white, fontWeight: "600", fontSize: 14 },
});
