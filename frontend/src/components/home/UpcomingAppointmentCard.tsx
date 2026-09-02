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
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import {
  getPatientBookings,
  updateBooking,
  type PatientBooking,
} from "../../services/bookingApi";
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

const isOpenUpcoming = (b: PatientBooking) => {
  const key = toDateKey(b.date);
  if (key < todayKey()) return false;
  if (isMissedVisit(b.outcome)) return false;
  if (b.outcome === "completed" || hasDoctorUpdate({
    doctorNote: b.doctor_note,
    doctorMediaUrl: b.doctor_media_url,
  })) {
    return false;
  }
  return true;
};

/**
 * Shows the next upcoming appointment on patient Home with Cancel / Reschedule.
 */
export default function UpcomingAppointmentCard() {
  const { session } = useSession();
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList, "HomeMain">>();
  const tabNav = navigation.getParent() as
    | BottomTabNavigationProp<Record<string, object | undefined>>
    | undefined;

  const [booking, setBooking] = useState<PatientBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const phone = session?.role === "patient" ? session.phone : "";
  const accessToken = session?.role === "patient" ? session.accessToken : undefined;

  const load = useCallback(async () => {
    try {
      const rows = await getPatientBookings(accessToken);
      const next = rows
        .filter(isOpenUpcoming)
        .sort((a, b) => toDateKey(a.date).localeCompare(toDateKey(b.date)))[0];
      setBooking(next ?? null);
    } catch {
      setBooking(null);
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
    if (!booking) return;
    const confirm = () =>
      updateBooking(booking.id, {
        outcome: "patient_no_show",
        marked_by: "patient",
        ...(phone ? { patient_phone: phone } : {}),
      }, { accessToken }).then(() => {
        setBooking(null);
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
    if (!booking) return;
    navigation.navigate("Reschedule", { booking });
  };

  if (loading) {
    return (
      <Surface style={styles.card} elevation={1}>
        <ActivityIndicator color={colors.primary} />
      </Surface>
    );
  }

  if (!booking) {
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
              Book a doctor when you need care
            </Text>
          </View>
          <Pressable
            style={styles.secondaryBtn}
            onPress={() => tabNav?.navigate("Doctor" as never)}
          >
            <Text style={styles.secondaryBtnText}>Book</Text>
          </Pressable>
        </View>
      </Surface>
    );
  }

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
            Upcoming appointment
          </Text>
          <Text variant="titleMedium" style={styles.title}>
            {booking.doctor_name || "Doctor"}
          </Text>
          {!!booking.doctor_specialization && (
            <Text variant="bodySmall" style={styles.muted}>
              {booking.doctor_specialization}
            </Text>
          )}
          <Text variant="bodySmall" style={styles.meta}>
            {formatDateLabel(booking.date)} · {booking.slot} · {booking.mode}
          </Text>
          {!!booking.symptoms && (
            <Text variant="bodySmall" style={styles.symptoms} numberOfLines={2}>
              {booking.symptoms}
            </Text>
          )}
        </View>
        <View style={styles.pill}>
          <Text style={styles.pillText}>Upcoming</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          style={[styles.actionBtn, styles.cancelBtn]}
          onPress={onCancel}
          disabled={busy}
        >
          <MaterialCommunityIcons name="close-circle-outline" size={16} color="#B91C1C" />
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
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 16,
    borderRadius: radii.lg,
    backgroundColor: colors.card,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  emptyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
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
    textTransform: "uppercase",
    letterSpacing: 0.6,
    fontSize: 11,
    fontWeight: "700",
  },
  title: {
    fontWeight: "700",
    color: colors.text,
    marginTop: 2,
  },
  muted: { color: colors.textMuted, marginTop: 2 },
  meta: { color: colors.textMuted, marginTop: 4, fontWeight: "600" },
  symptoms: { color: "#374151", marginTop: 4, lineHeight: 18 },
  pill: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  pillText: { color: colors.successDark, fontWeight: "700", fontSize: 11 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  cancelBtn: {
    backgroundColor: "#FEE2E2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  cancelText: { color: "#B91C1C", fontWeight: "700", fontSize: 13 },
  rescheduleBtn: {
    backgroundColor: colors.primarySoft,
  },
  rescheduleText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  viewBtn: {
    backgroundColor: colors.lightGray,
  },
  viewText: { color: colors.text, fontWeight: "700", fontSize: 13 },
  secondaryBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  secondaryBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
});
