import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, Divider, Surface, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { useSession } from "../context/SessionContext";
import IconBubble from "../components/common/IconBubble";
import FloatingCallFab from "../components/common/FloatingCallFab";
import {
  getCareBookings,
  getCareProfile,
  getDoctorBookings,
  getDoctorProfile,
  type ProviderProfile,
} from "../services/providerApi";
import { colors, radii } from "../styles/colors";

type ProviderTabs = {
  Bookings: undefined;
  Account: undefined;
};

type MenuRow = {
  id: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  label: string;
  hint: string;
  onPress: () => void;
};

const toDateKey = (raw: string) => String(raw).slice(0, 10);

const todayKey = () => {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
};

const ProviderProfileScreen = () => {
  const { session, switchAccount } = useSession();
  const navigation = useNavigation<BottomTabNavigationProp<ProviderTabs>>();
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [totalBookings, setTotalBookings] = useState(0);
  const [todayBookings, setTodayBookings] = useState(0);

  const isDoctor = session?.role === "doctor";

  const load = useCallback(async () => {
    if (!session || session.role === "patient") return;
    setError("");
    try {
      const [p, bookings] = await Promise.all([
        session.role === "doctor"
          ? getDoctorProfile(session.id)
          : getCareProfile(session.id),
        session.role === "doctor"
          ? getDoctorBookings(session.id)
          : getCareBookings(session.id),
      ]);
      setProfile(
        p ?? {
          role: session.role,
          id: session.id,
          name: session.name,
          email: session.email,
          title: session.title,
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
      setTotalBookings(bookings.length);
      const today = todayKey();
      setTodayBookings(bookings.filter((b) => toDateKey(b.date) === today).length);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load profile");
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

  const handleSwitchAccount = () => {
    if (Platform.OS === "web") {
      const ok =
        typeof window === "undefined" ||
        window.confirm("Switch account and return to Continue as?");
      if (ok) switchAccount();
      return;
    }
    Alert.alert("Switch account", "Return to Continue as?", [
      { text: "Cancel", style: "cancel" },
      { text: "Switch", style: "destructive", onPress: () => switchAccount() },
    ]);
  };

  const notify = (title: string, body: string) => {
    if (Platform.OS === "web") window.alert(`${title}\n\n${body}`);
    else Alert.alert(title, body);
  };

  const workRows: MenuRow[] = useMemo(
    () => [
      {
        id: "bookings",
        icon: isDoctor ? "calendar-month-outline" : "clipboard-list-outline",
        label: isDoctor ? "My appointments" : "My care jobs",
        hint: `${todayBookings} today · ${totalBookings} total`,
        onPress: () => navigation.navigate("Bookings"),
      },
      {
        id: "hours",
        icon: "clock-outline",
        label: "Working hours",
        hint:
          profile?.availableFrom && profile?.availableTo
            ? `${profile.availableFrom} – ${profile.availableTo}`
            : "Hours not set",
        onPress: () =>
          notify(
            "Working hours",
            profile?.availableFrom && profile?.availableTo
              ? `Available ${profile.availableFrom} – ${profile.availableTo}`
              : "Working hours will be editable soon."
          ),
      },
      {
        id: "clinic",
        icon: "hospital-building",
        label: isDoctor ? "Clinic / practice" : "Service area",
        hint: profile?.clinic || "Not set",
        onPress: () =>
          notify(
            isDoctor ? "Clinic" : "Service area",
            profile?.clinic || "Location details will be editable soon."
          ),
      },
    ],
    [isDoctor, todayBookings, totalBookings, profile, navigation]
  );

  const accountRows: MenuRow[] = useMemo(
    () => [
      {
        id: "contact",
        icon: "email-outline",
        label: "Contact email",
        hint: profile?.email || "No email on file",
        onPress: () =>
          notify("Contact", profile?.email || "No email on file for this account."),
      },
      {
        id: "fees",
        icon: "currency-inr",
        label: isDoctor ? "Consultation fee" : "Care session fee",
        hint: profile?.fee ? `₹${profile.fee}` : "On request",
        onPress: () =>
          notify("Fees", profile?.fee ? `Current fee: ₹${profile.fee}` : "Fee not set."),
      },
      {
        id: "settings",
        icon: "cog-outline",
        label: "Settings",
        hint: "Notifications & preferences",
        onPress: () => notify("Settings", "Provider settings will be available soon."),
      },
      {
        id: "help",
        icon: "help-circle-outline",
        label: "Help & support",
        hint: "FAQs for providers",
        onPress: () =>
          notify("Help", "Reach Cuure support for provider account help."),
      },
    ],
    [profile, session, isDoctor]
  );

  if (!session || session.role === "patient") {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.muted}>Provider session required</Text>
      </SafeAreaView>
    );
  }

  const display = profile ?? {
    name: session.name,
    title: session.title,
    email: session.email,
    id: session.id,
    initials: "",
    rating: 0,
    fee: 0,
    recommendation: 0,
    experienceYears: 0,
    experienceMonths: 0,
    about: "",
    clinic: "",
    availableFrom: "",
    availableTo: "",
  };

  const initials =
    display.initials ||
    display.name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") ||
    "PR";

  const expLabel =
    display.experienceYears || display.experienceMonths
      ? `${display.experienceYears}y${
          display.experienceMonths ? ` ${display.experienceMonths}m` : ""
        }`
      : "—";

  const renderRow = (row: MenuRow, isLast: boolean) => (
    <Pressable
      key={row.id}
      style={[styles.row, !isLast && styles.rowBorder]}
      onPress={row.onPress}
    >
      <IconBubble name={row.icon} size={20} style={styles.rowIcon} />
      <View style={styles.rowText}>
        <Text variant="titleSmall" style={styles.rowLabel}>
          {row.label}
        </Text>
        <Text variant="bodySmall" style={styles.rowHint} numberOfLines={1}>
          {row.hint}
        </Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.gray} />
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {loading && !profile ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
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
          <Surface style={styles.hero} elevation={0}>
            <View style={styles.heroGlow} />
            <View style={styles.heroTop}>
              <Avatar.Text
                size={64}
                label={initials}
                style={styles.avatar}
                labelStyle={styles.avatarLabel}
              />
              <View style={{ flex: 1 }}>
                <Text variant="labelMedium" style={styles.heroKicker}>
                  {isDoctor ? "DOCTOR PROFILE" : "CARE PROFILE"}
                </Text>
                <Text variant="headlineSmall" style={styles.heroName}>
                  {display.name}
                </Text>
                <Text variant="bodyMedium" style={styles.heroSub}>
                  {display.title}
                </Text>
                {!!display.email && (
                  <Text variant="bodySmall" style={styles.heroEmail}>
                    {display.email}
                  </Text>
                )}
              </View>
            </View>

            <View style={styles.badgeRow}>
              <View style={styles.memberBadge}>
                <MaterialCommunityIcons
                  name={isDoctor ? "stethoscope" : "hand-heart"}
                  size={14}
                  color={colors.primary}
                />
                <Text variant="labelSmall" style={styles.memberBadgeText}>
                  {isDoctor ? "Verified doctor" : display.title || "Care staff"}
                </Text>
              </View>
              <View style={styles.verifiedBadge}>
                <MaterialCommunityIcons name="check-decagram" size={14} color={colors.success} />
                <Text variant="labelSmall" style={styles.verifiedText}>
                  Active
                </Text>
              </View>
            </View>
          </Surface>

          {!!error && <Text style={styles.error}>{error}</Text>}

          <View style={styles.statsRow}>
            <Surface style={styles.statCard} elevation={1}>
              <IconBubble name="star" size={16} color="#D97706" backgroundColor="#FFF7ED" />
              <Text variant="titleMedium" style={styles.statValue}>
                {display.rating ? display.rating.toFixed(1) : "—"}
              </Text>
              <Text variant="labelSmall" style={styles.statLabel}>
                Rating
              </Text>
            </Surface>
            <Surface style={styles.statCard} elevation={1}>
              <IconBubble name="briefcase-outline" size={16} />
              <Text variant="titleMedium" style={styles.statValue}>
                {expLabel}
              </Text>
              <Text variant="labelSmall" style={styles.statLabel}>
                Experience
              </Text>
            </Surface>
            <Surface style={styles.statCard} elevation={1}>
              <IconBubble
                name="calendar-check"
                size={16}
                backgroundColor={colors.successSoft}
                color={colors.successDark}
              />
              <Text variant="titleMedium" style={styles.statValue}>
                {todayBookings}
              </Text>
              <Text variant="labelSmall" style={styles.statLabel}>
                Today
              </Text>
            </Surface>
          </View>

          {(!!display.about || !!display.clinic) && (
            <>
              <Text variant="labelLarge" style={styles.sectionLabel}>
                About
              </Text>
              <Surface style={styles.card} elevation={1}>
                {!!display.about && (
                  <Text variant="bodyMedium" style={styles.aboutText}>
                    {display.about}
                  </Text>
                )}
                {!!display.clinic && (
                  <View style={[styles.infoLine, !!display.about && { marginTop: 12 }]}>
                    <MaterialCommunityIcons
                      name="map-marker-outline"
                      size={16}
                      color={colors.primary}
                    />
                    <Text variant="bodyMedium" style={styles.infoText}>
                      {display.clinic}
                    </Text>
                  </View>
                )}
                {!!display.recommendation && (
                  <View style={styles.infoLine}>
                    <MaterialCommunityIcons
                      name="thumb-up-outline"
                      size={16}
                      color={colors.primary}
                    />
                    <Text variant="bodyMedium" style={styles.infoText}>
                      {display.recommendation}% patient recommendation
                    </Text>
                  </View>
                )}
                <View style={styles.infoLine}>
                  <MaterialCommunityIcons name="identifier" size={16} color={colors.primary} />
                  <Text variant="bodyMedium" style={styles.infoText}>
                    ID · {display.id}
                  </Text>
                </View>
              </Surface>
            </>
          )}

          <Text variant="labelLarge" style={styles.sectionLabel}>
            Work
          </Text>
          <Surface style={styles.card} elevation={1}>
            {workRows.map((row, i) => renderRow(row, i === workRows.length - 1))}
          </Surface>

          <Text variant="labelLarge" style={[styles.sectionLabel, { marginTop: 18 }]}>
            Account
          </Text>
          <Surface style={styles.card} elevation={1}>
            {accountRows.map((row, i) => renderRow(row, i === accountRows.length - 1))}
          </Surface>

          <Pressable style={styles.logoutBtn} onPress={handleSwitchAccount}>
            <MaterialCommunityIcons name="account-switch-outline" size={18} color={colors.danger} />
            <Text variant="titleSmall" style={styles.logoutText}>
              Switch account
            </Text>
          </Pressable>

          <Divider style={styles.footerDivider} />
          <Text variant="bodySmall" style={styles.footerMeta}>
            Cuure Health · {isDoctor ? "Doctor" : "Care"} profile
          </Text>
        </ScrollView>
      )}
      <FloatingCallFab mode="support" stackIndex={0} />
    </SafeAreaView>
  );
};

export default ProviderProfileScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  muted: { color: colors.textMuted, marginTop: 40, textAlign: "center" },
  scroll: { paddingHorizontal: 20, paddingBottom: 120, paddingTop: 8 },
  hero: {
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 18,
    overflow: "hidden",
    marginBottom: 14,
  },
  heroGlow: {
    position: "absolute",
    right: -40,
    top: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.glow,
  },
  heroTop: { flexDirection: "row", alignItems: "center" },
  avatar: { backgroundColor: colors.primarySoft, marginRight: 14 },
  avatarLabel: { color: colors.primary, fontWeight: "800", fontSize: 20 },
  heroKicker: {
    color: colors.onDarkFaint,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  heroName: { color: colors.onDark, fontWeight: "800", marginTop: 2 },
  heroSub: { color: colors.onDarkMuted, marginTop: 2 },
  heroEmail: { color: colors.onDarkFaint, marginTop: 4 },
  badgeRow: { flexDirection: "row", marginTop: 14, flexWrap: "wrap" },
  memberBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    marginRight: 8,
  },
  memberBadgeText: { color: colors.onDark, fontWeight: "700", marginLeft: 6 },
  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.successSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  verifiedText: { color: colors.successDark, fontWeight: "700", marginLeft: 6 },
  error: { color: colors.danger, marginBottom: 8 },
  statsRow: { flexDirection: "row", justifyContent: "space-between" },
  statCard: {
    width: "31.5%",
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "flex-start",
  },
  statValue: { fontWeight: "800", color: colors.text, marginTop: 8 },
  statLabel: { color: colors.textMuted, marginTop: 2 },
  sectionLabel: {
    color: colors.textMuted,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginTop: 18,
    marginBottom: 8,
    marginLeft: 2,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    paddingVertical: 4,
  },
  aboutText: { color: colors.text, paddingHorizontal: 16, paddingTop: 12, lineHeight: 22 },
  infoLine: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  infoText: { color: colors.text, marginLeft: 8, flex: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowIcon: { width: 36, height: 36, borderRadius: 12, marginRight: 12 },
  rowText: { flex: 1 },
  rowLabel: { fontWeight: "700", color: colors.text },
  rowHint: { color: colors.textMuted, marginTop: 2 },
  logoutBtn: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: radii.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  logoutText: { color: colors.danger, fontWeight: "700", marginLeft: 8 },
  footerDivider: { marginTop: 20, marginBottom: 10 },
  footerMeta: { textAlign: "center", color: colors.textMuted, marginBottom: 8 },
});
