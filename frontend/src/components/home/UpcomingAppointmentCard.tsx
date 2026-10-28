import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Surface, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import {
  getPatientBookings,
  updateBooking,
  type PatientBooking,
} from "../../services/bookingApi";
import { getNurseBookings, type NurseBooking } from "../../services/nurseApi";
import { useSession } from "../../context/SessionContext";
import { isMissedVisit, hasDoctorUpdate } from "../../utils/visitOutcome";
import { colors, radii } from "../../styles/colors";

const toDateKey = (raw: string) => String(raw).slice(0, 10);

const todayKey = () => {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(
    t.getDate()
  ).padStart(2, "0")}`;
};

const formatDateLabel = (raw: string) => {
  const d = new Date(`${toDateKey(raw)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
};

type UpcomingItem =
  | { kind: "doctor"; booking: PatientBooking }
  | { kind: "nurse"; booking: NurseBooking };

const isOpenDoctor = (b: PatientBooking) => {
  const key = toDateKey(b.date);
  if (key < todayKey()) return false;
  if (isMissedVisit(b.outcome)) return false;
  if (
    b.outcome === "completed" ||
    hasDoctorUpdate({
      doctorNote: b.doctor_note,
      doctorMediaUrl: b.doctor_media_url,
    })
  ) {
    return false;
  }
  return true;
};

const isOpenNurse = (b: NurseBooking) => {
  const key = toDateKey(b.date);
  if (key < todayKey()) return false;
  return String(b.status || "").toLowerCase() !== "cancelled";
};

/**
 * Shows the next upcoming appointment on patient Home with Cancel / Reschedule.
 */
