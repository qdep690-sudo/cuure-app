import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { Appbar, Surface, Text } from "react-native-paper";
import { useSession } from "../context/SessionContext";
import {
  getDoctorBookings,
  getDoctorProfile,
  type DoctorBooking,
  type ProviderProfile,
} from "../services/providerApi";
import { colors, radii } from "../styles/colors";
import FloatingCallFab from "../components/common/FloatingCallFab";
import ProviderHamburgerMenu, {
  type ProviderMenuItemId,
} from "../components/common/ProviderHamburgerMenu";

type ProviderTabs = {
  Home: undefined;
  Bookings: { highlightBookingId?: number } | undefined;
  Account: undefined;
};

const CONTAINER_MAX = 1120;
const BP = { sm: 600, md: 900, lg: 1200 } as const;

const toDateKey = (raw: string) => String(raw).slice(0, 10);

const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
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

const bookingDateTime = (booking: DoctorBooking) => {
  const date = toDateKey(booking.date);
  const { hour, minute } = parseSlotTime(booking.slot);
  const dt = new Date(`${date}T00:00:00`);
  dt.setHours(hour, minute, 0, 0);
  return dt;
};

const formatReadableDate = (rawDate: string) => {
  const key = toDateKey(rawDate);
  const d = new Date(`${key}T12:00:00`);
  if (Number.isNaN(d.getTime())) return rawDate;
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
};

const formatScreenDateLine = () =>
  new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

const greetingByHour = () => {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
};

const doctorName = (value: string) => value.replace(/^dr\.?\s*/i, "").trim() || value;

const safeDoctorTitle = (value?: string) => String(value || "General Physician").trim() || "General Physician";

const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "DR";

const statusTone = (booking: DoctorBooking) => {
  const status = String(booking.status || "").toLowerCase();
  if (status.includes("completed") || status.includes("consulted")) {
    return { text: "Completed", bg: colors.successSoft, fg: colors.successDark };
  }
  if (status.includes("cancel")) {
    return { text: "Cancelled", bg: "#FEE2E2", fg: "#B91C1C" };
  }
  return { text: "Upcoming", bg: colors.primarySoft, fg: colors.primary };
};

const isCompletedBooking = (booking: DoctorBooking) => {
  const status = String(booking.status || "").toLowerCase();
  const outcome = String(booking.outcome || "").toLowerCase();
  return outcome === "completed" || status.includes("completed") || status.includes("consulted");
};

const isPendingBooking = (booking: DoctorBooking) => {
  if (isCompletedBooking(booking)) return false;
  const status = String(booking.status || "").toLowerCase();
  const outcome = String(booking.outcome || "").toLowerCase();
  return !(outcome === "cancelled" || status.includes("cancel"));
};

