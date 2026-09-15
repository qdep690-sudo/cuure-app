import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Surface, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { useSession } from "../context/SessionContext";
import IconBubble from "../components/common/IconBubble";
import {
  getCareBookings,
  getDoctorBookings,
  type CareBooking,
  type DoctorBooking,
} from "../services/providerApi";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";

type ProviderTabs = {
  Home: undefined;
  Bookings: undefined;
  Account: undefined;
};

const toDateKey = (raw: string) => String(raw).slice(0, 10);

const todayKey = () => {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(
    t.getDate()
  ).padStart(2, "0")}`;
};

const formatDate = (raw: string) => {
  const d = new Date(`${toDateKey(raw)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
};

const safeProviderName = (value?: string) => String(value || "Provider").trim() || "Provider";

const ProviderHomeScreen = () => {
  const { session } = useSession();
  const layout = useResponsive();
  const navigation = useNavigation<BottomTabNavigationProp<ProviderTabs>>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [doctorRows, setDoctorRows] = useState<DoctorBooking[]>([]);
  const [careRows, setCareRows] = useState<CareBooking[]>([]);

  const isDoctor = session?.role === "doctor";
  const providerId = session && session.role !== "patient" ? session.id : "";
  const providerToken = session && session.role !== "patient" ? session.accessToken : "";

  const load = useCallback(async () => {
    if (!providerId || !session || session.role === "patient") return;
    try {
      if (session.role === "doctor") {
        setDoctorRows(await getDoctorBookings(providerId, providerToken));
        setCareRows([]);
      } else {
        setCareRows(await getCareBookings(providerId, providerToken));
        setDoctorRows([]);
      }
    } catch {
      /* keep previous */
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

  const today = todayKey();
  const all = useMemo(() => {
    if (isDoctor) {
      return doctorRows.map((b) => ({
        key: `d-${b.id}`,
        name: b.patient_name,
        date: b.date,
        slot: b.slot,
        mode: b.mode,
        status: b.status,
        detail: b.symptoms || "Consultation",
      }));
    }
    return careRows.map((b) => ({
      key: `c-${b.id}`,
      name: b.patient_name,
      date: b.date,
      slot: b.slot,
      mode: b.mode,
      status: b.status,
      detail: b.care_needs || b.care_package,
    }));
  }, [isDoctor, doctorRows, careRows]);

  const todayList = all.filter((b) => toDateKey(b.date) === today && b.status !== "cancelled");
  const upcoming = all.filter(
    (b) => toDateKey(b.date) > today && b.status !== "cancelled"
  ).length;
  const completed = all.filter((b) => b.status === "completed").length;
  const confirmed = all.filter((b) => b.status === "confirmed").length;

  if (!session || session.role === "patient") {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.muted}>Provider session required</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {
            paddingHorizontal: layout.pad,
            maxWidth: layout.maxWidth,
            width: "100%",
            alignSelf: "center",
          },
        ]}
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
        <Surface style={styles.hero} elevation={0}>
          <View style={styles.heroGlow} />
          <View style={styles.heroIcon}>
            <MaterialCommunityIcons
              name={isDoctor ? "stethoscope" : "hand-heart"}
              size={22}
              color={colors.primary}
            />
          </View>
          <Text style={styles.kicker}>{isDoctor ? "DOCTOR HOME" : "CARE HOME"}</Text>
          <Text style={styles.title}>Good day, {safeProviderName(session.name).split(" ")[0]}</Text>
          <Text style={styles.subtitle}>
            {String(session.title || (session.role === "doctor" ? "General Physician" : "Care staff"))} · {todayList.length} on your schedule today
          </Text>
        </Surface>

        <View style={styles.statsRow}>
          <Surface style={styles.statCard} elevation={1}>
            <IconBubble name="calendar-today" size={16} />
            <Text style={styles.statValue}>{loading ? "…" : todayList.length}</Text>
            <Text style={styles.statLabel}>Today</Text>
          </Surface>
          <Surface style={styles.statCard} elevation={1}>
            <IconBubble name="calendar-arrow-right" size={16} />
            <Text style={styles.statValue}>{loading ? "…" : upcoming}</Text>
            <Text style={styles.statLabel}>Upcoming</Text>
          </Surface>
          <Surface style={styles.statCard} elevation={1}>
            <IconBubble
              name="check-circle-outline"
              size={16}
              backgroundColor={colors.successSoft}
              color={colors.successDark}
            />
            <Text style={styles.statValue}>{loading ? "…" : completed}</Text>
            <Text style={styles.statLabel}>Done</Text>
          </Surface>
        </View>

        <View style={styles.sectionHead}>
          <Text style={styles.sectionLabel}>Today’s schedule</Text>
          <Pressable onPress={() => navigation.navigate("Bookings")}>
            <Text style={styles.link}>See all</Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : !todayList.length ? (
          <Surface style={styles.emptyCard} elevation={1}>
            <MaterialCommunityIcons
              name="calendar-blank-outline"
              size={32}
              color={colors.textMuted}
            />
            <Text style={styles.emptyTitle}>No visits today</Text>
            <Text style={styles.emptySub}>
              New patient bookings will appear here. You have {confirmed} confirmed overall.
            </Text>
            <Pressable style={styles.cta} onPress={() => navigation.navigate("Bookings")}>
              <Text style={styles.ctaText}>Open inbox</Text>
            </Pressable>
          </Surface>
        ) : (
          todayList.map((b) => (
            <Pressable
              key={b.key}
              style={styles.card}
              onPress={() => navigation.navigate("Bookings")}
            >
              <View style={styles.timeCol}>
                <Text style={styles.timeText}>{b.slot}</Text>
                <Text style={styles.dateHint}>{formatDate(b.date)}</Text>
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.patientName}>{b.name}</Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {b.mode} · {b.detail}
                </Text>
                <View style={styles.statusPill}>
                  <Text style={styles.statusText}>{b.status}</Text>
                </View>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color={colors.gray} />
            </Pressable>
          ))
        )}

        <Text style={[styles.sectionLabel, { marginTop: 18 }]}>Quick actions</Text>
        <View style={styles.actions}>
          <Pressable style={styles.actionCard} onPress={() => navigation.navigate("Bookings")}>
            <IconBubble name="inbox-outline" size={18} />
            <Text style={styles.actionTitle}>Inbox</Text>
            <Text style={styles.actionHint}>Manage all bookings</Text>
          </Pressable>
          <Pressable style={styles.actionCard} onPress={() => navigation.navigate("Account")}>
            <IconBubble name="account-outline" size={18} />
            <Text style={styles.actionTitle}>Profile</Text>
            <Text style={styles.actionHint}>Practice details</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default ProviderHomeScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  muted: { color: colors.textMuted, textAlign: "center", marginTop: 40 },
  scroll: { paddingBottom: 120, paddingTop: 8 },
  hero: {
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 20,
    overflow: "hidden",
  },
  heroGlow: {
    position: "absolute",
    right: -36,
    top: -36,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.glow,
  },
  heroIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  kicker: {
    color: colors.onDarkFaint,
    fontWeight: "700",
    letterSpacing: 0.8,
    fontSize: 11,
  },
  title: {
    color: colors.onDark,
    fontSize: 24,
    fontWeight: "800",
    marginTop: 6,
    letterSpacing: -0.4,
  },
  subtitle: { color: colors.onDarkMuted, marginTop: 4, fontSize: 13 },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
  },
  statCard: {
    width: "31.5%",
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: { fontWeight: "800", color: colors.text, marginTop: 8, fontSize: 18 },
  statLabel: { color: colors.textMuted, marginTop: 2, fontSize: 11, fontWeight: "600" },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 20,
    marginBottom: 10,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    fontSize: 12,
  },
  link: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  centerBox: { paddingVertical: 32, alignItems: "center" },
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyTitle: { marginTop: 10, fontWeight: "700", color: colors.text, fontSize: 16 },
  emptySub: {
    marginTop: 6,
    color: colors.textMuted,
    textAlign: "center",
    fontSize: 13,
    lineHeight: 18,
  },
  cta: {
    marginTop: 14,
    backgroundColor: colors.secondary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radii.md,
  },
  ctaText: { color: colors.onDark, fontWeight: "700" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  timeCol: { width: 72, marginRight: 10 },
  timeText: { fontWeight: "800", color: colors.primary, fontSize: 13 },
  dateHint: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  cardBody: { flex: 1 },
  patientName: { fontWeight: "700", color: colors.text, fontSize: 15 },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  statusPill: {
    alignSelf: "flex-start",
    backgroundColor: colors.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 6,
  },
  statusText: {
    color: colors.successDark,
    fontWeight: "700",
    fontSize: 11,
    textTransform: "capitalize",
  },
  actions: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  actionCard: {
    width: "48%",
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionTitle: { fontWeight: "700", color: colors.text, marginTop: 10, fontSize: 15 },
  actionHint: { color: colors.textMuted, marginTop: 2, fontSize: 12 },
});