export default function UpcomingAppointmentCard() {
  const { session, switchAccount } = useSession();
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList, "HomeMain">>();

  const [item, setItem] = useState<UpcomingItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState(false);

  const phone = session?.role === "patient" ? session.phone : "";
  const accessToken = session?.role === "patient" ? session.accessToken : undefined;

  const load = useCallback(async () => {
    if (!accessToken) {
      setItem(null);
      setAuthError(true);
      setLoading(false);
      return;
    }
    try {
      const [doctorRows, nurseRows] = await Promise.all([
        getPatientBookings(accessToken),
        getNurseBookings(accessToken),
      ]);
      const candidates: UpcomingItem[] = [
        ...doctorRows.filter(isOpenDoctor).map((booking) => ({ kind: "doctor" as const, booking })),
        ...nurseRows.filter(isOpenNurse).map((booking) => ({ kind: "nurse" as const, booking })),
      ].sort((a, b) =>
        toDateKey(a.booking.date).localeCompare(toDateKey(b.booking.date))
      );
      setItem(candidates[0] ?? null);
      setAuthError(false);
    } catch (e: any) {
      const msg = String(e?.message ?? "");
      setItem(null);
      setAuthError(/auth|log in|unauthorized|401/i.test(msg));
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load])
  );

  const onCancel = async () => {
    if (!item || item.kind !== "doctor") return;
    const booking = item.booking;
    const confirm = () =>
      updateBooking(
        booking.id,
        {
          outcome: "patient_no_show",
          marked_by: "patient",
          ...(phone ? { patient_phone: phone } : {}),
        },
        { accessToken }
      ).then(() => {
        setItem(null);
        load();
      });

    if (Platform.OS === "web") {
      if (!window.confirm("Cancel this appointment?")) return;
      setBusy(true);
      try {
        await confirm();
      } catch (e: any) {
        window.alert(e?.message ?? "Could not cancel");
      } finally {
        setBusy(false);
      }
      return;
    }

    Alert.alert("Cancel appointment?", "This will notify the doctor side.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel visit",
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try {
            await confirm();
          } catch (e: any) {
            Alert.alert("Error", e?.message ?? "Could not cancel");
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const onReschedule = () => {
    if (!item || item.kind !== "doctor") return;
    navigation.navigate("Reschedule", { booking: item.booking });
  };

  if (loading) {
    return (
      <Surface style={styles.card} elevation={1}>
        <ActivityIndicator color={colors.primary} />
      </Surface>
    );
  }

  if (authError) {
    return (
      <Surface style={styles.card} elevation={1}>
        <View style={styles.emptyRow}>
          <View style={styles.iconBadge}>
            <MaterialCommunityIcons name="shield-lock-outline" size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="titleMedium" style={styles.title}>
              Sign in again
            </Text>
            <Text variant="bodySmall" style={styles.muted}>
              Your session expired — log in to see upcoming visits
            </Text>
          </View>
          <Pressable style={styles.secondaryBtn} onPress={switchAccount}>
            <Text style={styles.secondaryBtnText}>Login</Text>
          </Pressable>
        </View>
      </Surface>
    );
  }

  if (!item) {
    return (
      <Surface style={styles.card} elevation={1}>
        <View style={styles.emptyRow}>
          <View style={styles.iconBadge}>
            <MaterialCommunityIcons
              name="calendar-blank-outline"
              size={22}
              color={colors.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="titleMedium" style={styles.title}>
              No upcoming visits
            </Text>
            <Text variant="bodySmall" style={styles.muted}>
              Book a doctor or nurse when you need care
            </Text>
          </View>
          <Pressable
            style={styles.secondaryBtn}
            onPress={() => navigation.navigate("NearbyProviders")}
          >
            <Text style={styles.secondaryBtnText}>Book</Text>
          </Pressable>
        </View>
      </Surface>
    );
  }

  const title =
    item.kind === "doctor"
      ? item.booking.doctor_name || "Doctor"
      : item.booking.nurse_name || "Nurse";
  const subtitle =
    item.kind === "doctor"
      ? item.booking.doctor_specialization
      : item.booking.care_package || item.booking.mode;
  const meta = `${formatDateLabel(item.booking.date)} · ${item.booking.slot} · ${item.booking.mode}`;

  return (
    <Surface style={styles.card} elevation={2}>
      <View style={styles.topRow}>
        <View style={styles.iconBadge}>
          <MaterialCommunityIcons
            name="calendar-clock"
            size={22}
            color={colors.primary}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="labelMedium" style={styles.kicker}>
            Upcoming {item.kind === "nurse" ? "care" : "appointment"}
          </Text>
          <Text variant="titleMedium" style={styles.title}>
            {title}
          </Text>
          {!!subtitle && (
            <Text variant="bodySmall" style={styles.muted}>
              {subtitle}
            </Text>
          )}
          <Text variant="bodySmall" style={styles.meta}>
            {meta}
          </Text>
        </View>
        <View style={styles.pill}>
          <Text style={styles.pillText}>Upcoming</Text>
        </View>
      </View>

      {item.kind === "doctor" ? (
        <View style={styles.actions}>
          <Pressable
            style={[styles.actionBtn, styles.cancelBtn]}
            onPress={onCancel}
            disabled={busy}
          >
            <MaterialCommunityIcons name="close-circle-outline" size={16} color={colors.dangerDark} />
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Pressable
            style={[styles.actionBtn, styles.rescheduleBtn]}
            onPress={onReschedule}
            disabled={busy}
          >
            <MaterialCommunityIcons name="calendar-edit" size={16} color={colors.primary} />
            <Text style={styles.rescheduleText}>Reschedule</Text>
          </Pressable>
          <Pressable
            style={[styles.actionBtn, styles.viewBtn]}
            onPress={() => navigation.navigate("AppointmentsHistory")}
          >
            <Text style={styles.viewText}>Details</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.actions}>
          <Pressable
            style={[styles.actionBtn, styles.viewBtn]}
            onPress={() => navigation.navigate("AppointmentsHistory")}
          >
            <Text style={styles.viewText}>View details</Text>
          </Pressable>
        </View>
      )}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 16,
    borderRadius: radii.lg,
    backgroundColor: colors.card,
    padding: 16,
  },
  emptyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  kicker: {
    color: colors.textMuted,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    fontSize: 11,
  },
  title: {
    fontWeight: "700",
    color: colors.text,
  },
  muted: {
    color: colors.textMuted,
    marginTop: 2,
  },
  meta: {
    color: colors.text,
    marginTop: 4,
    fontWeight: "600",
  },
  pill: {
    alignSelf: "flex-start",
    backgroundColor: colors.successSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  pillText: {
    color: colors.successDark,
    fontSize: 11,
    fontWeight: "700",
  },
  secondaryBtn: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  secondaryBtnText: {
    color: colors.primary,
    fontWeight: "700",
  },
  topRow: {
    flexDirection: "row",
    gap: 12,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  cancelBtn: { backgroundColor: colors.dangerSoft },
  cancelText: { color: colors.dangerDark, fontWeight: "700", fontSize: 13 },
  rescheduleBtn: { backgroundColor: colors.primarySoft },
  rescheduleText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  viewBtn: { backgroundColor: colors.lightGray },
  viewText: { color: colors.text, fontWeight: "700", fontSize: 13 },
});
