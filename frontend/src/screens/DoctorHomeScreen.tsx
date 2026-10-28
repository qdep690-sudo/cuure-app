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

  const laterAppointments = useMemo(() => {
    const today = todayKey();
    return [...bookings]
      .filter((b) => toDateKey(b.date) > today && !isCompletedBooking(b) && statusTone(b).text !== "Cancelled")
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
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 8) }]}>
        <Appbar.Header
          style={styles.header}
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
        <ScrollView
          contentContainerStyle={styles.scrollContent}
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
          {/* Hero band: full width navy, content constrained */}
          <View style={styles.hero}>
            <View style={[styles.inner, { paddingHorizontal: responsivePad }]}>
              <View style={styles.heroRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initials(doctorName(display.name))}</Text>
                </View>
                <View style={styles.heroText}>
                  <Text style={styles.heroGreeting}>{greetingByHour()}</Text>
                  <Text style={styles.heroDoctorName} numberOfLines={1}>
                    {`Dr. ${doctorName(display.name)}`}
                  </Text>
                  <Text style={styles.heroMeta} numberOfLines={1}>
                    {`${display.title || "Doctor"}  •  ${formatScreenDateLine()}`}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={goToSchedule}
                style={({ pressed }) => [styles.shiftPill, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel="Manage schedule"
              >
                <MaterialCommunityIcons name="clock-outline" size={16} color={colors.onDarkMuted} />
                <Text style={styles.shiftText}>{shiftLabel}</Text>
                <View style={styles.shiftDivider} />
                <Text style={styles.shiftAction}>Manage</Text>
                <MaterialCommunityIcons name="chevron-right" size={16} color={colors.primaryMuted} />
              </Pressable>
            </View>
          </View>

          <View style={[styles.inner, styles.body, { paddingHorizontal: responsivePad }]}>
            {/* Stats */}
            <View style={styles.statsRow}>
              <StatTile
                icon="calendar-today"
                label="Today's visits"
                value={todaysSchedule.length}
                tint={colors.primary}
                bg={colors.primarySoft}
              />
              <StatTile
                icon="timer-sand"
                label="Pending"
                value={todayPending}
                tint="#B45309"
                bg="#FEF3C7"
              />
              <StatTile
                icon="check-circle-outline"
                label="Completed"
                value={todayCompleted}
                tint={colors.successDark}
                bg={colors.successSoft}
              />
            </View>

            {!!error && (
              <View style={styles.errorCard}>
                <Text style={styles.errorText}>{error}</Text>
                <Pressable style={styles.retryBtn} onPress={load}>
                  <Text style={styles.retryText}>Retry</Text>
                </Pressable>
              </View>
            )}

            <View style={[styles.columns, isMdUp && styles.columnsDesktop]}>
              {/* Today's schedule */}
              <View style={isMdUp ? styles.colMain : undefined}>
                <SectionHeader
                  title="Today's schedule"
                  actionLabel={todaysSchedule.length ? "All appointments" : undefined}
                  onAction={() => navigation.navigate("Bookings")}
                />
                <Surface style={styles.card} elevation={0}>
                  {todaysSchedule.length === 0 ? (
                    <EmptyState
                      icon="calendar-blank-outline"
                      title="No visits today"
                      text="New appointments will appear here."
                    />
                  ) : (
                    todaysSchedule.map((booking, index) => {
                      const tone = statusTone(booking);
                      return (
                        <Pressable
                          key={`${booking.id}-${index}`}
                          onPress={() =>
                            navigation.navigate("Bookings", { highlightBookingId: booking.id })
                          }
                          style={({ pressed }) => [
                            styles.row,
                            index !== todaysSchedule.length - 1 && styles.rowDivider,
                            pressed && styles.rowPressed,
                          ]}
                        >
                          <View style={styles.timeCol}>
                            <Text style={styles.timeText}>{booking.slot}</Text>
                          </View>
                          <View style={styles.rowBody}>
                            <Text style={styles.rowTitle} numberOfLines={1}>
                              {booking.patient_name}
                            </Text>
                            <Text style={styles.rowSub} numberOfLines={1}>
                              {[booking.mode || "Consultation", booking.symptoms]
                                .filter(Boolean)
                                .join("  •  ")}
                            </Text>
                          </View>
                          <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
                            <Text style={[styles.statusPillText, { color: tone.fg }]}>
                              {tone.text}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })
                  )}
                </Surface>
              </View>

              {/* Coming up */}
              <View style={isMdUp ? styles.colSide : undefined}>
                <SectionHeader
                  title="Coming up"
                  actionLabel={laterAppointments.length ? "View all" : undefined}
                  onAction={() => navigation.navigate("Bookings")}
                />
                <Surface style={styles.card} elevation={0}>
                  {laterAppointments.length === 0 ? (
                    <EmptyState
                      icon="calendar-clock-outline"
                      title="Nothing booked ahead"
                      text="Future confirmed visits will show here."
                    />
                  ) : (
                    laterAppointments.slice(0, 3).map((booking, idx, arr) => (
                      <Pressable
                        key={String(booking.id)}
                        onPress={() =>
                          navigation.navigate("Bookings", { highlightBookingId: booking.id })
                        }
                        style={({ pressed }) => [
                          styles.row,
                          idx !== arr.length - 1 && styles.rowDivider,
                          pressed && styles.rowPressed,
                        ]}
                      >
                        <View style={styles.avatarSmall}>
                          <Text style={styles.avatarSmallText}>{initials(booking.patient_name)}</Text>
                        </View>
                        <View style={styles.rowBody}>
                          <Text style={styles.rowTitle} numberOfLines={1}>
                            {booking.patient_name}
                          </Text>
                          <Text style={styles.rowSub} numberOfLines={1}>
                            {`${formatReadableDate(booking.date)}  •  ${booking.slot}`}
                          </Text>
                        </View>
                      </Pressable>
                    ))
                  )}
                </Surface>
              </View>
            </View>
          </View>
        </ScrollView>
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

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

function StatTile({
  icon,
  label,
  value,
  tint,
  bg,
}: {
  icon: IconName;
  label: string;
  value: number;
  tint: string;
  bg: string;
}) {
  return (
    <Surface style={styles.statTile} elevation={0}>
      <View style={[styles.statIcon, { backgroundColor: bg }]}>
        <MaterialCommunityIcons name={icon} size={18} color={tint} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </Surface>
  );
}

function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {!!actionLabel && (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

function EmptyState({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <MaterialCommunityIcons name={icon} size={22} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

const CARD_BORDER = colors.border;
const INK = "#0F1D39";

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    backgroundColor: colors.secondary,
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
    paddingBottom: 140,
  },
  inner: {
    width: "100%",
    maxWidth: CONTAINER_MAX,
    alignSelf: "center",
  },

  hero: {
    backgroundColor: colors.secondary,
    paddingTop: 8,
    paddingBottom: 56,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: colors.onDark,
    fontWeight: "800",
    fontSize: 20,
  },
  heroText: {
    flex: 1,
  },
  heroGreeting: {
    color: colors.onDarkMuted,
    fontSize: 14,
    fontWeight: "600",
  },
  heroDoctorName: {
    color: colors.onDark,
    fontWeight: "800",
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  heroMeta: {
    color: colors.onDarkFaint,
    fontSize: 13,
    marginTop: 2,
  },
  shiftPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 18,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  shiftText: {
    color: colors.onDark,
    fontSize: 13,
    fontWeight: "600",
  },
  shiftDivider: {
    width: 1,
    height: 14,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  shiftAction: {
    color: colors.primaryMuted,
    fontSize: 13,
    fontWeight: "700",
    marginRight: -4,
  },

  body: {
    marginTop: -32,
    gap: 24,
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
  },
  statTile: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  statValue: {
    color: INK,
    fontSize: 26,
    lineHeight: 30,
    fontWeight: "800",
  },
  statLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },

  columns: {
    gap: 24,
  },
  columnsDesktop: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  colMain: {
    flex: 3,
  },
  colSide: {
    flex: 2,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionTitle: {
    color: INK,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  sectionAction: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "700",
  },

  card: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  rowPressed: {
    backgroundColor: "#F7F9FC",
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.lightGray,
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    color: INK,
    fontSize: 15,
    fontWeight: "700",
  },
  rowSub: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 3,
  },
  timeCol: {
    minWidth: 68,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
  },
  timeText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "800",
  },
  avatarSmall: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarSmallText: {
    color: colors.primary,
    fontWeight: "800",
    fontSize: 13,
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

  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 28,
    paddingHorizontal: 16,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  emptyTitle: {
    color: INK,
    fontWeight: "700",
    fontSize: 15,
    textAlign: "center",
  },
  emptyText: {
    color: colors.textMuted,
    marginTop: 4,
    textAlign: "center",
    fontSize: 13,
    lineHeight: 18,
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
});
