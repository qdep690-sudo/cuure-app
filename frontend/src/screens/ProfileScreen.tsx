import React, { useContext } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, Divider, Surface, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { colors, radii } from "../styles/colors";
import IconBubble from "../components/common/IconBubble";
import FloatingCallFab from "../components/common/FloatingCallFab";
import { UserContext } from "../context/UserContext";
import { useSession } from "../context/SessionContext";

type TabParamList = {
  Home: undefined | { screen?: string };
  Doctor: undefined;
  Care: undefined;
  Profile: undefined;
};

type MenuRow = {
  id: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  label: string;
  hint: string;
  action: "doctors" | "reports" | "home" | "alert" | "appointments";
  alertTitle?: string;
  alertBody?: string;
};

const CARE_ROWS: MenuRow[] = [
  {
    id: "appointments",
    icon: "calendar-month-outline",
    label: "Appointments",
    hint: "Upcoming visits & history",
    action: "appointments",
  },
  {
    id: "records",
    icon: "file-document-outline",
    label: "Medical records",
    hint: "Prescriptions & lab reports",
    action: "reports",
  },
  {
    id: "family",
    icon: "account-multiple-outline",
    label: "Family members",
    hint: "Manage linked profiles",
    action: "alert",
    alertTitle: "Family members",
    alertBody: "Family profile linking will be available soon.",
  },
];

const ACCOUNT_ROWS: MenuRow[] = [
  {
    id: "personal",
    icon: "account-outline",
    label: "Personal details",
    hint: "Name, phone & contact info",
    action: "alert",
    alertTitle: "Personal details",
    alertBody: "Profile editing will be available soon.",
  },
  {
    id: "payments",
    icon: "credit-card-outline",
    label: "Payments",
    hint: "Bills, receipts & methods",
    action: "alert",
    alertTitle: "Payments",
    alertBody: "Payment history will be available soon.",
  },
  {
    id: "settings",
    icon: "cog-outline",
    label: "Settings",
    hint: "Notifications & preferences",
    action: "alert",
    alertTitle: "Settings",
    alertBody: "App settings will be available soon.",
  },
  {
    id: "help",
    icon: "help-circle-outline",
    label: "Help & support",
    hint: "FAQs and WhatsApp help",
    action: "home",
  },
];

