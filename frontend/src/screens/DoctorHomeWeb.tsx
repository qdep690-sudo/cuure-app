import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Surface, Text, Button, useTheme, Divider } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";

import { useSession } from "../context/SessionContext";
import { getDoctorBookings, type DoctorBooking } from "../services/providerApi";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";
import { formatDoctorName } from "../utils/doctorName";
import FloatingCallFab from "../components/common/FloatingCallFab";

type TabParamList = {
  Home: undefined;
  Bookings: undefined;
  Account: undefined;
};

const formatDate = (raw: string) => {
  const d = new Date(`${raw.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
};

const greetingByHour = () => {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
};

const formatScreenDate = () =>
  new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

interface StatCardProps {
  label: string;
  value: string | number;
  icon: string;
  color?: string;
}

const StatCard: React.FC<StatCardProps> = ({ label, value, icon, color = colors.primary }) => {
  const theme = useTheme();
  return (
    <Surface style={[styles.statCard, { backgroundColor: theme.colors.surfaceVariant }]} elevation={0}>
      <View style={[styles.statIcon, { backgroundColor: color + "20" }]}>
        <MaterialCommunityIcons name={icon as any} size={24} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="bodySmall" style={styles.statLabel}>
          {label}
        </Text>
        <Text variant="headlineSmall" style={styles.statValue}>
          {value}
        </Text>
      </View>
    </Surface>
  );
};

interface UpcomingBookingProps {
  booking: DoctorBooking;
  onViewAppointments: () => void;
}

const UpcomingBookingCard: React.FC<UpcomingBookingProps> = ({ booking, onViewAppointments }) => {
  const theme = useTheme();
  return (
    <Surface style={[styles.bookingCard, { backgroundColor: theme.colors.surfaceVariant }]} elevation={0}>
      <View style={styles.bookingHeader}>
        <View>
          <Text variant="labelSmall" style={styles.bookingDate}>
            {formatDate(booking.date)} at {booking.slot}
          </Text>
          <Text variant="titleMedium" style={styles.bookingName}>
            {booking.patient_name}
          </Text>
        </View>
        <View style={[styles.modeBadge, { backgroundColor: colors.primary + "20" }]}>
          <MaterialCommunityIcons
            name={booking.mode === "Video" ? "video-outline" : "hospital-building"}
            size={16}
            color={colors.primary}
          />
          <Text variant="labelSmall" style={{ color: colors.primary, fontWeight: "600", marginLeft: 4 }}>
            {booking.mode}
          </Text>
        </View>
      </View>

      {booking.symptoms && (
        <>
          <Divider style={{ marginVertical: 12 }} />
          <Text variant="bodySmall" style={styles.symptoms}>
            {booking.symptoms}
          </Text>
        </>
      )}

      <View style={styles.bookingFooter}>
        <View
          style={[
            styles.statusBadge,
            {
              backgroundColor:
                booking.status === "completed"
                  ? colors.success + "20"
                  : colors.primary + "20",
            },
          ]}
        >
          <Text
            variant="labelSmall"
            style={{
              color: booking.status === "completed" ? colors.success : colors.primary,
              fontWeight: "600",
            }}
          >
            {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
          </Text>
        </View>
        <Button mode="text" onPress={onViewAppointments} compact>
          View All
        </Button>
      </View>
    </Surface>
  );
};

const DoctorHomeWeb = () => {
  const { session } = useSession();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList>>();
  const theme = useTheme();
  const layout = useResponsive();

  const [bookings, setBookings] = useState<DoctorBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const providerId = session?.role === "doctor" ? session.id : "";
  const providerToken = session?.role === "doctor" ? session.accessToken : "";
  const doctorName = session?.role === "doctor" ? session.name : "Doctor";

  const loadBookings = useCallback(async () => {
    if (!providerId || !providerToken) return;
    try {
      const data = await getDoctorBookings(providerId, providerToken);
      setBookings(data);
    } catch (error) {
      console.error("Failed to load bookings:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [providerId, providerToken]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadBookings();
    }, [loadBookings])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadBookings();
  };

  // Statistics
  const stats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = bookings.filter((b) => b.date >= today && b.status !== "completed").length;
    const completed = bookings.filter((b) => b.status === "completed").length;
    const total = bookings.length;

    return { upcoming, completed, total };
  }, [bookings]);

  // Upcoming appointments
  const upcomingBookings = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return bookings
      .filter((b) => b.date >= today && b.status !== "completed")
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 3);
  }, [bookings]);

  const contentWidth = layout.isSmUp ? layout.maxWidth : "100%";

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Navy hero header */}
        <View
          style={[
            styles.heroOuter,
            {
              paddingHorizontal: layout.pad,
              maxWidth: contentWidth,
              alignSelf: "center",
              width: "100%",
            },
          ]}
        >
          <Surface style={styles.hero} elevation={0}>
            <View style={styles.heroGlow} />
            <View style={styles.heroGlowSoft} />
            <Text variant="headlineSmall" style={styles.greeting}>
              {greetingByHour()}, {formatDoctorName(doctorName)}
            </Text>
            <Text variant="bodySmall" style={styles.date}>
              {formatScreenDate()}
            </Text>
          </Surface>
        </View>

        {/* Content */}
        <View
          style={[
            styles.content,
            {
              paddingHorizontal: layout.pad,
              gap: layout.gap,
              maxWidth: contentWidth,
              alignSelf: "center",
              width: "100%",
            },
          ]}
        >
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={colors.primary} size="large" />
            </View>
          ) : (
            <>
              {/* Stats Cards */}
              <View style={[styles.statsGrid, { gap: layout.gap }]}>
                <StatCard
                  label="Total Bookings"
                  value={stats.total}
                  icon="calendar-check-outline"
                  color={colors.primary}
                />
                <StatCard
                  label="Upcoming"
                  value={stats.upcoming}
                  icon="calendar-outline"
                  color="#0EA5E9"
                />
                <StatCard
                  label="Completed"
                  value={stats.completed}
                  icon="check-circle-outline"
                  color={colors.success}
                />
              </View>

              {/* Upcoming Appointments Section */}
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text variant="titleMedium" style={styles.sectionTitle}>
                    Upcoming Appointments
                  </Text>
                  {upcomingBookings.length > 0 && (
                    <Button
                      mode="text"
                      compact
                      onPress={() => navigation.navigate("Bookings")}
                    >
                      View All
                    </Button>
                  )}
                </View>

                {upcomingBookings.length > 0 ? (
                  <View style={[styles.bookingsList, { gap: layout.gap }]}>
                    {upcomingBookings.map((booking) => (
                      <UpcomingBookingCard
                        key={booking.id}
                        booking={booking}
                        onViewAppointments={() => navigation.navigate("Bookings")}
                      />
                    ))}
                  </View>
                ) : (
                  <Surface
                    style={[styles.emptyState, { backgroundColor: theme.colors.surfaceVariant }]}
                    elevation={0}
                  >
                    <MaterialCommunityIcons
                      name="calendar-outline"
                      size={48}
                      color={colors.textMuted}
                    />
                    <Text variant="bodyMedium" style={styles.emptyText}>
                      No upcoming appointments
                    </Text>
                    <Text variant="bodySmall" style={styles.emptyHint}>
                      Check back later for new bookings
                    </Text>
                  </Surface>
                )}
              </View>

              {/* Quick Actions */}
              <View style={styles.section}>
                <Text variant="titleMedium" style={styles.sectionTitle}>
                  Quick Actions
                </Text>
                <View style={[styles.actionGrid, { gap: layout.gap }]}>
                  <Button
                    mode="outlined"
                    onPress={() => navigation.navigate("Bookings")}
                    icon="calendar-check-outline"
                    style={{ flex: 1 }}
                  >
                    All Appointments
                  </Button>
                  <Button
                    mode="outlined"
                    onPress={() => navigation.navigate("Account")}
                    icon="account-outline"
                    style={{ flex: 1 }}
                  >
                    Profile
                  </Button>
                </View>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <FloatingCallFab mode="emergency" stackIndex={1} />
    </SafeAreaView>
  );
};

export default DoctorHomeWeb;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  heroOuter: {
    paddingTop: 8,
    paddingBottom: 4,
  },
  hero: {
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    paddingHorizontal: 24,
    paddingVertical: 28,
    overflow: "hidden",
  },
  heroGlow: {
    position: "absolute",
    right: -46,
    top: -46,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: colors.glow,
  },
  heroGlowSoft: {
    position: "absolute",
    left: -50,
    bottom: -50,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.glowSoft,
  },
  greeting: {
    fontWeight: "700",
    letterSpacing: -0.4,
    color: colors.onDark,
  },
  date: {
    marginTop: 4,
    color: colors.onDarkMuted,
  },
  content: {
    flexDirection: "column",
    paddingVertical: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    minHeight: 300,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  statCard: {
    flex: 1,
    minWidth: 140,
    borderRadius: radii.lg,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  statIcon: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
  },
  statLabel: {
    color: colors.textMuted,
    marginBottom: 4,
  },
  statValue: {
    fontWeight: "700",
    fontSize: 24,
  },
  section: {
    marginTop: 8,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    fontWeight: "700",
  },
  bookingsList: {
    flexDirection: "column",
  },
  bookingCard: {
    borderRadius: radii.lg,
    padding: 16,
  },
  bookingHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  bookingDate: {
    color: colors.textMuted,
    marginBottom: 4,
  },
  bookingName: {
    fontWeight: "600",
  },
  modeBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: radii.md,
  },
  symptoms: {
    color: colors.text,
    lineHeight: 20,
  },
  bookingFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: radii.md,
  },
  emptyState: {
    borderRadius: radii.lg,
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 200,
  },
  emptyText: {
    marginTop: 16,
    fontWeight: "600",
  },
  emptyHint: {
    marginTop: 4,
    color: colors.textMuted,
  },
  actionGrid: {
    flexDirection: "row",
    gap: 12,
    flexWrap: "wrap",
  },
});
