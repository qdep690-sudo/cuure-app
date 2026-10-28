import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import ConsultationModeToggle, { ConsultMode } from "../components/ConsultationMode";
import DateSelector from "../components/Dateselector";
import type { HomeStackParamList } from "../navigation/HomeStackNavigator";
import type { PatientBooking } from "../services/bookingApi";
import { getAvailableSlots, updateBooking } from "../services/bookingApi";
import { API_ROOT_URL } from "../services/apiConfig";
import { colors, radii } from "../styles/colors";
import { useSession } from "../context/SessionContext";
import { useResponsive, contentMaxWidth } from "../styles/responsive";
import { notify } from "../utils/notify";
import { formatDoctorName } from "../utils/doctorName";

const DAYS_TO_SHOW = 14;

type DoctorRow = {
  id: string;
  name: string;
  specialization?: string;
  fee?: number;
};

// Local calendar date (toISOString() would shift the day for IST mornings).
const toLocalKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;

const getDateLabel = (date: Date) => {
  const day = date.toLocaleDateString("en-US", { weekday: "short" });
  const dayNum = date.getDate();
  return { day, dayNum, key: toLocalKey(date) };
};

const buildUpcomingDates = () => {
  const now = new Date();
  return Array.from({ length: DAYS_TO_SHOW }, (_, i) => {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    return getDateLabel(d);
  });
};

