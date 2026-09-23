import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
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
  deleteProviderAccount,
  getCareBookings,
  getCareProfile,
  getDoctorBookings,
  getDoctorProfile,
  updateDoctorProfile,
  updateCareProfile,
  type ProviderProfile,
} from "../services/providerApi";
import { removeStoredAccount } from "../services/localAuthStorage";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";
import ServiceAreaSelect from "../components/common/ServiceAreaSelect";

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

const withoutDoctorPrefix = (name: string) => name.replace(/^dr\.?\s*/i, "").trim() || name;

const safeProviderTitle = (value?: string, role?: string) => {
  const fallback = role === "doctor" ? "Doctor" : "Care staff";
  return String(value || fallback).trim() || fallback;
};

type DoctorEditForm = {
  name: string;
  email: string;
  specialization: string;
  clinic: string;
  fee: string;
  experienceYears: string;
  experienceMonths: string;
  about: string;
  serviceAreas: string[];
};

const emptyEditForm: DoctorEditForm = {
  name: "",
  email: "",
  specialization: "",
  clinic: "",
  fee: "",
  experienceYears: "",
  experienceMonths: "",
  about: "",
  serviceAreas: [],
};

const ProviderProfileScreen = () => {
  const { session, switchAccount, enterAsProvider } = useSession();
  const navigation = useNavigation<BottomTabNavigationProp<ProviderTabs>>();
  const layout = useResponsive();
  // Web/desktop only (min-width: 900px). Native + narrow web keep the existing mobile UI.
  const isWebDesktop = Platform.OS === "web" && layout.isMdUp;
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [totalBookings, setTotalBookings] = useState(0);
  const [todayBookings, setTodayBookings] = useState(0);
  const [editVisible, setEditVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editError, setEditError] = useState("");
  const [form, setForm] = useState<DoctorEditForm>(emptyEditForm);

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
          ? getDoctorBookings(session.id, session.accessToken)
          : getCareBookings(session.id, session.accessToken),
      ]);
      setProfile(
        p ?? {
          role: session.role,
          id: session.id,
          name: session.name || (session.role === "doctor" ? "Doctor" : "Care staff"),
          email: session.email || "",
          title: safeProviderTitle(session.title, session.role),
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

  const runDeleteAccount = async () => {
    if (!session || session.role === "patient") return;
    setDeleting(true);
    try {
      await deleteProviderAccount(session.accessToken);
      removeStoredAccount(
        (account) =>
          account.role === session.role &&
          ((account.providerLookup && account.providerLookup === session.id) ||
            (!!account.email && !!session.email && account.email.toLowerCase() === session.email.toLowerCase()))
      );
      switchAccount();
      if (Platform.OS === "web") {
        window.alert("Your provider account has been deleted.");
      } else {
        Alert.alert("Account deleted", "Your provider account has been deleted.");
      }
    } catch (e: any) {
      notify("Delete failed", e?.message ?? "Could not delete your account");
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAccount = () => {
    const message = "Delete this provider account and its related bookings? This cannot be undone.";
    if (Platform.OS === "web") {
      const ok = typeof window === "undefined" || window.confirm(message);
      if (ok) void runDeleteAccount();
      return;
    }
    Alert.alert("Delete account", message, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void runDeleteAccount() },
    ]);
  };

  const openEditProfile = () => {
    if (!session || session.role === "patient") return;
    setEditError("");
    setForm({
      name: profile?.name ?? session.name ?? "",
      email: profile?.email ?? session.email ?? "",
      specialization: profile?.title ?? session.title ?? "",
      clinic: profile?.clinic ?? "",
      fee: profile?.fee ? String(profile.fee) : "",
      experienceYears: profile?.experienceYears ? String(profile.experienceYears) : "0",
      experienceMonths: profile?.experienceMonths ? String(profile.experienceMonths) : "0",
      about: profile?.about ?? "",
      serviceAreas: profile?.serviceAreas ?? [],
    });
    setEditVisible(true);
  };

  const saveProfile = async () => {
    if (!session || session.role === "patient") return;
    if (!form.name.trim()) {
      setEditError("Full name is required");
      return;
    }
    if (!form.specialization.trim()) {
      setEditError("Specialization is required");
      return;
    }
    if (isDoctor && form.serviceAreas.length === 0) {
      setEditError("Please select at least one service area");
      return;
    }
    setSaving(true);
    setEditError("");
    try {
      // The id comes from the signed-in session, and the backend re-verifies ownership
      // from the bearer token before applying any change.
      const updateData = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        specialization: form.specialization.trim(),
        clinic: form.clinic.trim(),
        about: form.about.trim(),
        fee: form.fee.trim() ? Number(form.fee) : undefined,
        experience_years: form.experienceYears.trim() ? Number(form.experienceYears) : undefined,
        experience_months: form.experienceMonths.trim() ? Number(form.experienceMonths) : undefined,
        ...(isDoctor ? { service_areas: form.serviceAreas } : {}),
      };
      const updated = isDoctor
        ? await updateDoctorProfile(session.id, updateData, session.accessToken)
        : await updateCareProfile(session.id, updateData, session.accessToken);
      enterAsProvider(updated);
      setEditVisible(false);
      await load();
    } catch (e: any) {
      setEditError(e?.message ?? "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const workRows: MenuRow[] = useMemo(
    () => [
      {
        id: "bookings",
        icon: isDoctor ? "calendar-month-outline" : "clipboard-list-outline",
        label: "My appointments",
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

  const professionalRows: MenuRow[] = useMemo(
    () => [
      ...workRows,
      ...(isDoctor
        ? [
            {
              id: "service-areas",
              icon: "map-marker-radius" as const,
              label: "Service areas",
              hint:
                profile?.serviceAreas && profile.serviceAreas.length > 0
                  ? `${profile.serviceAreas.length} area${profile.serviceAreas.length === 1 ? "" : "s"} selected`
                  : "Not set — tap to select",
              onPress: openEditProfile,
            },
          ]
        : []),
      {
        id: "fees",
        icon: "currency-inr",
        label: isDoctor ? "Consultation fee" : "Care session fee",
        hint: profile?.fee ? `₹${profile.fee}` : "On request",
        onPress: () =>
          notify("Fees", profile?.fee ? `Current fee: ₹${profile.fee}` : "Fee not set."),
      },
    ],
    [workRows, isDoctor, profile]
  );

  const accountRows: MenuRow[] = useMemo(
    () => [
      ...(
        session?.role !== "patient"
        ? [
            {
              id: "edit-profile",
              icon: "account-edit-outline" as const,
              label: "Edit profile",
              hint: isDoctor
                ? "Update your name, specialization & details"
                : "Update your name, role & details",
              onPress: openEditProfile,
            },
          ]
        : []),
      {
        id: "contact",
        icon: "email-outline",
        label: "Contact email",
        hint: profile?.email || "No email on file",
        onPress: () =>
          notify("Contact", profile?.email || "No email on file for this account."),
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
    name: session.name || (session.role === "doctor" ? "Doctor" : "Care staff"),
    title: safeProviderTitle(session.title, session.role),
    email: session.email || "",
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
      style={[
        isWebDesktop ? webStyles.row : styles.row,
        !isLast && (isWebDesktop ? webStyles.rowBorder : styles.rowBorder),
      ]}
      onPress={row.onPress}
    >
      <IconBubble name={row.icon} size={20} style={isWebDesktop ? webStyles.rowIcon : styles.rowIcon} />
      <View style={isWebDesktop ? webStyles.rowText : styles.rowText}>
        <Text variant="titleSmall" style={isWebDesktop ? webStyles.rowLabel : styles.rowLabel}>
          {row.label}
        </Text>
        <Text
          variant="bodySmall"
          style={isWebDesktop ? webStyles.rowHint : styles.rowHint}
          numberOfLines={1}
        >
          {row.hint}
        </Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.gray} />
    </Pressable>
  );

  const desktopName = isDoctor ? `Dr. ${withoutDoctorPrefix(display.name)}` : display.name;
  const desktopSubtitle = display.email || display.title;
  const workSectionLabel = isDoctor ? "Practice" : "Care";

  const profileScroll = (
    <ScrollView
      contentContainerStyle={
        isWebDesktop
          ? [
              webStyles.scroll,
              {
                paddingHorizontal: layout.pad,
                maxWidth: layout.maxWidth,
                width: "100%",
                alignSelf: "center",
              },
            ]
          : styles.scroll
      }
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
      {isWebDesktop ? (
        <>
          <Surface style={webStyles.hero} elevation={0}>
            <View style={webStyles.heroGlow} />
            <View style={webStyles.heroRing} />
            <View style={webStyles.heroTop}>
              <Avatar.Text
                size={64}
                label={initials}
                style={webStyles.avatar}
                labelStyle={webStyles.avatarLabel}
              />
              <View style={{ flex: 1 }}>
                <Text variant="labelMedium" style={webStyles.heroKicker}>
                  YOUR ACCOUNT
                </Text>
                <Text variant="headlineSmall" style={webStyles.heroName}>
                  {desktopName}
                </Text>
                <Text variant="bodyMedium" style={webStyles.heroPhone}>
                  {desktopSubtitle}
                </Text>
              </View>
            </View>
            <View style={webStyles.badgeRow}>
              <View style={webStyles.memberBadge}>
                <MaterialCommunityIcons
                  name={isDoctor ? "stethoscope" : "hand-heart"}
                  size={14}
                  color={colors.primary}
                />
                <Text variant="labelSmall" style={webStyles.memberBadgeText}>
                  {isDoctor ? "Cuure doctor" : display.title || "Care staff"}
                </Text>
              </View>
              <View style={webStyles.verifiedBadge}>
                <MaterialCommunityIcons name="check-decagram" size={14} color={colors.success} />
                <Text variant="labelSmall" style={webStyles.verifiedText}>
                  Verified
                </Text>
              </View>
            </View>
          </Surface>

          {!!error && <Text style={styles.error}>{error}</Text>}

          <View style={webStyles.statsRow}>
            <Surface style={webStyles.statCard} elevation={1}>
              <IconBubble name="calendar-check" size={18} style={webStyles.statIcon} />
              <Text variant="titleMedium" style={webStyles.statValue}>
                {totalBookings || "—"}
              </Text>
              <Text variant="labelSmall" style={webStyles.statLabel}>
                Appointments
              </Text>
            </Surface>
            <Surface style={webStyles.statCard} elevation={1}>
              <IconBubble
                name="clipboard-text-outline"
                size={18}
                style={webStyles.statIcon}
                backgroundColor={colors.skySoft}
                color={colors.sky}
              />
              <Text variant="titleMedium" style={webStyles.statValue}>
                {todayBookings || "—"}
              </Text>
              <Text variant="labelSmall" style={webStyles.statLabel}>
                Today
              </Text>
            </Surface>
            <Surface style={webStyles.statCard} elevation={1}>
              <IconBubble
                name={isDoctor ? "star-outline" : "heart-pulse"}
                size={18}
                style={webStyles.statIcon}
                backgroundColor={colors.successSoft}
                color={colors.successDark}
              />
              <Text variant="titleMedium" style={webStyles.statValue}>
                {display.rating ? display.rating.toFixed(1) : "—"}
              </Text>
              <Text variant="labelSmall" style={webStyles.statLabel}>
                Rating
              </Text>
            </Surface>
          </View>

          <Text variant="labelLarge" style={webStyles.sectionLabel}>
            {workSectionLabel}
          </Text>
          <Surface style={webStyles.card} elevation={1}>
            {professionalRows.map((row, i) => renderRow(row, i === professionalRows.length - 1))}
          </Surface>

          <Text variant="labelLarge" style={[webStyles.sectionLabel, { marginTop: 18 }]}>
            Account
          </Text>
          <Surface style={webStyles.card} elevation={1}>
            {accountRows.map((row, i) => renderRow(row, i === accountRows.length - 1))}
          </Surface>

          <Pressable style={webStyles.logoutBtn} onPress={handleSwitchAccount}>
            <MaterialCommunityIcons name="account-switch-outline" size={18} color={colors.danger} />
            <Text variant="titleSmall" style={webStyles.logoutText}>
              Switch account
            </Text>
          </Pressable>

          <Pressable
            style={[webStyles.logoutBtn, webStyles.deleteBtn, deleting && { opacity: 0.6 }]}
            onPress={handleDeleteAccount}
            disabled={deleting}
          >
            <MaterialCommunityIcons name="delete-outline" size={18} color={colors.danger} />
            <Text variant="titleSmall" style={webStyles.logoutText}>
              {deleting ? "Deleting account..." : "Delete account"}
            </Text>
          </Pressable>

          <Divider style={webStyles.footerDivider} />
          <Text variant="bodySmall" style={webStyles.footerMeta}>
            Cuure Health · {isDoctor ? "Doctor" : "Care"} profile
          </Text>
        </>
      ) : (
        <>
          <Text variant="labelLarge" style={styles.pageTitle}>
            PROFILE
          </Text>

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
                <Text variant="headlineSmall" style={styles.heroName}>
                  {isDoctor ? `Dr. ${withoutDoctorPrefix(display.name)}` : display.name}
                </Text>
                <Text variant="bodyMedium" style={styles.heroSub}>
                  {display.title}
                </Text>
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

          <Text variant="labelLarge" style={styles.sectionLabel}>
            PROFESSIONAL INFORMATION
          </Text>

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
                name="stethoscope"
                size={16}
                backgroundColor="#EAF0FF"
                color={colors.primary}
              />
              <Text numberOfLines={2} style={styles.statValueCompact}>
                {display.title || "General"}
              </Text>
              <Text variant="labelSmall" style={styles.statLabel}>
                Specialization
              </Text>
            </Surface>
          </View>

          <Text variant="labelLarge" style={styles.sectionLabel}>
            ABOUT
          </Text>
          <Surface style={styles.card} elevation={1}>
            {!!display.about && (
              <Text variant="bodyMedium" style={styles.aboutText}>
                {display.about}
              </Text>
            )}
            {!display.about && (
              <Text variant="bodyMedium" style={styles.aboutTextMuted}>
                Professional biography will appear here.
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

          <Text variant="labelLarge" style={styles.sectionLabel}>
            PROFESSIONAL DETAILS
          </Text>
          <Surface style={styles.card} elevation={1}>
            {professionalRows.map((row, i) => renderRow(row, i === professionalRows.length - 1))}
          </Surface>

          <Text variant="labelLarge" style={[styles.sectionLabel, { marginTop: 18 }]}>
            ACCOUNT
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
            Cuure Health · {isDoctor ? "Doctor" : "Care"} profile
          </Text>
        </>
      )}
    </ScrollView>
  );

  return (
    <SafeAreaView style={[styles.container, isWebDesktop && webStyles.container]} edges={["top"]}>
      {loading && !profile ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        profileScroll
      )}
      {editVisible && (
        <Modal
          visible={editVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setEditVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <Surface style={styles.modalCard} elevation={3}>
              <Text variant="titleMedium" style={styles.modalTitle}>
                Edit profile
              </Text>
              <ScrollView
                style={styles.modalScroll}
                contentContainerStyle={styles.modalScrollContent}
                showsVerticalScrollIndicator={false}
              >
                <Text style={styles.modalHint}>
                  {isDoctor ? "Doctor" : "Nurse / caretaker"} ID · {display.id}
                </Text>

                {(
                  [
                    { key: "name", label: "Full name", keyboard: "default" },
                    { key: "email", label: "Email", keyboard: "email-address" },
                    {
                      key: "specialization",
                      label: isDoctor ? "Specialization" : "Role",
                      keyboard: "default",
                    },
                    { key: "clinic", label: "Clinic / practice", keyboard: "default" },
                    { key: "fee", label: "Consultation fee (₹)", keyboard: "numeric" },
                    { key: "experienceYears", label: "Experience (years)", keyboard: "numeric" },
                    { key: "experienceMonths", label: "Experience (months)", keyboard: "numeric" },
                  ] as const
                ).map((field) => (
                  <View key={field.key}>
                    <Text style={styles.modalLabel}>{field.label}</Text>
                    <TextInput
                      value={form[field.key]}
                      onChangeText={(v) => setForm((prev) => ({ ...prev, [field.key]: v }))}
                      style={styles.modalInput}
                      keyboardType={field.keyboard}
                      autoCapitalize={field.key === "email" ? "none" : "sentences"}
                      placeholderTextColor={colors.gray}
                    />
                  </View>
                ))}

                <Text style={styles.modalLabel}>About</Text>
                <TextInput
                  value={form.about}
                  onChangeText={(v) => setForm((prev) => ({ ...prev, about: v }))}
                  style={[styles.modalInput, styles.modalTextarea]}
                  multiline
                  placeholderTextColor={colors.gray}
                />

                {isDoctor && (
                  <>
                    <Text style={styles.modalLabel}>Service areas</Text>
                    <ServiceAreaSelect
                      selected={form.serviceAreas}
                      onSelect={(ids) => setForm((prev) => ({ ...prev, serviceAreas: ids }))}
                    />
                  </>
                )}

                {!!editError && <Text style={styles.error}>{editError}</Text>}
              </ScrollView>

              <View style={styles.modalActions}>
                <Pressable
                  style={[styles.modalBtn, styles.modalBtnGhost]}
                  disabled={saving}
                  onPress={() => setEditVisible(false)}
                >
                  <Text style={styles.modalBtnGhostText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.modalBtn, styles.modalBtnPrimary, saving && { opacity: 0.6 }]}
                  disabled={saving}
                  onPress={saveProfile}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.modalBtnPrimaryText}>Save</Text>
                  )}
                </Pressable>
              </View>
            </Surface>
          </View>
        </Modal>
      )}
      <FloatingCallFab mode="support" stackIndex={0} />
    </SafeAreaView>
  );
};

export default ProviderProfileScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F6F8FC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  muted: { color: colors.textMuted, marginTop: 40, textAlign: "center" },
  scroll: { paddingHorizontal: 18, paddingBottom: 170, paddingTop: 8 },
  pageTitle: {
    marginLeft: 2,
    marginBottom: 10,
    color: "#4E5E79",
    fontWeight: "700",
    letterSpacing: 0.9,
  },
  hero: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    padding: 18,
    overflow: "hidden",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E3EAF7",
    shadowColor: "#1F3A70",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  heroGlow: {
    position: "absolute",
    right: -24,
    top: -18,
    width: 116,
    height: 116,
    borderRadius: 58,
    backgroundColor: "#F1F5FF",
  },
  heroTop: { flexDirection: "row", alignItems: "center" },
  avatar: {
    backgroundColor: colors.primarySoft,
    marginRight: 14,
    borderWidth: 1,
    borderColor: "#D8E4FF",
  },
  avatarLabel: { color: colors.primary, fontWeight: "800", fontSize: 20 },
  heroName: { color: "#0F1D39", fontWeight: "800", marginTop: 2 },
  heroSub: { color: "#5D6B82", marginTop: 2 },
  badgeRow: { flexDirection: "row", marginTop: 14, flexWrap: "wrap" },
  memberBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    marginRight: 8,
  },
  memberBadgeText: { color: colors.primary, fontWeight: "700", marginLeft: 6 },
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
  statsRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 2 },
  statCard: {
    width: "31.5%",
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E1E9F7",
    alignItems: "flex-start",
    shadowColor: "#253E74",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  statValue: { fontWeight: "800", color: colors.text, marginTop: 8 },
  statValueCompact: {
    fontWeight: "800",
    color: colors.text,
    marginTop: 8,
    fontSize: 12,
    lineHeight: 16,
  },
  statLabel: { color: "#6A7891", marginTop: 2, fontSize: 11, lineHeight: 14 },
  sectionLabel: {
    color: "#4A5975",
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginTop: 18,
    marginBottom: 8,
    marginLeft: 2,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: "#E3EAF7",
    overflow: "hidden",
    paddingVertical: 4,
    shadowColor: "#2A457A",
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  aboutText: { color: "#283755", paddingHorizontal: 16, paddingTop: 12, lineHeight: 22 },
  aboutTextMuted: {
    color: "#7A869D",
    paddingHorizontal: 16,
    paddingTop: 12,
    lineHeight: 22,
  },
  infoLine: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  infoText: { color: "#24324E", marginLeft: 8, flex: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: "#EDF2FA" },
  rowIcon: { width: 36, height: 36, borderRadius: 12, marginRight: 12 },
  rowText: { flex: 1 },
  rowLabel: { fontWeight: "700", color: "#1B2B4A" },
  rowHint: { color: "#697A96", marginTop: 2 },
  logoutBtn: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: radii.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "#F4D8D8",
  },
  deleteBtn: { marginTop: 10 },
  logoutText: { color: colors.danger, fontWeight: "700", marginLeft: 8 },
  footerDivider: { marginTop: 20, marginBottom: 10 },
  footerMeta: { textAlign: "center", color: colors.textMuted, marginBottom: 8 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 18,
    maxHeight: "88%",
  },
  modalTitle: { fontWeight: "800", marginBottom: 10 },
  modalScroll: { flexGrow: 0 },
  modalScrollContent: { paddingBottom: 8 },
  modalHint: { color: colors.textMuted, marginBottom: 10, fontSize: 12 },
  modalLabel: { color: colors.textMuted, fontSize: 12, marginBottom: 4, marginTop: 8 },
  modalInput: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    backgroundColor: "#F8FAFC",
  },
  modalTextarea: { minHeight: 80, textAlignVertical: "top" },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", marginTop: 14 },
  modalBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: radii.md,
    marginLeft: 10,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 96,
  },
  modalBtnGhost: { backgroundColor: "#F1F5F9" },
  modalBtnGhostText: { color: colors.text, fontWeight: "700" },
  modalBtnPrimary: { backgroundColor: colors.primary },
  modalBtnPrimaryText: { color: "#FFFFFF", fontWeight: "700" },
});

/** Patient-profile-matching styles for web/desktop only (min-width: 900px). */
const webStyles = StyleSheet.create({
  container: {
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
});