export default function DoctorHomeScreen() {
  const { session, switchAccount } = useSession();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<BottomTabNavigationProp<ProviderTabs>>();
  const { width } = useWindowDimensions();
  const isSmUp = width >= BP.sm;
  const isMdUp = width >= BP.md;
  const responsivePad = isMdUp ? 28 : isSmUp ? 20 : 16;

  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [bookings, setBookings] = useState<DoctorBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [menuVisible, setMenuVisible] = useState(false);

  const load = useCallback(async () => {
    if (!session || session.role !== "doctor") return;
    setError("");
    try {
      const [doctorProfile, doctorBookings] = await Promise.all([
        getDoctorProfile(session.id),
        getDoctorBookings(session.id, session.accessToken),
      ]);

      setProfile(
        doctorProfile ?? {
          role: "doctor",
          id: session.id,
          name: session.name || "Doctor",
          email: session.email || "",
          title: safeDoctorTitle(session.title),
          rating: 0,
          fee: 0,
          clinic: "",
          about: "",
          experienceYears: 0,
          experienceMonths: 0,
          recommendation: 0,
          availableFrom: "",
          availableTo: "",
          initials: "",
        }
      );
      setBookings(doctorBookings);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load dashboard");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load])
  );

  const upcomingAppointments = useMemo(() => {
    const now = new Date();
    return [...bookings]
      .filter((b) => bookingDateTime(b).getTime() >= now.getTime())
      .sort((a, b) => bookingDateTime(a).getTime() - bookingDateTime(b).getTime());
  }, [bookings]);

  const todaysSchedule = useMemo(() => {
    const today = todayKey();
    return bookings
      .filter((b) => toDateKey(b.date) === today)
      .sort((a, b) => bookingDateTime(a).getTime() - bookingDateTime(b).getTime());
  }, [bookings]);

  const todayPending = useMemo(
    () => todaysSchedule.filter(isPendingBooking).length,
    [todaysSchedule]
  );

  const todayCompleted = useMemo(
    () => todaysSchedule.filter(isCompletedBooking).length,
    [todaysSchedule]
  );

  const display = profile ?? {
    name: session?.name ?? "Doctor",
    title: session && session.role === "doctor" ? safeDoctorTitle(session.title) : "General Physician",
  };
  const totalUpcoming = upcomingAppointments.length;
  const shiftLabel =
    profile?.availableFrom && profile?.availableTo
      ? `${profile.availableFrom} - ${profile.availableTo}`
      : "Shift not set";

  const closeMenu = () => setMenuVisible(false);

  const navigateFromMenu = (route: keyof ProviderTabs) => navigation.navigate(route);

  const goToSchedule = () => {
    (navigation.getParent?.() as any)?.navigate?.("DoctorSchedule");
  };

  const logoutFromMenu = () => {
    closeMenu();
    switchAccount();
  };

  const handleMenuItem = (id: ProviderMenuItemId) => {
    closeMenu();
    if (id === "home") {
      navigateFromMenu("Home");
      return;
    }
    if (id === "appointments") {
      navigateFromMenu("Bookings");
      return;
    }
    if (id === "schedule") {
      goToSchedule();
      return;
    }
    if (id === "profile") {
      navigateFromMenu("Account");
      return;
    }
    logoutFromMenu();
  };

  if (!session || session.role !== "doctor") {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.muted}>Doctor session required</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.fixedTopBar,
          { paddingTop: Math.max(insets.top, 8) },
        ]}
      >
        <Appbar.Header
          style={[styles.header, { backgroundColor: "transparent" }]}
          statusBarHeight={0}
          mode="center-aligned"
          elevated={false}
        >
          <Appbar.Action
            icon="menu"
            iconColor={colors.onDark}
            onPress={() => setMenuVisible(true)}
            accessibilityLabel="Open menu"
          />
          <Appbar.Content
            title={
              <Text variant="titleLarge" style={styles.brandTitle}>
                Cuure Health
              </Text>
            }
          />
          <View style={styles.headerSpacer} />
        </Appbar.Header>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <View style={{ flex: 1, maxWidth: CONTAINER_MAX, alignSelf: "center", width: "100%" }}>
          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingHorizontal: responsivePad }]}
            showsVerticalScrollIndicator={false}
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
            <View style={[styles.hero, { paddingTop: insets.top + 72, paddingHorizontal: responsivePad }]}> 
            <View style={styles.heroGlow} />
            <View style={styles.heroGlowSoft} />
            <View style={styles.heroVectorRing} />

            <View style={styles.heroBadgeRow}>
              <View style={styles.heroBadge}>
                <MaterialCommunityIcons name="stethoscope" size={14} color={colors.primary} />
                <Text style={styles.heroBadgeText}>{display.title || "Doctor"}</Text>
              </View>
              <View style={styles.heroBadgeMuted}>
                <MaterialCommunityIcons name="check-decagram" size={14} color={colors.success} />
                <Text style={styles.heroBadgeMutedText}>On duty</Text>
              </View>
            </View>
            <Text style={styles.heroGreeting}>{`${greetingByHour()}!`}</Text>
            <Text style={styles.heroDoctorName}>{`Dr. ${doctorName(display.name)}`}</Text>
            <Text style={styles.heroQuote}>
              "The good physician treats the disease; the great physician treats the patient."
            </Text>
            <View style={styles.welcomeInline}>
              <Text style={styles.welcomeText}>{formatScreenDateLine()}</Text>
            </View>
          </View>

          <View style={[styles.bodyContent, { paddingHorizontal: responsivePad }]}>
            <View style={[styles.highlightGrid, isMdUp && styles.highlightGridDesktop]}>
              <Surface style={[styles.highlightCard, styles.highlightSurface]} elevation={1}>
                <View style={styles.highlightIconWrap}>
                  <MaterialCommunityIcons name="calendar-heart" size={18} color={colors.primary} />
                </View>
                <Text style={styles.highlightValue}>{todaysSchedule.length}</Text>
                <Text style={styles.highlightLabel}>Today's visits</Text>
              </Surface>
              <Pressable onPress={goToSchedule} style={{ flex: 1 }}>
                <Surface style={[styles.highlightCard, styles.highlightSurface]} elevation={1}>
                  <View style={styles.highlightIconWrap}>
                    <MaterialCommunityIcons name="clock-time-four-outline" size={18} color={colors.primary} />
                  </View>
                  <Text style={styles.highlightValueSmall}>{shiftLabel}</Text>
                  <Text style={styles.highlightLabel}>Manage schedule →</Text>
                </Surface>
              </Pressable>
            </View>

            {!!error && (
              <Surface style={styles.errorCard} elevation={1}>
                <Text style={styles.errorText}>{error}</Text>
                <Pressable style={styles.retryBtn} onPress={load}>
                  <Text style={styles.retryText}>Retry</Text>
                </Pressable>
              </Surface>
            )}

            <View style={[styles.twoColumnLayout, isMdUp && styles.twoColumnLayoutDesktop]}>
              <View style={isMdUp ? styles.columnLeft : undefined}>
                <Text style={styles.sectionLabel}>TODAY'S SCHEDULE</Text>
                <Surface style={styles.scheduleCard} elevation={1}>
              {todaysSchedule.length === 0 ? (
                <View style={styles.emptyState}>
                  <View style={styles.emptyIconWrap}>
                    <MaterialCommunityIcons name="calendar-blank-outline" size={24} color={colors.primary} />
                  </View>
                  <Text style={styles.emptyTitle}>No visits scheduled today</Text>
                  <Text style={styles.emptyText}>New appointments will appear here.</Text>
                </View>
              ) : (
                todaysSchedule.map((booking, index) => {
                  const tone = statusTone(booking);
                  return (
                    <Pressable
                      key={`${booking.id}-${index}`}
                      onPress={() => navigation.navigate("Bookings", { highlightBookingId: booking.id })}
                      style={[
                        styles.scheduleRow,
                        index !== todaysSchedule.length - 1 && styles.rowDivider,
                      ]}
                    >
                      <View style={styles.schedulePatientBadge}>
                        <Text style={styles.schedulePatientBadgeText}>{initials(booking.patient_name)}</Text>
                      </View>
                      <View style={styles.scheduleDetails}>
                        <View style={styles.scheduleTitleRow}>
                          <Text style={styles.scheduleName}>{booking.patient_name}</Text>
                          <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
                            <Text style={[styles.statusPillText, { color: tone.fg }]}>{tone.text}</Text>
                          </View>
                        </View>
                        <Text style={styles.scheduleMeta}>{`Today • ${booking.slot}`}</Text>
                        <Text style={styles.scheduleMode}>{booking.mode || "Consultation"}</Text>
                        <Text style={styles.scheduleDetailLine}>{`Phone: ${booking.patient_phone || "-"}`}</Text>
                        <Text style={styles.scheduleDetailLine}>{`Email: ${booking.patient_email || "-"}`}</Text>
                        {!!booking.symptoms && (
                          <Text style={styles.scheduleDetailLine}>{`Symptoms: ${booking.symptoms}`}</Text>
                        )}
                        {!!booking.doctor_note && (
                          <Text style={styles.scheduleDetailLine}>{`Doctor note: ${booking.doctor_note}`}</Text>
                        )}
                        {!!booking.outcome_note && (
                          <Text style={styles.scheduleDetailLine}>{`Outcome note: ${booking.outcome_note}`}</Text>
                        )}
                      </View>
                    </Pressable>
                  );
                })
              )}
                </Surface>
              </View>

              <View style={isMdUp ? styles.columnRight : undefined}>
                <Text style={styles.sectionLabel}>TODAY'S OVERVIEW</Text>
                <Surface style={styles.overviewCard} elevation={1}>
              <View style={styles.overviewCol}>
                <Text style={styles.overviewLabel}>Appointments</Text>
                <Text style={styles.overviewValue}>{todaysSchedule.length}</Text>
              </View>
              <View style={styles.overviewDivider} />
              <View style={styles.overviewCol}>
                <Text style={styles.overviewLabel}>Pending</Text>
                <Text style={styles.overviewValue}>{todayPending}</Text>
              </View>
              <View style={styles.overviewDivider} />
              <View style={styles.overviewCol}>
                <Text style={styles.overviewLabel}>Completed</Text>
                <Text style={styles.overviewValue}>{todayCompleted}</Text>
              </View>
                </Surface>

                <Text style={styles.sectionLabel}>YOUR UPCOMING APPOINTMENTS</Text>
                <Surface style={styles.card} elevation={1}>
              {upcomingAppointments.length === 0 ? (
                <View style={styles.emptyStateCompact}>
                  <View style={styles.emptyIconWrapSmall}>
                    <MaterialCommunityIcons name="calendar-clock-outline" size={22} color={colors.primary} />
                  </View>
                  <Text style={styles.emptyTitle}>No upcoming appointments</Text>
                  <Text style={styles.emptyText}>Your next confirmed visit will show here.</Text>
                </View>
              ) : (
                <>
                  {upcomingAppointments.slice(0, 2).map((booking, idx) => {
                    const tone = statusTone(booking);
                    return (
                      <View
                        key={String(booking.id)}
                        style={[styles.appointmentRow, idx !== 1 && idx !== upcomingAppointments.length - 1 && styles.rowDivider]}
                      >
                        <View style={styles.patientBadge}>
                          <Text style={styles.patientBadgeText}>{initials(booking.patient_name)}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.patientTitleRow}>
                            <Text style={styles.patientName}>{booking.patient_name}</Text>
                            <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
                              <Text style={[styles.statusPillText, { color: tone.fg }]}>{tone.text}</Text>
                            </View>
                          </View>
                          <Text style={styles.patientMeta}>
                            {`${toDateKey(booking.date) === todayKey() ? "Today" : formatReadableDate(booking.date)} • ${booking.slot}`}
                          </Text>
                          <Text style={styles.patientMode}>{booking.mode || "Consultation"}</Text>
                        </View>
                      </View>
                    );
                  })}
                  <Pressable
                    style={styles.inlineAction}
                    onPress={() => navigation.navigate("Bookings")}
                  >
                    <Text style={styles.inlineActionText}>View all appointments</Text>
                    <MaterialCommunityIcons name="arrow-right" size={16} color={colors.primary} />
                  </Pressable>
                </>
              )}
                </Surface>
              </View>
            </View>

            <Text style={styles.sectionLabel}>PRACTICE SNAPSHOT</Text>
            <Surface style={styles.snapshotCard} elevation={1}>
              <View style={styles.snapshotRow}>
                <View style={styles.snapshotIconWrap}>
                  <MaterialCommunityIcons name="stethoscope" size={18} color={colors.primary} />
                </View>
                <View style={styles.snapshotTextWrap}>
                  <Text style={styles.snapshotLabel}>Specialization</Text>
                  <Text style={styles.snapshotValue}>{display.title || "Doctor"}</Text>
                </View>
              </View>
              {!!profile?.availableFrom && !!profile?.availableTo && (
                <View style={styles.snapshotRow}>
                  <View style={styles.snapshotIconWrap}>
                    <MaterialCommunityIcons name="clock-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={styles.snapshotTextWrap}>
                    <Text style={styles.snapshotLabel}>Working hours</Text>
                    <Text style={styles.snapshotValue}>{`${profile.availableFrom} - ${profile.availableTo}`}</Text>
                  </View>
                </View>
              )}
              {!!profile?.clinic && (
                <View style={styles.snapshotRow}>
                  <View style={styles.snapshotIconWrap}>
                    <MaterialCommunityIcons name="map-marker-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={styles.snapshotTextWrap}>
                    <Text style={styles.snapshotLabel}>Clinic</Text>
                    <Text style={styles.snapshotValue}>{profile.clinic}</Text>
                  </View>
                </View>
              )}
              <View style={styles.snapshotRow}>
                <View style={styles.snapshotIconWrap}>
                  <MaterialCommunityIcons name="account-group-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.snapshotTextWrap}>
                  <Text style={styles.snapshotLabel}>Upcoming load</Text>
                  <Text style={styles.snapshotValue}>{`${totalUpcoming} scheduled appointment${totalUpcoming === 1 ? "" : "s"}`}</Text>
                </View>
              </View>
            </Surface>
            </View>
          </ScrollView>
        </View>
      )}

      <ProviderHamburgerMenu
        visible={menuVisible}
        onClose={closeMenu}
        onItemPress={handleMenuItem}
        showSchedule
      />

      <FloatingCallFab mode="support" stackIndex={0} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  fixedTopBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: "transparent",
  },
  header: {
    backgroundColor: "transparent",
    elevation: 0,
    shadowOpacity: 0,
    borderBottomWidth: 0,
  },
  brandTitle: {
    color: colors.onDark,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  headerSpacer: {
    width: 48,
    height: 48,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  muted: {
    color: colors.textMuted,
    textAlign: "center",
  },
  scrollContent: {
    paddingBottom: 164,
  },
  hero: {
    minHeight: 300,
    backgroundColor: colors.secondary,
    paddingBottom: 34,
    overflow: "hidden",
    borderRadius: radii.xl,
  },
  heroGlow: {
    position: "absolute",
    right: -46,
    top: 22,
    width: 230,
    height: 230,
    borderRadius: 115,
    backgroundColor: colors.glow,
  },
  heroGlowSoft: {
    position: "absolute",
    left: -58,
    bottom: -36,
    width: 174,
    height: 174,
    borderRadius: 87,
    backgroundColor: colors.glowSoft,
  },
  heroVectorRing: {
    position: "absolute",
    right: 34,
    bottom: 28,
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
  },
  heroBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  heroBadgeText: {
    color: colors.primary,
    fontWeight: "700",
    marginLeft: 6,
    fontSize: 13,
  },
  heroBadgeMuted: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.09)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  heroBadgeMutedText: {
    color: colors.onDark,
    fontWeight: "700",
    marginLeft: 6,
    fontSize: 13,
  },
  heroGreeting: {
    color: colors.onDarkMuted,
    fontWeight: "700",
    fontSize: 17,
  },
  heroDoctorName: {
    color: colors.onDark,
    fontWeight: "800",
    fontSize: 42,
    lineHeight: 50,
    letterSpacing: -0.8,
    marginTop: 6,
  },
  heroQuote: {
    color: colors.onDarkMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 16,
    maxWidth: "90%",
  },
  welcomeInline: {
    marginTop: 24,
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
  },
  welcomeText: {
    color: colors.onDark,
    fontWeight: "600",
    fontSize: 14,
  },
  bodyContent: {
    marginTop: -34,
    gap: 16,
  },
  twoColumnLayout: {
    gap: 16,
  },
  twoColumnLayoutDesktop: {
    flexDirection: "row",
    gap: 20,
    minHeight: 0,
  },
  columnLeft: {
    flex: 1,
    gap: 16,
  },
  columnRight: {
    flex: 1,
    gap: 16,
  },
  highlightGrid: {
    gap: 12,
  },
  highlightGridDesktop: {
    flexDirection: "row",
  },
  highlightSurface: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: "#E4EBF7",
    paddingVertical: 16,
    paddingHorizontal: 12,
    shadowColor: "#233C70",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  highlightCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 86,
  },
  highlightIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  highlightValue: {
    color: "#0F1D39",
    fontSize: 32,
    fontWeight: "800",
    marginBottom: 4,
  },
  highlightValueSmall: {
    color: "#0F1D39",
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "800",
    textAlign: "center",
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  highlightLabel: {
    marginTop: 2,
    color: "#6B7A92",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  errorCard: {
    backgroundColor: "#FFF1F2",
    borderRadius: radii.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: "#FECDD3",
  },
  errorText: {
    color: "#9F1239",
    fontWeight: "600",
  },
  retryBtn: {
    marginTop: 10,
    alignSelf: "flex-start",
    backgroundColor: colors.white,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  retryText: {
    color: colors.primary,
    fontWeight: "700",
  },
  sectionLabel: {
    color: "#4A5975",
    fontWeight: "700",
    letterSpacing: 0.8,
    fontSize: 12,
    marginBottom: 12,
    marginLeft: 0,
    textTransform: "uppercase",
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: "#E4EBF7",
    shadowColor: "#233C70",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
    gap: 12,
  },
  appointmentRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: "#EDF2FA",
  },
  patientBadge: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: "#F1F5FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  patientBadgeText: {
    color: colors.primary,
    fontWeight: "800",
  },
  patientTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  patientName: {
    color: "#0F1D39",
    fontWeight: "800",
    flex: 1,
  },
  patientMeta: {
    color: "#65758D",
    marginTop: 4,
  },
  patientMode: {
    color: colors.primary,
    fontWeight: "700",
    marginTop: 5,
  },
  statusPill: {
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  inlineAction: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "#EDF2FA",
  },
  inlineActionText: {
    color: colors.primary,
    fontWeight: "700",
  },
  overviewCard: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: "#E4EBF7",
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#233C70",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  overviewCol: {
    flex: 1,
    alignItems: "center",
  },
  overviewLabel: {
    color: "#6C7A91",
    fontSize: 13,
    fontWeight: "600",
  },
  overviewValue: {
    marginTop: 10,
    color: "#0F1D39",
    fontSize: 28,
    fontWeight: "800",
  },
  overviewDivider: {
    width: 1,
    alignSelf: "stretch",
    backgroundColor: "#E9EEF7",
  },
  scheduleRow: {
    flexDirection: "row",
    paddingVertical: 14,
  },
  scheduleCard: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: "#E4EBF7",
    shadowColor: "#233C70",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  emptyState: {
    minHeight: 116,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
  },
  emptyStateCompact: {
    minHeight: 102,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyIconWrapSmall: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  emptyTitle: {
    color: "#0F1D39",
    fontWeight: "800",
    fontSize: 15,
    textAlign: "center",
  },
  schedulePatientBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  schedulePatientBadgeText: {
    color: colors.primary,
    fontWeight: "800",
  },
  scheduleDetails: {
    flex: 1,
  },
  scheduleTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  scheduleName: {
    color: "#0F1D39",
    fontWeight: "800",
    fontSize: 15,
    flex: 1,
  },
  scheduleMeta: {
    color: "#66758E",
    marginTop: 5,
  },
  scheduleMode: {
    color: colors.primary,
    fontWeight: "700",
    marginTop: 6,
  },
  scheduleDetailLine: {
    color: "#42536F",
    marginTop: 4,
    lineHeight: 19,
  },
  emptyText: {
    color: colors.textMuted,
    paddingTop: 6,
    textAlign: "center",
    fontSize: 13,
    lineHeight: 18,
  },
  snapshotCard: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E4EBF7",
    gap: 14,
    shadowColor: "#233C70",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  snapshotRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
  },
  snapshotIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  snapshotTextWrap: {
    flex: 1,
  },
  snapshotLabel: {
    color: "#6C7A91",
    fontSize: 13,
    fontWeight: "600",
  },
  snapshotValue: {
    color: "#24324E",
    fontWeight: "700",
    marginTop: 3,
    fontSize: 14,
  },
});