export default function RescheduleScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList, "Reschedule">>();
  const route = useRoute<RouteProp<HomeStackParamList, "Reschedule">>();
  const booking = route.params.booking as PatientBooking;
  const { session } = useSession();
  const layout = useResponsive();

  const dates = useMemo(() => buildUpcomingDates(), []);
  const initialDate =
    dates.find((d) => d.key === booking.date)?.key ?? dates[0]?.key ?? booking.date;

  const [doctors, setDoctors] = useState<DoctorRow[]>([]);
  const [doctorId, setDoctorId] = useState(booking.doctor_id);
  const [dateKey, setDateKey] = useState(initialDate);
  const [mode, setMode] = useState<ConsultMode>(
    (booking.mode as ConsultMode) || "Video"
  );
  const [slots, setSlots] = useState<string[]>([]);
  const [slot, setSlot] = useState(booking.slot);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const url = `${API_ROOT_URL}/api/doctors`;
        const res = await fetch(url);
        const body = await res.json();
        const list: DoctorRow[] = Array.isArray(body?.doctors) ? body.doctors : [];
        if (!cancelled) setDoctors(list);
      } catch (e: any) {
        if (!cancelled) notify("Error", e?.message ?? "Could not load doctors");
      } finally {
        if (!cancelled) setLoadingDoctors(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!doctorId || !dateKey) return;
      setLoadingSlots(true);
      try {
        const free = await getAvailableSlots(doctorId, dateKey, {
          excludeBookingId: booking.id,
        });
        if (cancelled) return;
        setSlots(free);
        if (!free.includes(slot)) {
          setSlot(free[0] ?? "");
        }
      } catch (e: any) {
        if (!cancelled) {
          setSlots([]);
          notify("Slots", e?.message ?? "Could not load slots");
        }
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId, dateKey, booking.id]);

  const selectedDoctor = doctors.find((d) => d.id === doctorId);

  const onSave = async () => {
    if (!doctorId || !dateKey || !slot) {
      notify("Missing details", "Pick a doctor, date, and time slot.");
      return;
    }
    setSaving(true);
    try {
      await updateBooking(booking.id, {
        doctor_id: doctorId,
        date: dateKey,
        slot,
        mode,
        ...(booking.patient_name?.trim()
          ? { patient_name: booking.patient_name.trim() }
          : {}),
        ...(booking.patient_phone?.trim()
          ? { patient_phone: booking.patient_phone.trim() }
          : {}),
        ...(booking.patient_email?.trim()
          ? { patient_email: booking.patient_email.trim() }
          : {}),
        ...(booking.symptoms?.trim()
          ? { symptoms: booking.symptoms.trim() }
          : {}),
      }, { accessToken: session?.role === "patient" ? session.accessToken : undefined });
      notify(
        "Rescheduled",
        "Your appointment was updated. The doctor will see this on their bookings."
      );
      navigation.goBack();
    } catch (e: any) {
      notify("Could not reschedule", e?.message ?? "Try again");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { maxWidth: contentMaxWidth.md, width: "100%", alignSelf: "center", paddingHorizontal: layout.pad },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.kicker}>Edit appointment</Text>
        <Text style={styles.title}>Reschedule</Text>
        <Text style={styles.subtitle}>
          Keep the same doctor or pick another. Change date and time as needed.
        </Text>

        <View style={styles.currentCard}>
          <Text style={styles.currentLabel}>Currently</Text>
          <Text style={styles.currentText}>
            {formatDoctorName(booking.doctor_name)} · {booking.date} · {booking.slot} · {booking.mode}
          </Text>
        </View>

        <Text style={styles.section}>Doctor</Text>
        {loadingDoctors ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <View style={styles.doctorList}>
            {doctors.map((doc) => {
              const active = doc.id === doctorId;
              return (
                <Pressable
                  key={doc.id}
                  onPress={() => setDoctorId(doc.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.doctorChip,
                    layout.isSmUp && styles.doctorChipWide,
                    active && styles.doctorChipActive,
                  ]}
                >
                  <Text
                    style={[styles.doctorName, active && styles.doctorNameActive]}
                    numberOfLines={1}
                  >
                    {formatDoctorName(doc.name)}
                  </Text>
                  {!!doc.specialization && (
                    <Text
                      style={[styles.doctorMeta, active && styles.doctorMetaActive]}
                      numberOfLines={1}
                    >
                      {doc.specialization}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={styles.section}>Mode</Text>
        <ConsultationModeToggle value={mode} onChange={setMode} style={styles.flushToggle} />

        <Text style={styles.section}>Date</Text>
        <View style={styles.flushDates}>
          <DateSelector
            dates={dates}
            selectedDateKey={dateKey}
            onSelectDate={(key: string) => setDateKey(key)}
          />
        </View>

        <Text style={styles.section}>Time slot</Text>
        {loadingSlots ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />
        ) : slots.length === 0 ? (
          <Text style={styles.emptySlots}>No open slots on this date. Try another day or doctor.</Text>
        ) : (
          <View style={styles.slotWrap}>
            {slots.map((s) => {
              const active = s === slot;
              return (
                <Pressable
                  key={s}
                  onPress={() => setSlot(s)}
                  style={[styles.slotChip, active && styles.slotChipActive]}
                >
                  <Text style={[styles.slotText, active && styles.slotTextActive]}>{s}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={styles.summary}>
          <MaterialCommunityIcons name="calendar-edit" size={18} color={colors.primary} />
          <Text style={styles.summaryText}>
            {selectedDoctor?.name || booking.doctor_name} · {dateKey} · {slot || "—"} · {mode}
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <View style={[styles.footerInner, { maxWidth: contentMaxWidth.md, paddingHorizontal: layout.pad }]}>
          <Pressable style={styles.cancelBtn} onPress={() => navigation.goBack()} disabled={saving}>
            <Text style={styles.cancelText}>Back</Text>
          </Pressable>
          <Pressable
            style={[styles.saveBtn, (!slot || saving) && styles.saveBtnDisabled]}
            onPress={onSave}
            disabled={!slot || saving}
          >
            {saving ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.saveText}>Confirm reschedule</Text>
            )}
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingTop: 20, paddingBottom: 32 },
  flushToggle: { marginHorizontal: 0, marginTop: 0 },
  flushDates: { marginLeft: -8, marginRight: -16 },
  kicker: {
    color: colors.textMuted,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    fontSize: 11,
  },
  title: {
    marginTop: 4,
    fontSize: 24,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.3,
  },
  subtitle: {
    marginTop: 6,
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  currentCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: radii.md,
    padding: 12,
    marginBottom: 8,
  },
  currentLabel: { fontSize: 11, fontWeight: "700", color: colors.primary },
  currentText: { marginTop: 4, fontSize: 13, color: colors.text, fontWeight: "600" },
  section: {
    marginTop: 16,
    marginBottom: 8,
    fontSize: 13,
    fontWeight: "700",
    color: colors.textMuted,
  },
  doctorList: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  doctorChip: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  doctorChipWide: { flexBasis: "48.8%", flexGrow: 1 },
  doctorChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  doctorName: { fontWeight: "700", color: colors.text, fontSize: 14 },
  doctorNameActive: { color: colors.primary },
  doctorMeta: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  doctorMetaActive: { color: colors.primary },
  slotWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  slotChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  slotChipActive: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  slotText: { fontSize: 13, fontWeight: "600", color: colors.text },
  slotTextActive: { color: colors.onDark },
  emptySlots: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  summary: {
    marginTop: 20,
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    backgroundColor: colors.card,
    borderRadius: radii.md,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryText: { flex: 1, fontSize: 13, color: colors.text, fontWeight: "600", lineHeight: 18 },
  footer: {
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.card,
  },
  footerInner: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
    alignSelf: "center",
  },
  cancelBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors.lightGray,
  },
  cancelText: { fontWeight: "700", color: colors.text },
  saveBtn: {
    flex: 1.4,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveText: { fontWeight: "700", color: colors.onDark },
});