const ProfileScreen = () => {
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList>>();
  const userCtx = useContext(UserContext);
  const { session, switchAccount } = useSession();
  const user = userCtx?.user ?? {
    name: session?.role === "patient" ? session.name : "Cuure Member",
    phone: session?.role === "patient" ? session.phone || "+91 ··· ·····" : "+91 ··· ·····",
    membership: false,
  };

  const initials = user.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  const handleRow = (row: MenuRow) => {
    switch (row.action) {
      case "appointments":
        navigation.navigate("Home", { screen: "AppointmentsHistory" });
        break;
      case "doctors":
        navigation.navigate("Doctor");
        break;
      case "reports":
        navigation.navigate("Home", { screen: "PrescriptionsReports" });
        break;
      case "home":
        navigation.navigate("Home");
        break;
      case "alert":
        Alert.alert(row.alertTitle ?? row.label, row.alertBody ?? "");
        break;
    }
  };

  const handleSwitchAccount = () => {
    // Alert.alert button callbacks are unreliable on web — confirm then switch.
    if (Platform.OS === "web") {
      const ok =
        typeof window === "undefined" ||
        window.confirm(
          "Switch account?\n\nReturn to Continue as to open patient, doctor, or care staff home."
        );
      if (ok) switchAccount();
      return;
    }
    Alert.alert(
      "Switch account",
      "Return to Continue as to open patient, doctor, or care staff home?",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Switch", style: "destructive", onPress: () => switchAccount() },
      ]
    );
  };

  const renderRow = (row: MenuRow, isLast: boolean) => (
    <Pressable
      key={row.id}
      style={[styles.row, !isLast && styles.rowBorder]}
      onPress={() => handleRow(row)}
      accessibilityRole="button"
      accessibilityLabel={row.label}
    >
      <IconBubble name={row.icon} size={20} style={styles.rowIcon} />
      <View style={styles.rowText}>
        <Text variant="titleSmall" style={styles.rowLabel}>
          {row.label}
        </Text>
        <Text variant="bodySmall" style={styles.rowHint}>
          {row.hint}
        </Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.gray} />
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Navy hero */}
        <Surface style={styles.hero} elevation={0}>
          <View style={styles.heroGlow} />
          <View style={styles.heroRing} />

          <View style={styles.heroTop}>
            <Avatar.Text
              size={64}
              label={initials || "CU"}
              style={styles.avatar}
              labelStyle={styles.avatarLabel}
            />
            <View style={{ flex: 1 }}>
              <Text variant="labelMedium" style={styles.heroKicker}>
                YOUR ACCOUNT
              </Text>
              <Text variant="headlineSmall" style={styles.heroName}>
                {user.name}
              </Text>
              <Text variant="bodyMedium" style={styles.heroPhone}>
                {user.phone}
              </Text>
            </View>
          </View>

          <View style={styles.badgeRow}>
            <View style={styles.memberBadge}>
              <MaterialCommunityIcons
                name={user.membership ? "crown" : "shield-check-outline"}
                size={14}
                color={user.membership ? "#F59E0B" : colors.primary}
              />
              <Text variant="labelSmall" style={styles.memberBadgeText}>
                {user.membership ? "Premium member" : "Cuure member"}
              </Text>
            </View>
            <View style={styles.verifiedBadge}>
              <MaterialCommunityIcons name="check-decagram" size={14} color={colors.success} />
              <Text variant="labelSmall" style={styles.verifiedText}>
                Verified
              </Text>
            </View>
          </View>
        </Surface>

        {/* Quick stats */}
        <View style={styles.statsRow}>
          <Surface style={styles.statCard} elevation={1}>
            <IconBubble name="calendar-check" size={18} style={styles.statIcon} />
            <Text variant="titleMedium" style={styles.statValue}>
              —
            </Text>
            <Text variant="labelSmall" style={styles.statLabel}>
              Visits
            </Text>
          </Surface>
          <Surface style={styles.statCard} elevation={1}>
            <IconBubble
              name="file-document-outline"
              size={18}
              style={styles.statIcon}
              backgroundColor={colors.skySoft}
              color={colors.sky}
            />
            <Text variant="titleMedium" style={styles.statValue}>
              —
            </Text>
            <Text variant="labelSmall" style={styles.statLabel}>
              Reports
            </Text>
          </Surface>
          <Surface style={styles.statCard} elevation={1}>
            <IconBubble
              name="heart-pulse"
              size={18}
              style={styles.statIcon}
              backgroundColor={colors.successSoft}
              color={colors.successDark}
            />
            <Text variant="titleMedium" style={styles.statValue}>
              OK
            </Text>
            <Text variant="labelSmall" style={styles.statLabel}>
              Health
            </Text>
          </Surface>
        </View>

        {/* Care section */}
        <Text variant="labelLarge" style={styles.sectionLabel}>
          Care
        </Text>
        <Surface style={styles.card} elevation={1}>
          {CARE_ROWS.map((row, i) => renderRow(row, i === CARE_ROWS.length - 1))}
        </Surface>

        {/* Account section */}
        <Text variant="labelLarge" style={[styles.sectionLabel, { marginTop: 18 }]}>
          Account
        </Text>
        <Surface style={styles.card} elevation={1}>
          {ACCOUNT_ROWS.map((row, i) => renderRow(row, i === ACCOUNT_ROWS.length - 1))}
        </Surface>

        <Pressable style={styles.logoutBtn} onPress={handleSwitchAccount}>
          <MaterialCommunityIcons name="account-switch-outline" size={18} color={colors.danger} />
          <Text variant="titleSmall" style={styles.logoutText}>
            Switch account
          </Text>
        </Pressable>

        <Divider style={styles.footerDivider} />
        <Text variant="bodySmall" style={styles.footerMeta}>
          Cuure Health · Profile
        </Text>
      </ScrollView>
      <FloatingCallFab mode="emergency" stackIndex={0} />
    </SafeAreaView>
  );
};

export default ProfileScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    paddingHorizontal: 20,
    paddingBottom: 120,
    paddingTop: 8,
  },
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
  heroRing: {
    position: "absolute",
    right: 18,
    bottom: 18,
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: "rgba(47,107,255,0.4)",
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatar: {
    backgroundColor: colors.primarySoft,
  },
  avatarLabel: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 20,
  },
  heroKicker: {
    color: colors.onDarkFaint,
    letterSpacing: 0.8,
    fontWeight: "700",
  },
  heroName: {
    color: colors.onDark,
    fontWeight: "700",
    letterSpacing: -0.4,
    marginTop: 2,
  },
  heroPhone: {
    color: colors.onDarkMuted,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 16,
  },
  memberBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  memberBadgeText: {
    color: colors.onDark,
    fontWeight: "700",
  },
  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.successSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  verifiedText: {
    color: colors.successDark,
    fontWeight: "700",
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    marginBottom: 8,
  },
  statValue: {
    fontWeight: "700",
    color: colors.text,
  },
  statLabel: {
    color: colors.textMuted,
    fontWeight: "600",
    marginTop: 2,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 8,
    marginLeft: 4,
    marginTop: 10,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 12,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
  },
  rowText: {
    flex: 1,
    gap: 1,
  },
  rowLabel: {
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.2,
  },
  rowHint: {
    color: colors.textMuted,
  },
  logoutBtn: {
    marginTop: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    borderRadius: radii.md,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  logoutText: {
    color: colors.danger,
    fontWeight: "700",
  },
  footerDivider: {
    marginTop: 20,
    marginBottom: 10,
    backgroundColor: colors.border,
  },
  footerMeta: {
    textAlign: "center",
    color: colors.gray,
    marginBottom: 4,
  },
});
