import React, { useMemo, useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RouteProp, StackActions } from "@react-navigation/native";
import {
  Button,
  IconButton,
  Surface,
  Text,
  TextInput,
} from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Nurse } from "../services/nurseApi";
import { createNurseBooking, getNurseApiBaseUrl } from "../services/nurseApi";
import { useResponsive } from "../styles/responsive";
import { useSession } from "../context/SessionContext";
import { colors, radii } from "../styles/colors";
import ProviderAvatar from "../components/common/ProviderAvatar";
import IconBubble from "../components/common/IconBubble";
import {
  CarePackagePicker,
} from "../components/CareOptions";
import {
  CARE_NEED_OPTIONS,
  SUGGESTED_BY_LOCATION,
  estimatePackageFee,
  type CareLocation,
  type CarePackage,
} from "../data/careOptions";

type Params = {
  NurseBooking: {
    nurse: Nurse;
    dateKey: string;
    slotLabel: string;
    careLocation: CareLocation;
    careNeedIds?: string[];
    carePackage?: CarePackage;
  };
};

type Props = {
  route: RouteProp<Params, "NurseBooking">;
  navigation: {
    goBack: () => void;
    navigate: (screen: string, params?: object) => void;
    dispatch: (action: any) => void;
    getParent?: () =>
      | {
          navigate: (screen: string, params?: object) => void;
        }
      | undefined;
  };
};

const isValidEmail = (value: string) =>
  !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const isValidPhone = (value: string) => /^[0-9]{10}$/.test(value.trim());

