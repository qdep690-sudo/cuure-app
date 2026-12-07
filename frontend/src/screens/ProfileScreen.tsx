import React, { useContext } from "react";
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, Button, Divider, Surface, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { colors, radii } from "../styles/colors";
import IconBubble from "../components/common/IconBubble";
import FloatingCallFab from "../components/common/FloatingCallFab";
import { removeStoredAccount } from "../services/localAuthStorage";
import { deletePatientData } from "../services/providerApi";
import { UserContext } from "../context/UserContext";
import { useSession } from "../context/SessionContext";
import { SUPPORT_PHONE } from "../components/common/FloatingCallFab";
import { useResponsive } from "../styles/responsive";
import InfoSheet from "../components/common/InfoSheet";
import { confirmAction, notify } from "../utils/notify";
import { getPatientBookings } from "../services/bookingApi";
import { getNurseBookings } from "../services/nurseApi";
import { prescriptionApi } from "../services/api";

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
  action: "doctors" | "reports" | "home" | "alert" | "appointments" | "support" | "profile" | "privacy";
  alertTitle?: string;
  alertBody?: string;
  alertIcon?: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
};

const toDateKey = (raw: string) => String(raw).slice(0, 10);

const todayKey = () => {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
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
    alertIcon: "account-multiple-outline",
  },
];

const ACCOUNT_ROWS: MenuRow[] = [
  {
    id: "personal",
    icon: "account-outline",
    label: "Personal details",
    hint: "Name, phone & contact info",
    action: "profile",
  },
  {
    id: "payments",
    icon: "credit-card-outline",
    label: "Payments",
    hint: "Bills, receipts & methods",
    action: "alert",
    alertTitle: "Payments",
    alertBody: "Payment history will be available soon.",
    alertIcon: "credit-card-outline",
  },
  {
    id: "settings",
    icon: "cog-outline",
    label: "Settings",
    hint: "Notifications & preferences",
    action: "alert",
    alertTitle: "Settings",
    alertBody: "App settings will be available soon.",
    alertIcon: "cog-outline",
  },
  {
    id: "help",
    icon: "help-circle-outline",
    label: "Help & support",
    hint: "FAQs and WhatsApp help",
    action: "support",
  },
  {
    id: "privacy",
    icon: "shield-lock-outline",
    label: "Privacy & data",
    hint: "Consent, access, correction & deletion",
    action: "privacy",
  },
];

