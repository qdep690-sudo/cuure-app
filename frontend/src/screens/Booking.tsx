import React, { useMemo, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RouteProp, StackActions } from "@react-navigation/native";
import {
  Avatar,
  Button,
  IconButton,
  Surface,
  Text,
  TextInput,
} from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Doctor } from "../data/doctors";
import { SYMPTOM_OPTIONS } from "../data/symptomOptions";
import { createBooking, getBookingApiBaseUrl } from "../services/bookingApi";
import { useSession } from "../context/SessionContext";
import { colors, radii } from "../styles/colors";
import IconBubble from "../components/common/IconBubble";

const MODE_OPTIONS = [
  {
    id: "Video",
    icon: "video-outline" as const,
    label: "Video",
    hint: "Online consult",
  },
  {
    id: "In-Clinic",
    icon: "hospital-building" as const,
    label: "Clinic",
    hint: "Visit in person",
  },
  {
    id: "At-Home",
    icon: "home-outline" as const,
    label: "Home",
    hint: "Doctor visits you",
  },
];

type BookingRouteParams = {
  Booking: {
    doctor: Doctor;
    dateKey: string;
    slotLabel: string;
    mode: string;
  };
};

const isValidEmail = (value: string) =>
  !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const isValidPhone = (value: string) => /^[0-9]{10}$/.test(value.trim());