const NurseBookingScreen = ({ route, navigation }: Props) => {
  const {
    nurse,
    dateKey,
    slotLabel,
    careLocation,
    careNeedIds: selectedCareNeedIds,
    carePackage: initialPackage,
  } = route.params;
  const { session } = useSession();
  const layout = useResponsive();
  const patientSession = session?.role === "patient" ? session : null;

  // Care type and place of care are chosen in step 1 and shown here as a summary.
  const careNeedIds = useMemo(
    () =>
      selectedCareNeedIds?.length
        ? selectedCareNeedIds
        : SUGGESTED_BY_LOCATION[careLocation || "Home Care"].slice(0, 1),
    [selectedCareNeedIds, careLocation]
  );
  const [carePackage, setCarePackage] = useState<CarePackage>(
    initialPackage || "Weekly"
  );

  const [patientName, setPatientName] = useState(patientSession?.name ?? "");
  const [patientAge, setPatientAge] = useState("");
  const [patientPhone, setPatientPhone] = useState(patientSession?.phone ?? "");
  const [patientEmail, setPatientEmail] = useState(patientSession?.email ?? "");
  const [patientAddress, setPatientAddress] = useState("");
  const [patientNotes, setPatientNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [touched, setTouched] = useState({
    name: false,
    phone: false,
    email: false,
  });

  const dateParts = useMemo(() => {
    const d = new Date(`${dateKey}T12:00:00`);
    return {
      weekday: d.toLocaleDateString("en-US", { weekday: "long" }),
      short: d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    };
  }, [dateKey]);

  const careNeedLabels = useMemo(
    () =>
      CARE_NEED_OPTIONS.filter((o) => careNeedIds.includes(o.id)).map((o) => o.label),
    [careNeedIds]
  );

  const packageTotal = nurse.fee ? estimatePackageFee(nurse.fee, carePackage) : 0;
  const feeLabel = packageTotal
    ? `₹${packageTotal}${carePackage !== "Single visit" ? " est." : ""}`
    : "On request";

  const nameError = touched.name && !patientName.trim() ? "Name is required" : "";
  const phoneError =
    touched.phone && !isValidPhone(patientPhone)
      ? "Enter a valid 10-digit phone number"
      : "";
  const emailError =
    touched.email && patientEmail.trim() && !isValidEmail(patientEmail)
      ? "Enter a valid email address"
      : "";
  const isFormValid =
    !!patientName.trim() &&
    isValidPhone(patientPhone);

  const notify = (title: string, message: string) => {
    if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
    else Alert.alert(title, message);
  };

  const onConfirm = async () => {
    if (!isFormValid) {
      setTouched({ name: true, phone: true, email: true });
      notify("Missing details", "Please enter a valid patient name and 10-digit phone number.");
      return;
    }
    try {
      setSubmitting(true);
      const token = session?.role === "patient" ? session.accessToken : "";
      if (!token) {
        notify("Login required", "Please log in as a patient again, then book.");
        return;
      }
      await createNurseBooking({
        nurseId: nurse.id,
        nurseName: nurse.name,
        patientName,
        patientPhone,
        patientEmail,
        patientAge: patientAge.trim(),
        patientAddress: patientAddress.trim(),
        patientNotes: patientNotes.trim(),
        date: dateKey,
        slot: slotLabel,
        mode: careLocation,
        careNeeds: careNeedLabels.join(", "),
        carePackage,
      }, token);
      setConfirmed(true);
    } catch (error: any) {
      notify(
        "Booking failed",
        `Could not complete booking.\n\nBackend: ${getNurseApiBaseUrl()}\n\nReason: ${error?.message ?? "Failed"}`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const onBackToHome = () => {
    navigation.dispatch(StackActions.popToTop());
    navigation.getParent?.()?.navigate("Home", { screen: "HomeMain" });
  };

  if (confirmed) {
    return (
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        <View style={styles.successWrap}>
          <View style={styles.successHero}>
            <View style={styles.successGlow} />
            <View style={styles.successIcon}>
              <MaterialCommunityIcons name="check-circle" size={42} color={colors.success} />
            </View>
            <Text variant="headlineSmall" style={styles.successTitle}>
              Care booking confirmed
            </Text>
            <Text variant="bodyMedium" style={styles.successSubtitle}>
              {patientEmail.trim()
                ? `Confirmation sent to ${patientEmail.trim()}`
                : "Your care booking details have been saved."}
            </Text>
          </View>
          <Surface style={styles.successCard} elevation={1}>
            <Text variant="titleMedium" style={{ fontWeight: "700" }}>
              {nurse.name}
            </Text>
            <Text variant="bodySmall" style={styles.muted}>
              {patientName}
              {patientAge ? ` · Age ${patientAge}` : ""}
            </Text>
            <Text variant="bodySmall" style={[styles.muted, { marginTop: 6 }]}>
              {careLocation} · {carePackage}
            </Text>
            <Text variant="bodySmall" style={[styles.muted, { marginTop: 8 }]}>
              {careNeedLabels.join(" · ")}
            </Text>
            {!!patientNotes.trim() && (
              <Text variant="bodySmall" style={[styles.muted, { marginTop: 8 }]}>
                Notes: {patientNotes.trim()}
              </Text>
            )}
            <View style={styles.successMeta}>
              <View style={styles.successMetaRow}>
                <MaterialCommunityIcons name="calendar" size={16} color={colors.primary} />
                <Text variant="bodyMedium">{dateParts.short}</Text>
              </View>
              <View style={styles.successMetaRow}>
                <MaterialCommunityIcons name="clock-outline" size={16} color={colors.primary} />
                <Text variant="bodyMedium">{slotLabel}</Text>
              </View>
            </View>
          </Surface>
          <Button
            mode="contained"
            icon="home"
            buttonColor={colors.secondary}
            textColor={colors.onDark}
            style={styles.doneBtn}
            contentStyle={{ height: 50 }}
            labelStyle={{ fontWeight: "700" }}
            onPress={onBackToHome}
          >
            Back to Home Page
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.topBar}>
        <IconButton
          icon="arrow-left"
          size={22}
          iconColor={colors.text}
          onPress={navigation.goBack}
          style={styles.backIcon}
        />
        <View style={{ flex: 1 }}>
          <Text variant="titleLarge" style={styles.pageTitle}>
            Complete booking
          </Text>
          <Text variant="bodySmall" style={styles.muted}>
            Care type · patient details · confirm
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, layout.isShort && styles.scrollContentShort]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Surface style={styles.hero} elevation={0}>
          <View style={styles.heroGlow} />
          <View style={styles.doctorRow}>
            <ProviderAvatar name={nurse.name} photo={nurse.photo} size={56} radius={18} />
            <View style={{ flex: 1 }}>
              <Text variant="labelMedium" style={styles.heroKicker}>
                YOUR CAREGIVER
              </Text>
              <Text variant="titleLarge" style={styles.heroName}>
                {nurse.name}
              </Text>
              <Text variant="bodyMedium" style={styles.heroSpec}>
                {dateParts.short} · {slotLabel} · {carePackage}
              </Text>
            </View>
          </View>
        </Surface>

        {/* 1 — Booking summary from step 1 */}
        <Surface style={styles.sectionCard} elevation={1}>
          <View style={styles.sectionHead}>
            <View style={styles.stepBadge}>
              <Text style={styles.stepBadgeText}>1</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                Booking summary
              </Text>
              <Text variant="bodySmall" style={styles.muted}>
                Chosen in the previous step — go back to change
              </Text>
            </View>
          </View>

          <View style={styles.summaryGrid}>
            <View style={styles.summaryItem}>
              <MaterialCommunityIcons name="calendar-month" size={18} color={colors.primary} />
              <View style={styles.summaryText}>
                <Text variant="labelSmall" style={styles.muted}>
                  Date
                </Text>
                <Text variant="titleSmall" style={styles.summaryValue}>
                  {dateParts.short}
                </Text>
              </View>
            </View>
            <View style={styles.summaryItem}>
              <MaterialCommunityIcons name="clock-outline" size={18} color={colors.primary} />
              <View style={styles.summaryText}>
                <Text variant="labelSmall" style={styles.muted}>
                  Start time
                </Text>
                <Text variant="titleSmall" style={styles.summaryValue}>
                  {slotLabel}
                </Text>
              </View>
            </View>
            <View style={styles.summaryItem}>
              <MaterialCommunityIcons
                name={careLocation === "Home Care" ? "home-heart" : "hospital-building"}
                size={18}
                color={colors.primary}
              />
              <View style={styles.summaryText}>
                <Text variant="labelSmall" style={styles.muted}>
                  Place of care
                </Text>
                <Text variant="titleSmall" style={styles.summaryValue}>
                  {careLocation}
                </Text>
              </View>
            </View>
            <View style={styles.summaryItem}>
              <MaterialCommunityIcons name="hand-heart-outline" size={18} color={colors.primary} />
              <View style={styles.summaryText}>
                <Text variant="labelSmall" style={styles.muted}>
                  Care type
                </Text>
                <Text variant="titleSmall" style={styles.summaryValue}>
                  {careNeedLabels.join(" · ")}
                </Text>
              </View>
            </View>
          </View>
        </Surface>

        {/* 2 — Patient details */}
        <Surface style={styles.sectionCard} elevation={1}>
          <View style={styles.sectionHead}>
            <View style={styles.stepBadge}>
              <Text style={styles.stepBadgeText}>2</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                Patient details
              </Text>
              <Text variant="bodySmall" style={styles.muted}>
                Tell us about the patient needing care
              </Text>
            </View>
          </View>
          <View style={{ height: 14 }} />

          <TextInput
            mode="outlined"
            label="Patient full name *"
            value={patientName}
            onChangeText={setPatientName}
            onBlur={() => setTouched((p) => ({ ...p, name: true }))}
            error={!!nameError}
            left={<TextInput.Icon icon="account-outline" />}
            style={styles.input}
            outlineStyle={styles.inputOutline}
            activeOutlineColor={colors.primary}
          />
          {!!nameError && (
            <Text variant="bodySmall" style={styles.errorText}>
              {nameError}
            </Text>
          )}

          <View style={styles.rowInputs}>
            <TextInput
              mode="outlined"
              label="Age"
              value={patientAge}
              onChangeText={setPatientAge}
              keyboardType="number-pad"
              left={<TextInput.Icon icon="cake-variant-outline" />}
              style={[styles.input, styles.halfInput]}
              outlineStyle={styles.inputOutline}
              activeOutlineColor={colors.primary}
            />
            <TextInput
              mode="outlined"
              label="Phone *"
              value={patientPhone}
              onChangeText={(value) => setPatientPhone(value.replace(/\D/g, "").slice(0, 10))}
              onBlur={() => setTouched((p) => ({ ...p, phone: true }))}
              keyboardType="phone-pad"
              error={!!phoneError}
              left={<TextInput.Icon icon="phone-outline" />}
              style={[styles.input, styles.halfInput]}
              outlineStyle={styles.inputOutline}
              activeOutlineColor={colors.primary}
            />
          </View>
          {!!phoneError && (
            <Text variant="bodySmall" style={styles.errorText}>
              {phoneError}
            </Text>
          )}

          <TextInput
            mode="outlined"
            label="Email for confirmation (optional)"
            value={patientEmail}
            onChangeText={setPatientEmail}
            onBlur={() => setTouched((p) => ({ ...p, email: true }))}
            keyboardType="email-address"
            autoCapitalize="none"
            error={!!emailError}
            left={<TextInput.Icon icon="email-outline" />}
            style={styles.input}
            outlineStyle={styles.inputOutline}
            activeOutlineColor={colors.primary}
          />
          {!!emailError && (
            <Text variant="bodySmall" style={styles.errorText}>
              {emailError}
            </Text>
          )}

          <TextInput
            mode="outlined"
            label={
              careLocation === "Home Care"
                ? "Home address"
                : "Hospital / ward / room"
            }
            value={patientAddress}
            onChangeText={setPatientAddress}
            left={<TextInput.Icon icon="map-marker-outline" />}
            style={styles.input}
            outlineStyle={styles.inputOutline}
            activeOutlineColor={colors.primary}
          />

          <TextInput
            mode="outlined"
            label="About the patient / condition"
            value={patientNotes}
            onChangeText={setPatientNotes}
            multiline
            numberOfLines={4}
            placeholder="e.g. Knee surgery 3 days ago, needs wound dressing twice daily…"
            left={<TextInput.Icon icon="note-text-outline" />}
            style={[styles.input, styles.notesInput]}
            outlineStyle={styles.inputOutline}
            activeOutlineColor={colors.primary}
          />
        </Surface>

        {/* 3 — Booking options */}
        <Surface style={[styles.sectionCard, { marginBottom: 4 }]} elevation={1}>
          <View style={styles.sectionHead}>
            <View style={styles.stepBadge}>
              <Text style={styles.stepBadgeText}>3</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                Booking options
              </Text>
              <Text variant="bodySmall" style={styles.muted}>
                Choose how often care is needed
              </Text>
            </View>
          </View>
        </Surface>

        <CarePackagePicker
          value={carePackage}
          onChange={setCarePackage}
          baseFee={nurse.fee || 0}
        />
      </ScrollView>

      <Surface
        style={[styles.stickyFooter, layout.isShort && styles.stickyFooterShort]}
        elevation={4}
      >
        <View style={[styles.stickySummary, layout.isShort && styles.stickySummaryShort]}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text variant="labelMedium" style={styles.muted} numberOfLines={2}>
              {careNeedLabels.length
                ? careNeedLabels.slice(0, 2).join(" · ")
                : "Select care type"}
              {careNeedLabels.length > 2 ? ` +${careNeedLabels.length - 2}` : ""}
              {"\n"}
              {carePackage} · {careLocation}
            </Text>
            <Text variant="titleMedium" style={styles.stickyFee}>
              {feeLabel}
            </Text>
          </View>
          <IconBubble name="hand-heart-outline" size={18} />
        </View>
        <Button
          mode="contained"
          icon="check-bold"
          onPress={onConfirm}
          loading={submitting}
          disabled={submitting || !isFormValid}
          style={[styles.confirmBtn, layout.isShort && styles.confirmBtnShort]}
          contentStyle={{ height: layout.isShort ? 44 : 52 }}
          labelStyle={{ fontWeight: "700" }}
          buttonColor={colors.secondary}
          textColor={colors.onDark}
        >
          Confirm care booking
        </Button>
      </Surface>
    </SafeAreaView>
  );
};

export default NurseBookingScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 6,
    gap: 10,
  },
  backIcon: {
    margin: 0,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pageTitle: { fontWeight: "700", letterSpacing: -0.4, color: colors.text },
  muted: { color: colors.textMuted },
  scrollContent: { paddingBottom: 160 },
  scrollContentShort: { paddingBottom: 90 },
  hero: {
    marginHorizontal: 16,
    marginTop: 4,
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 18,
    overflow: "hidden",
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
  doctorRow: { flexDirection: "row", alignItems: "center" },
  heroKicker: { color: colors.onDarkFaint, letterSpacing: 0.8, fontWeight: "700" },
  heroName: { color: colors.onDark, fontWeight: "700", letterSpacing: -0.3, marginTop: 2 },
  heroSpec: { color: colors.onDarkMuted, marginTop: 2 },
  sectionCard: {
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: radii.xl,
    padding: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionHead: { flexDirection: "row", alignItems: "center" },
  stepBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  stepBadgeText: {
    color: colors.onDark,
    fontWeight: "800",
    fontSize: 15,
  },
  sectionTitle: { fontWeight: "700", letterSpacing: -0.2, color: colors.text },
  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 14,
    rowGap: 14,
    columnGap: 10,
  },
  summaryItem: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "46%",
    minWidth: 132,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  summaryText: { flexShrink: 1 },
  summaryValue: { color: colors.text, fontWeight: "700", marginTop: 1 },
  rowInputs: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  halfInput: {
    width: "48%",
  },
  input: { marginBottom: 6, backgroundColor: colors.background },
  notesInput: { minHeight: 100 },
  inputOutline: { borderRadius: radii.md, borderColor: colors.border },
  errorText: { color: colors.danger, marginBottom: 8, marginLeft: 4 },
  stickyFooter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 22,
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  stickySummary: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  stickyFee: { fontWeight: "700", color: colors.primary, marginTop: 2 },
  stickyFooterShort: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 8,
    paddingBottom: 8,
    gap: 12,
  },
  stickySummaryShort: { flex: 1, marginBottom: 0 },
  confirmBtnShort: { minWidth: 220 },
  confirmBtn: { borderRadius: radii.md },
  successWrap: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    justifyContent: "center",
  },
  successHero: {
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 28,
    alignItems: "center",
    overflow: "hidden",
    marginBottom: 16,
  },
  successGlow: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.glow,
    top: -40,
    right: -40,
  },
  successIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: colors.successSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  successTitle: { color: colors.onDark, fontWeight: "700", textAlign: "center" },
  successSubtitle: { color: colors.onDarkMuted, textAlign: "center", marginTop: 8 },
  successCard: {
    borderRadius: radii.lg,
    padding: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
  },
  successMeta: { marginTop: 14 },
  successMetaRow: { flexDirection: "row", alignItems: "center", marginBottom: 8, gap: 10 },
  doneBtn: { borderRadius: radii.md, marginTop: 4 },
});