const ProfileScreen = () => {
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList>>();
  const layout = useResponsive();
  const userCtx = useContext(UserContext);
  const { session, switchAccount, enterAsPatient } = useSession();
  const [profileVisible, setProfileVisible] = React.useState(false);
  const [supportVisible, setSupportVisible] = React.useState(false);
  const [profileName, setProfileName] = React.useState("");
  const [profilePhone, setProfilePhone] = React.useState("");
  const [profileError, setProfileError] = React.useState("");
  const [expandedFaq, setExpandedFaq] = React.useState<number | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [info, setInfo] = React.useState<{
    title: string;
    message: string;
    icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  } | null>(null);
  const [stats, setStats] = React.useState<{ visits: number; upcoming: number; reports: number } | null>(null);
  const user = session?.role === "patient"
    ? { name: session.name, phone: session.phone || "+91 ··· ·····", membership: false }
    : userCtx?.user ?? { name: "Cuure Member", phone: "+91 ··· ·····", membership: false };

  const initials = user.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  const patientToken = session?.role === "patient" ? session.accessToken : "";
  const patientPhoneId = session?.role === "patient" ? session.phone : "";

  useFocusEffect(
    React.useCallback(() => {
      if (!patientToken) {
        setStats(null);
        return;
      }
      let cancelled = false;
      (async () => {
        try {
          const [doctorRows, nurseRows, reportRows] = await Promise.all([
            getPatientBookings(patientToken),
            getNurseBookings(patientToken).catch(() => []),
            prescriptionApi.getAll(patientToken || undefined).catch(() => []),
          ]);
          if (cancelled) return;
          const today = todayKey();
          const upcoming =
            doctorRows.filter((b) => toDateKey(b.date) >= today && !b.outcome).length +
            nurseRows.filter(
              (b) => toDateKey(b.date) >= today && String(b.status || "").toLowerCase() !== "cancelled"
            ).length;
          setStats({
            visits: doctorRows.length + nurseRows.length,
            upcoming,
            reports: reportRows.length,
          });
        } catch {
          if (!cancelled) setStats(null);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [patientToken, patientPhoneId])
  );

  const statText = (value?: number) => (stats && value !== undefined ? String(value) : "—");

  const handleRow = (row: MenuRow) => {
    switch (row.action) {
      case "profile":
        setProfileName(session?.role === "patient" ? session.name : user.name);
        setProfilePhone(session?.role === "patient" ? session.phone : user.phone.replace(/\D/g, "").slice(-10));
        setProfileError("");
        setProfileVisible(true);
        break;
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
      case "support":
        setSupportVisible(true);
        break;
      case "privacy":
        navigation.navigate("Home", { screen: "PrivacySettings" });
        break;
      case "alert":
        setInfo({
          title: row.alertTitle ?? row.label,
          message: row.alertBody ?? "",
          icon: row.alertIcon ?? "clock-outline",
        });
        break;
    }
  };

  const saveProfile = () => {
    const name = profileName.trim();
    const phone = profilePhone.replace(/\D/g, "");
    if (!name) {
      setProfileError("Name is required.");
      return;
    }
    if (!/^[0-9]{10}$/.test(phone)) {
      setProfileError("Phone number must contain exactly 10 digits.");
      return;
    }
    enterAsPatient({
      id: session?.role === "patient" ? session.id : undefined,
      email: session?.role === "patient" ? session.email : undefined,
      accessToken: session?.role === "patient" ? session.accessToken : undefined,
      name,
      phone,
    });
    setProfileVisible(false);
  };

  const openWhatsApp = async () => {
    const waUrl = `whatsapp://send?phone=91${SUPPORT_PHONE}`;
    const webUrl = `https://wa.me/91${SUPPORT_PHONE}`;
    try {
      const supported = await Linking.canOpenURL(waUrl);
      await Linking.openURL(supported ? waUrl : webUrl);
    } catch {
      await Linking.openURL(webUrl);
    }
  };

  const openCall = async () => {
    await Linking.openURL(`tel:${SUPPORT_PHONE}`);
  };

  const handleSwitchAccount = async () => {
    const ok = await confirmAction({
      title: "Switch account?",
      message: "Return to Continue as to open patient, doctor, or care staff home.",
      confirmText: "Switch",
      destructive: true,
    });
    if (ok) switchAccount();
  };

  const runDeleteAccount = async () => {
    if (session?.role !== "patient") return;
    setDeleting(true);
    try {
      const phone = session.phone || "";
      const result = await deletePatientData({ phone });
      removeStoredAccount(
        (account) => account.role === "patient" && account.phone.replace(/\D/g, "") === phone.replace(/\D/g, "")
      );
      switchAccount();
      notify(
        "Account deleted",
        `Removed ${result.deleted_doctor_bookings} doctor booking(s) and ${result.deleted_nurse_bookings} care booking(s).`
      );
    } catch (e: any) {
      notify("Delete failed", e?.message ?? "Could not delete your account data");
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAccount = async () => {
    const ok = await confirmAction({
      title: "Delete account",
      message:
        "Delete your patient account data from this device and remove matching booking records? This cannot be undone.",
      confirmText: "Delete",
      destructive: true,
    });
    if (ok) void runDeleteAccount();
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
        contentContainerStyle={[
          styles.scroll,
          {
            paddingHorizontal: layout.pad,
            maxWidth: layout.maxWidth,
            width: "100%",
            alignSelf: "center",
          },
        ]}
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
                color={user.membership ? colors.warning : colors.primary}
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
              {statText(stats?.visits)}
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
              {statText(stats?.reports)}
            </Text>
            <Text variant="labelSmall" style={styles.statLabel}>
              Reports
            </Text>
          </Surface>
          <Surface style={styles.statCard} elevation={1}>
            <IconBubble
              name="calendar-clock"
              size={18}
              style={styles.statIcon}
              backgroundColor={colors.accentSoft}
              color={colors.accentDark}
            />
            <Text variant="titleMedium" style={styles.statValue}>
              {statText(stats?.upcoming)}
            </Text>
            <Text variant="labelSmall" style={styles.statLabel}>
              Upcoming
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

        <Pressable
          style={[styles.logoutBtn, styles.deleteBtn, deleting && { opacity: 0.6 }]}
          onPress={handleDeleteAccount}
          disabled={deleting}
        >
          <MaterialCommunityIcons name="delete-outline" size={18} color={colors.danger} />
          <Text variant="titleSmall" style={styles.logoutText}>
            {deleting ? "Deleting account..." : "Delete account"}
          </Text>
        </Pressable>

        <Divider style={styles.footerDivider} />
        <Text variant="bodySmall" style={styles.footerMeta}>
          Cuure Health · Profile
        </Text>
      </ScrollView>
      <FloatingCallFab mode="emergency" stackIndex={0} />

      <Modal visible={profileVisible} transparent animationType="slide" onRequestClose={() => setProfileVisible(false)}>
        <KeyboardAvoidingView
          style={[styles.modalBackdrop, layout.isSmUp && styles.modalBackdropCentered]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setProfileVisible(false)} />
          <Surface style={[styles.modalCard, layout.isSmUp && styles.modalCardDesktop]} elevation={4}>
            <Text variant="titleLarge" style={styles.modalTitle}>Personal details</Text>
            <TextInput
              label="Name"
              value={profileName}
              onChangeText={(value) => { setProfileName(value); setProfileError(""); }}
              mode="outlined"
              style={styles.modalInput}
            />
            <TextInput
              label="Phone number"
              value={profilePhone}
              onChangeText={(value) => { setProfilePhone(value.replace(/\D/g, "").slice(0, 10)); setProfileError(""); }}
              keyboardType="phone-pad"
              mode="outlined"
              style={styles.modalInput}
            />
            {!!profileError && <Text style={styles.errorText}>{profileError}</Text>}
            <View style={styles.modalActions}>
              <Button onPress={() => setProfileVisible(false)}>Cancel</Button>
              <Button mode="contained" buttonColor={colors.primary} onPress={saveProfile}>Save changes</Button>
            </View>
          </Surface>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={supportVisible} transparent animationType="slide" onRequestClose={() => setSupportVisible(false)}>
        <View style={[styles.modalBackdrop, layout.isSmUp && styles.modalBackdropCentered]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSupportVisible(false)} />
          <Surface style={[styles.modalCard, styles.supportCard, layout.isSmUp && styles.modalCardDesktop]} elevation={4}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            <Text variant="titleLarge" style={styles.modalTitle}>Help & support</Text>
            <Text variant="bodyMedium" style={styles.modalHint}>Quick answers and direct help from Cuure support.</Text>
            {[
              ["How do I book a doctor?", "Open Doctors, choose a specialist, select a date and time, then confirm your booking."],
              ["Can I reschedule an appointment?", "Open Appointments from your profile and choose the reschedule option on an upcoming visit."],
              ["How do I contact support?", `Use WhatsApp or call ${SUPPORT_PHONE}.`],
            ].map(([question, answer], index) => (
              <Pressable key={question} style={styles.faqRow} onPress={() => setExpandedFaq(expandedFaq === index ? null : index)}>
                <View style={styles.faqHeader}>
                  <Text variant="titleSmall" style={styles.faqQuestion}>{question}</Text>
                  <MaterialCommunityIcons name={expandedFaq === index ? "chevron-up" : "chevron-down"} size={20} color={colors.gray} />
                </View>
                {expandedFaq === index && <Text variant="bodySmall" style={styles.faqAnswer}>{answer}</Text>}
              </Pressable>
            ))}
            <View style={styles.supportActions}>
              <Button mode="contained" icon="whatsapp" buttonColor="#25D366" onPress={openWhatsApp}>WhatsApp</Button>
              <Button mode="outlined" icon="phone" onPress={openCall}>Call {SUPPORT_PHONE}</Button>
            </View>
            <Button onPress={() => setSupportVisible(false)}>Close</Button>
            </ScrollView>
          </Surface>
        </View>
      </Modal>

      <InfoSheet
        visible={!!info}
        onClose={() => setInfo(null)}
        title={info?.title ?? ""}
        message={info?.message ?? ""}
        icon={info?.icon}
      />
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
    borderColor: colors.ring,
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
    backgroundColor: colors.onDarkSurface,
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
    backgroundColor: colors.dangerSoft,
    borderRadius: radii.md,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  deleteBtn: {
    marginTop: 10,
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
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: colors.overlay,
  },
  modalBackdropCentered: {
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCardDesktop: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "90%",
    borderRadius: radii.xl,
  },
  supportCard: {
    maxHeight: "88%",
  },
  modalCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: 20,
    gap: 12,
  },
  modalTitle: { color: colors.text, fontWeight: "700" },
  modalHint: { color: colors.textMuted },
  modalInput: { backgroundColor: colors.card },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 8 },
  errorText: { color: colors.danger, fontWeight: "600" },
  faqRow: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingVertical: 12 },
  faqHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  faqQuestion: { flex: 1, color: colors.text, fontWeight: "700" },
  faqAnswer: { color: colors.textMuted, lineHeight: 20, marginTop: 8 },
  supportActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
});