type BookingScreenProps = {
  route: RouteProp<BookingRouteParams, "Booking">;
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

const BookingScreen = ({ route, navigation }: BookingScreenProps) => {
  const { doctor, dateKey, slotLabel, mode } = route.params;
  const { session } = useSession();
  // Prefill from the signed-in patient so the booking stays linked to their account.
  const patientSession = session?.role === "patient" ? session : null;
  const [selectedMode, setSelectedMode] = useState(mode);
  const [patientName, setPatientName] = useState(patientSession?.name ?? "");
  const [patientPhone, setPatientPhone] = useState(patientSession?.phone ?? "");
  const [patientEmail, setPatientEmail] = useState("");
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [customSymptoms, setCustomSymptoms] = useState("");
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

  const feeLabel = useMemo(() => {
    const fee =
      doctor.fee ??
      (doctor as any).consultation_fee ??
      (doctor as any).consultationFee ??
      (doctor as any).price;
    return fee !== undefined && fee !== null && fee !== 0 ? `₹${fee}` : "On request";
  }, [doctor]);

  const specialty =
    (doctor as any).specialization ??
    (doctor as any).specialty ??
    (doctor as any).speciality ??
    "Doctor";

  const initials = (doctor.name || "DR")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  const symptomsSummary = useMemo(() => {
    const chips = SYMPTOM_OPTIONS.filter((s) => selectedSymptoms.includes(s.id)).map(
      (s) => s.label
    );
    const custom = customSymptoms.trim();
    return [...chips, ...(custom ? [custom] : [])].join(", ");
  }, [selectedSymptoms, customSymptoms]);

  const toggleSymptom = (id: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const nameError = touched.name && !patientName.trim() ? "Name is required" : "";
  const phoneError =
    touched.phone && !isValidPhone(patientPhone) ? "Enter a valid 10-digit phone number" : "";
  const emailError =
    touched.email && patientEmail.trim() && !isValidEmail(patientEmail)
      ? "Enter a valid email address"
      : "";
  const isFormValid =
    !!patientName.trim() && isValidPhone(patientPhone) && isValidEmail(patientEmail);

  const notify = (title: string, message: string) => {
    if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
    else Alert.alert(title, message);
  };

  const onConfirmBooking = async () => {
    if (!isFormValid) {
      setTouched({ name: true, phone: true, email: true });
      notify("Missing details", "Please enter a valid name and 10-digit phone number.");
      return;
    }
    try {
      setSubmitting(true);
      await createBooking({
        doctorId: doctor.id,
        doctorName: doctor.name,
        patientName,
        patientPhone,
        patientEmail,
        date: dateKey,
        slot: slotLabel,
        mode: selectedMode,
        symptoms: symptomsSummary,
      });
      setConfirmed(true);
    } catch (error: any) {
      notify(
        "Booking failed",
        `Could not complete booking.\n\nBackend: ${getBookingApiBaseUrl()}\n\nReason: ${error?.message ?? "Failed to fetch"}`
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
              Booking confirmed
            </Text>
            <Text variant="bodyMedium" style={styles.successSubtitle}>
              {patientEmail.trim()
                ? `A confirmation email was sent to ${patientEmail.trim()}`
                : "Your appointment details have been saved."}
            </Text>
          </View>

          <Surface style={styles.successCard} elevation={1}>
            <Text variant="titleMedium" style={styles.doctorName}>
              {doctor.name}
            </Text>
            <Text variant="bodySmall" style={styles.muted}>
              {specialty}
            </Text>
            <View style={styles.successMeta}>
              <View style={styles.successMetaRow}>
                <MaterialCommunityIcons name="calendar" size={16} color={colors.primary} />
                <Text variant="bodyMedium">{dateParts.short}</Text>
              </View>
              <View style={styles.successMetaRow}>
                <MaterialCommunityIcons name="clock-outline" size={16} color={colors.primary} />
                <Text variant="bodyMedium">
                  {slotLabel} · {selectedMode}
                </Text>
              </View>
              {!!symptomsSummary && (
                <View style={styles.successMetaRow}>
                  <MaterialCommunityIcons name="stethoscope" size={16} color={colors.primary} />
                  <Text variant="bodyMedium" style={{ flex: 1 }}>
                    {symptomsSummary}
                  </Text>
                </View>
              )}
            </View>
          </Surface>

          <Button
            mode="contained"
            icon="home"
            buttonColor={colors.secondary}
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
            Confirm booking
          </Text>
          <Text variant="bodySmall" style={styles.muted}>
            Step 2 of 2 · Patient details
          </Text>
        </View>
      </View>

      {/* Progress */}
      <View style={styles.progressRow}>
        <View style={[styles.progressStep, styles.progressDone]}>
          <MaterialCommunityIcons name="check" size={14} color={colors.onDark} />
        </View>
        <View style={styles.progressLine} />
        <View style={[styles.progressStep, styles.progressActive]}>
          <Text style={styles.progressNum}>2</Text>
        </View>
      </View>
      <View style={styles.progressLabels}>
        <Text variant="labelSmall" style={styles.progressLabelDone}>
          Slot picked
        </Text>
        <Text variant="labelSmall" style={styles.progressLabelActive}>
          Confirm
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Navy hero summary */}
        <Surface style={styles.hero} elevation={0}>
          <View style={styles.heroGlow} />
          <View style={styles.heroRing} />
          <View style={styles.doctorRow}>
            <Avatar.Text
              size={56}
              label={initials}
              style={{ backgroundColor: colors.primarySoft }}
              labelStyle={{ color: colors.primary, fontWeight: "700", fontSize: 18 }}
            />
            <View style={{ flex: 1 }}>
              <Text variant="labelMedium" style={styles.heroKicker}>
                YOUR APPOINTMENT
              </Text>
              <Text variant="titleLarge" style={styles.heroName}>
                {doctor.name}
              </Text>
              <Text variant="bodyMedium" style={styles.heroSpec}>
                {specialty}
              </Text>
            </View>
          </View>

          <View style={styles.heroStats}>
            <View style={styles.heroStat}>
              <MaterialCommunityIcons name="calendar-month" size={18} color={colors.primary} />
              <View>
                <Text variant="labelSmall" style={styles.heroStatLabel}>
                  Date
                </Text>
                <Text variant="titleSmall" style={styles.heroStatValue}>
                  {dateParts.short}
                </Text>
              </View>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStat}>
              <MaterialCommunityIcons name="clock-outline" size={18} color={colors.primary} />
              <View>
                <Text variant="labelSmall" style={styles.heroStatLabel}>
                  Time
                </Text>
                <Text variant="titleSmall" style={styles.heroStatValue}>
                  {slotLabel}
                </Text>
              </View>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStat}>
              <MaterialCommunityIcons name="currency-inr" size={18} color={colors.success} />
              <View>
                <Text variant="labelSmall" style={styles.heroStatLabel}>
                  Fee
                </Text>
                <Text variant="titleSmall" style={styles.heroStatValue}>
                  {feeLabel}
                </Text>
              </View>
            </View>
          </View>
        </Surface>

        {/* Mode cards */}
        <Surface style={styles.sectionCard} elevation={1}>
          <View style={styles.sectionHead}>
            <IconBubble name="video-outline" size={18} style={styles.sectionIcon} />
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                Consultation mode
              </Text>
              <Text variant="bodySmall" style={styles.muted}>
                How would you like to meet?
              </Text>
            </View>
          </View>

          <View style={styles.modeGrid}>
            {MODE_OPTIONS.map((option) => {
              const active = selectedMode === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => setSelectedMode(option.id)}
                  style={[styles.modeCard, active && styles.modeCardActive]}
                >
                  <View
                    style={[
                      styles.modeIconWrap,
                      { backgroundColor: active ? colors.primary : colors.primarySoft },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={option.icon}
                      size={20}
                      color={active ? colors.onDark : colors.primary}
                    />
                  </View>
                  <Text
                    variant="titleSmall"
                    style={[styles.modeLabel, active && { color: colors.primary }]}
                  >
                    {option.label}
                  </Text>
                  <Text variant="labelSmall" style={styles.modeHint}>
                    {option.hint}
                  </Text>
                  {active && (
                    <MaterialCommunityIcons
                      name="check-circle"
                      size={18}
                      color={colors.primary}
                      style={styles.modeCheck}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        </Surface>

        {/* Patient form */}
        <Surface style={styles.sectionCard} elevation={1}>
          <View style={styles.sectionHead}>
            <IconBubble name="account-outline" size={18} style={styles.sectionIcon} />
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                Patient details
              </Text>
              <Text variant="bodySmall" style={styles.muted}>
                Confirmation goes to this email
              </Text>
            </View>
          </View>

          <View style={{ height: 14 }} />

          <TextInput
            mode="outlined"
            label="Full name"
            value={patientName}
            onChangeText={setPatientName}
            onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
            error={!!nameError}
            left={<TextInput.Icon icon="account-outline" />}
            style={styles.input}
            outlineStyle={styles.inputOutline}
            activeOutlineColor={colors.primary}
          />
          {!!nameError && <Text variant="bodySmall" style={styles.errorText}>{nameError}</Text>}

          <TextInput
            mode="outlined"
            label="Phone number"
            value={patientPhone}
            onChangeText={(value) => setPatientPhone(value.replace(/\D/g, "").slice(0, 10))}
            onBlur={() => setTouched((prev) => ({ ...prev, phone: true }))}
            keyboardType="phone-pad"
            error={!!phoneError}
            left={<TextInput.Icon icon="phone-outline" />}
            style={styles.input}
            outlineStyle={styles.inputOutline}
            activeOutlineColor={colors.primary}
          />
          {!!phoneError && <Text variant="bodySmall" style={styles.errorText}>{phoneError}</Text>}

          <TextInput
            mode="outlined"
            label="Email (optional)"
            value={patientEmail}
            onChangeText={setPatientEmail}
            onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
            keyboardType="email-address"
            autoCapitalize="none"
            error={!!emailError}
            left={<TextInput.Icon icon="email-outline" />}
            style={styles.input}
            outlineStyle={styles.inputOutline}
            activeOutlineColor={colors.primary}
          />
          {!!emailError && <Text variant="bodySmall" style={styles.errorText}>{emailError}</Text>}
        </Surface>

        <Surface style={styles.sectionCard} elevation={1}>
          <View style={styles.sectionHead}>
            <IconBubble name="stethoscope" size={18} style={styles.sectionIcon} />
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                Symptoms
              </Text>
              <Text variant="bodySmall" style={styles.muted}>
                Select what you’re feeling, or describe in your own words
              </Text>
            </View>
          </View>

          <View style={styles.symptomWrap}>
            {SYMPTOM_OPTIONS.map((opt) => {
              const active = selectedSymptoms.includes(opt.id);
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => toggleSymptom(opt.id)}
                  style={[styles.symptomChip, active && styles.symptomChipActive]}
                >
                  <MaterialCommunityIcons
                    name={opt.icon as any}
                    size={14}
                    color={active ? colors.onDark : colors.primary}
                  />
                  <Text
                    style={[styles.symptomChipText, active && styles.symptomChipTextActive]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            mode="outlined"
            label="Describe other symptoms"
            value={customSymptoms}
            onChangeText={setCustomSymptoms}
            multiline
            numberOfLines={3}
            placeholder="e.g. Mild fever for 2 days, cough at night…"
            left={<TextInput.Icon icon="pencil-outline" />}
            style={[styles.input, styles.symptomNotes]}
            outlineStyle={styles.inputOutline}
            activeOutlineColor={colors.primary}
          />
        </Surface>

        <View style={styles.trustRow}>
          <MaterialCommunityIcons name="shield-check-outline" size={16} color={colors.success} />
          <Text variant="bodySmall" style={styles.muted}>
            Your details are used only for this appointment
          </Text>
        </View>
      </ScrollView>

      <Surface style={styles.stickyFooter} elevation={4}>
        <View style={styles.stickySummary}>
          <View>
            <Text variant="labelMedium" style={styles.muted}>
              {selectedMode} · {slotLabel}
            </Text>
            <Text variant="titleMedium" style={styles.stickyFee}>
              {feeLabel}
            </Text>
          </View>
          <View style={styles.stickyBadge}>
            <MaterialCommunityIcons name="calendar-check" size={16} color={colors.primary} />
            <Text variant="labelSmall" style={{ color: colors.primary, fontWeight: "700" }}>
              Ready
            </Text>
          </View>
        </View>
        <Button
          mode="contained"
          icon="check-bold"
          onPress={onConfirmBooking}
          loading={submitting}
          disabled={submitting}
          style={styles.confirmBtn}
          contentStyle={{ height: 52 }}
          labelStyle={{ fontWeight: "700", letterSpacing: 0.2 }}
          buttonColor={colors.secondary}
          textColor={colors.onDark}
        >
          Confirm booking
        </Button>
      </Surface>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingTop: 4,
    gap: 4,
  },
  backIcon: {
    margin: 0,
    backgroundColor: colors.card,
    borderRadius: 12,
  },
  pageTitle: {
    fontWeight: "700",
    letterSpacing: -0.4,
    color: colors.text,
  },
  muted: {
    color: colors.textMuted,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 28,
    marginTop: 10,
  },
  progressStep: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  progressDone: {
    backgroundColor: colors.success,
  },
  progressActive: {
    backgroundColor: colors.primary,
  },
  progressNum: {
    color: colors.onDark,
    fontWeight: "700",
    fontSize: 12,
  },
  progressLine: {
    flex: 1,
    height: 3,
    backgroundColor: colors.primarySoft,
    marginHorizontal: 8,
    borderRadius: 2,
  },
  progressLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginTop: 6,
    marginBottom: 8,
  },
  progressLabelDone: {
    color: colors.successDark,
    fontWeight: "700",
  },
  progressLabelActive: {
    color: colors.primary,
    fontWeight: "700",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 140,
    gap: 14,
  },
  hero: {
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
  heroRing: {
    position: "absolute",
    right: 16,
    bottom: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: "rgba(47,107,255,0.4)",
  },
  doctorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 16,
  },
  heroKicker: {
    color: colors.onDarkFaint,
    letterSpacing: 0.8,
    fontWeight: "700",
  },
  heroName: {
    color: colors.onDark,
    fontWeight: "700",
    letterSpacing: -0.3,
    marginTop: 2,
  },
  heroSpec: {
    color: colors.onDarkMuted,
    marginTop: 2,
  },
  heroStats: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: radii.lg,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  heroStat: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 4,
  },
  heroStatDivider: {
    width: 1,
    height: 28,
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  heroStatLabel: {
    color: colors.onDarkFaint,
    fontWeight: "600",
  },
  heroStatValue: {
    color: colors.onDark,
    fontWeight: "700",
    marginTop: 1,
  },
  sectionCard: {
    borderRadius: radii.xl,
    padding: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  sectionIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
  },
  sectionTitle: {
    fontWeight: "700",
    letterSpacing: -0.2,
    color: colors.text,
  },
  modeGrid: {
    flexDirection: "row",
    gap: 8,
    marginTop: 14,
  },
  modeCard: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    padding: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    minHeight: 110,
  },
  modeCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  modeIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  modeLabel: {
    fontWeight: "700",
    color: colors.text,
  },
  modeHint: {
    color: colors.textMuted,
    marginTop: 2,
  },
  modeCheck: {
    position: "absolute",
    top: 8,
    right: 8,
  },
  input: {
    marginBottom: 6,
    backgroundColor: colors.background,
  },
  inputOutline: {
    borderRadius: radii.md,
    borderColor: colors.border,
  },
  errorText: {
    color: colors.danger,
    marginBottom: 8,
    marginLeft: 4,
  },
  symptomWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 14,
    marginBottom: 8,
  },
  symptomChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.background,
    borderRadius: radii.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginRight: 8,
    marginBottom: 8,
  },
  symptomChipActive: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  symptomChipText: {
    marginLeft: 6,
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
  symptomChipTextActive: {
    color: colors.onDark,
  },
  symptomNotes: {
    minHeight: 88,
    marginTop: 4,
  },
  trustRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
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
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  stickySummary: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  stickyFee: {
    fontWeight: "700",
    color: colors.primary,
    marginTop: 2,
  },
  stickyBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  confirmBtn: {
    borderRadius: radii.md,
  },
  successWrap: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    justifyContent: "center",
    gap: 16,
  },
  successHero: {
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 28,
    alignItems: "center",
    overflow: "hidden",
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
  successTitle: {
    color: colors.onDark,
    fontWeight: "700",
    textAlign: "center",
  },
  successSubtitle: {
    color: colors.onDarkMuted,
    textAlign: "center",
    marginTop: 8,
  },
  successCard: {
    borderRadius: radii.lg,
    padding: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  doctorName: {
    fontWeight: "700",
    color: colors.text,
  },
  successMeta: {
    marginTop: 14,
    gap: 8,
  },
  successMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  doneBtn: {
    borderRadius: radii.md,
    marginTop: 4,
  },
});

export default BookingScreen;
