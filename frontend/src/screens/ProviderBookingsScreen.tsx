import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useSession } from "../context/SessionContext";
import {
  getCareBookings,
  getDoctorBookings,
  type CareBooking,
  type DoctorBooking,
} from "../services/providerApi";
import { colors, radii } from "../styles/colors";

type Filter = "upcoming" | "past" | "all";

type UnifiedBooking = {
  id: string;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  date: string;
  slot: string;
  mode: string;
  status: string;
  detail: string;
  extra?: string;
};

const toDateKey = (raw: string) => String(raw).slice(0, 10);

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

const ProviderBookingsScreen = () => {
  const { session } = useSession();
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [doctorRows, setDoctorRows] = useState<DoctorBooking[]>([]);
  const [careRows, setCareRows] = useState<CareBooking[]>([]);

  const isDoctor = session?.role === "doctor";
  const providerId = session && session.role !== "patient" ? session.id : "";

  const load = useCallback(async () => {
    if (!providerId || !session || session.role === "patient") return;
    setError("");
    try {
      if (session.role === "doctor") {
        setDoctorRows(await getDoctorBookings(providerId));
        setCareRows([]);
      } else {
        setCareRows(await getCareBookings(providerId));
        setDoctorRows([]);
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to load bookings");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [providerId, session]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load])
  );

  const bookings: UnifiedBooking[] = useMemo(() => {
    if (isDoctor) {
      return doctorRows.map((b) => ({
        id: `d-${b.id}`,
        patientName: b.patient_name,
        patientPhone: b.patient_phone,
        patientEmail: b.patient_email,
        date: b.date,
        slot: b.slot,
        mode: b.mode,
        status: b.status,
        detail: b.symptoms || "No symptoms noted",
      }));
    }
    return careRows.map((b) => ({
      id: `c-${b.id}`,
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
    }));
  }, [isDoctor, doctorRows, careRows]);

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (filter === "all") return true;
      const up = isUpcoming(b.date);
      return filter === "upcoming" ? up : !up;
    });
  }, [bookings, filter]);

  const todayCount = bookings.filter((b) => {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    return toDateKey(b.date) === todayKey;
  }).length;

  if (!session || session.role === "patient") {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.error}>Provider session required</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.hero}>
        <View style={styles.heroGlow} />
        <Text style={styles.kicker}>
          {isDoctor ? "DOCTOR INBOX" : "CARE INBOX"}
        </Text>
        <Text style={styles.title}>Hello, {session.name.split(" ")[0]}</Text>
        <Text style={styles.subtitle}>
          {session.title} · {todayCount} today · {bookings.length} total
        </Text>
      </View>

      <View style={styles.filters}>
        {(["upcoming", "past", "all"] as Filter[]).map((f) => {
          const active = filter === f;
          return (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {f === "upcoming" ? "Upcoming" : f === "past" ? "Past" : "All"}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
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
              <MaterialCommunityIcons
                name="calendar-blank-outline"
                size={36}
                color={colors.textMuted}
              />
              <Text style={styles.emptyTitle}>No bookings yet</Text>
              <Text style={styles.emptySub}>
                When patients book you, they’ll show up here.
              </Text>
            </View>
          )}
          {filtered.map((b) => (
            <View key={b.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.patientAvatar}>
                  <Text style={styles.patientInitials}>
                    {b.patientName
                      .split(" ")
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]!.toUpperCase())
                      .join("") || "P"}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.patientName}>{b.patientName}</Text>
                  <Text style={styles.meta}>
                    {formatDate(b.date)} · {b.slot}
                  </Text>
                </View>
                <View style={styles.statusPill}>
                  <Text style={styles.statusText}>{b.status}</Text>
                </View>
              </View>

              <View style={styles.row}>
                <MaterialCommunityIcons
                  name={isDoctor ? "video-outline" : "home-heart"}
                  size={16}
                  color={colors.primary}
                />
                <Text style={styles.rowText}>{b.mode}</Text>
              </View>
              <View style={styles.row}>
                <MaterialCommunityIcons
                  name={isDoctor ? "stethoscope" : "hand-heart-outline"}
                  size={16}
                  color={colors.primary}
                />
                <Text style={styles.rowText}>{b.detail}</Text>
              </View>
              {!!b.extra && (
                <View style={styles.row}>
                  <MaterialCommunityIcons name="note-text-outline" size={16} color={colors.primary} />
                  <Text style={styles.rowText}>{b.extra}</Text>
                </View>
              )}
              <View style={styles.contactRow}>
                <Text style={styles.contact}>{b.patientPhone}</Text>
                <Text style={styles.contactDot}>·</Text>
                <Text style={styles.contact} numberOfLines={1}>
                  {b.patientEmail}
                </Text>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

export default ProviderBookingsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  hero: {
    marginHorizontal: 16,
    marginTop: 8,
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
  filters: {
    flexDirection: "row",
    paddingHorizontal: 16,
    marginTop: 14,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  filterText: { color: colors.text, fontWeight: "700", fontSize: 13 },
  filterTextActive: { color: colors.onDark },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { padding: 16, paddingBottom: 120 },
  error: { color: colors.danger, marginBottom: 12 },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    marginTop: 12,
    fontWeight: "700",
    color: colors.text,
    fontSize: 16,
  },
  emptySub: {
    marginTop: 6,
    color: colors.textMuted,
    textAlign: "center",
    fontSize: 13,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  cardTop: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  patientAvatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  patientInitials: { color: colors.primary, fontWeight: "800", fontSize: 13 },
  patientName: { fontWeight: "700", color: colors.text, fontSize: 15 },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  statusPill: {
    backgroundColor: colors.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    color: colors.successDark,
    fontWeight: "700",
    fontSize: 11,
    textTransform: "capitalize",
  },
  row: { flexDirection: "row", alignItems: "flex-start", marginBottom: 6 },
  rowText: { flex: 1, marginLeft: 8, color: colors.text, fontSize: 13 },
  contactRow: { flexDirection: "row", alignItems: "center", marginTop: 6 },
  contact: { color: colors.textMuted, fontSize: 12, flexShrink: 1 },
  contactDot: { color: colors.gray, marginHorizontal: 6 },
});
