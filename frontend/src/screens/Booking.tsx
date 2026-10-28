import React, { useCallback, useMemo, useRef, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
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
import type { Doctor } from "../data/doctors";
import { SYMPTOM_OPTIONS } from "../data/symptomOptions";
import { createBooking, getBookingApiBaseUrl } from "../services/bookingApi";
import { useSession } from "../context/SessionContext";
import { colors, radii } from "../styles/colors";
import ProviderAvatar from "../components/common/ProviderAvatar";
import IconBubble from "../components/common/IconBubble";
import { useResponsive } from "../styles/responsive";
import { formatDoctorName } from "../utils/doctorName";

const MODE_META: Record<
  string,
  { icon: "video-outline" | "hospital-building" | "home-outline" | "stethoscope"; label: string }
> = {
  Video: { icon: "video-outline", label: "Video consult" },
  "In-Clinic": { icon: "hospital-building", label: "In-clinic" },
  "At-Home": { icon: "home-outline", label: "At home" },
};

const SYMPTOMS_COLLAPSED_COUNT = 4;

type BookingRouteParams = {
  Booking: {
    doctor: Doctor;
    dateKey: string;
    slotLabel: string;
    mode: string;
    location?: {
      lat?: number;
      lng?: number;
      label: string;
    };
  };
};

const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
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
  const { doctor, dateKey, slotLabel, mode, location } = route.params;
  const { session } = useSession();
  const layout = useResponsive();
  const patientSession = session?.role === "patient" ? session : null;

  const [patientName, setPatientName] = useState(patientSession?.name ?? "");
  const [patientPhone, setPatientPhone] = useState(patientSession?.phone ?? "");
  const [patientEmail, setPatientEmail] = useState(patientSession?.email ?? "");
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [showAllSymptoms, setShowAllSymptoms] = useState(false);
  const [customSymptoms, setCustomSymptoms] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [touched, setTouched] = useState({ name: false, phone: false, email: false });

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

  const symptomsSummary = useMemo(() => {
    const chips = SYMPTOM_OPTIONS.filter((s) => selectedSymptoms.includes(s.id)).map((s) => s.label);
    const custom = customSymptoms.trim();
    return [...chips, ...(custom ? [custom] : [])].join(", ");
  }, [selectedSymptoms, customSymptoms]);

  const toggleSymptom = (id: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const modeMeta = MODE_META[mode] ?? { icon: "stethoscope" as const, label: mode };

  const visibleSymptoms = useMemo(() => {
    if (showAllSymptoms) return SYMPTOM_OPTIONS;
    return SYMPTOM_OPTIONS.filter(
      (opt, index) => index < SYMPTOMS_COLLAPSED_COUNT || selectedSymptoms.includes(opt.id)
    );
  }, [showAllSymptoms, selectedSymptoms]);

  const hiddenSymptomCount = SYMPTOM_OPTIONS.length - visibleSymptoms.length;
  const scrollRef = useRef<ScrollView>(null);
  const symptomsY = useRef(0);

  const toggleSymptomList = useCallback(() => {
    setShowAllSymptoms((prev) => {
      const next = !prev;
      setTimeout(
        () =>
          scrollRef.current?.scrollTo({
            y: Math.max(symptomsY.current - 12, 0),
            animated: true,
          }),
        120
      );
      return next;
    });
  }, []);

  const nameError = touched.name && !patientName.trim() ? "Name is required" : "";
  const phoneError =
    touched.phone && !isValidPhone(patientPhone) ? "Enter a valid 10-digit phone number" : "";
  const emailError =
    touched.email && patientEmail.trim() && !isValidEmail(patientEmail) ? "Enter a valid email address" : "";
  const isFormValid =
    !!patientName.trim() && isValidPhone(patientPhone);

  const notify = (title: string, message: string) => {
    if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
    else Alert.alert(title, message);
  };

  const onConfirmBooking = async () => {
    if (!isFormValid) {
      setTouched({ name: true, phone: true, email: true });
      notify("Missing details", "Please enter your name and a valid 10-digit phone number.");
      return;
    }
    try {
      setSubmitting(true);
      const token = session?.role === "patient" ? session.accessToken : "";
      if (!token) {
        notify("Login required", "Please log in as a patient again, then book.");
        return;
      }
      await createBooking(
        {
          doctorId: doctor.id,
          doctorName: doctor.name,
          patientName,
          patientPhone,
          patientEmail,
          date: dateKey,
          slot: slotLabel,
          mode,
          symptoms: symptomsSummary,
          location: location ? { lat: location.lat, lng: location.lng, label: location.label } : undefined,
        },
        token
      );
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

  const onViewAppointments = () => {
    navigation.dispatch(StackActions.popToTop());
    navigation.getParent?.()?.navigate("Home", { screen: "AppointmentsHistory" });
  };

  const pageMax = layout.isMdUp ? layout.maxWidth : layout.formMaxWidth;

  const summaryCard = (
    <Surface style={styles.summaryCard} elevation={0}>
      <View style={styles.summaryGlow} />
      <View style={styles.doctorRow}>
        <ProviderAvatar
          name={doctor.name}
          photo={(doctor as any).photo}
          size={layout.isMdUp ? 64 : 56}
          radius={18}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="labelMedium" style={styles.heroKicker}>
            YOUR APPOINTMENT
          </Text>
          <Text variant="titleLarge" style={styles.heroName} numberOfLines={2}>
            {formatDoctorName(doctor.name)}
          </Text>
          <Text variant="bodyMedium" style={styles.heroSpec} numberOfLines={1}>
            {specialty}
          </Text>
        </View>
      </View>

      <View style={[styles.metaGrid, layout.isSmUp && styles.metaGridWide]}>
        {[
          { icon: "calendar-month" as const, label: "Date", value: dateParts.short },
          { icon: "clock-outline" as const, label: "Time", value: slotLabel },
          { icon: modeMeta.icon, label: "Mode", value: modeMeta.label },
          { icon: "currency-inr" as const, label: "Fee", value: feeLabel, accent: true },
          ...(location
            ? [{ icon: "map-marker" as const, label: "Location", value: location.label }]
            : []),
        ].map((row) => (
          <View key={row.label} style={styles.metaCell}>
            <MaterialCommunityIcons
              name={row.icon}
              size={18}
              color={row.accent ? colors.success : colors.primary}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="labelSmall" style={styles.metaLabel}>
                {row.label}
              </Text>
              <Text variant="titleSmall" style={styles.metaValue} numberOfLines={1}>
                {row.value}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </Surface>
  );

  const formBlocks = (
    <>
      <Surface style={styles.sectionCard} elevation={1}>
        <View style={styles.sectionHead}>
          <IconBubble name="account-outline" size={18} style={styles.sectionIcon} />
          <View style={{ flex: 1 }}>
            <Text variant="titleMedium" style={styles.sectionTitle}>
              Patient details
            </Text>
            <Text variant="bodySmall" style={styles.muted}>
              Email is optional — we’ll send confirmation if provided
            </Text>
          </View>
        </View>

        <View style={layout.isMdUp ? styles.fieldsRow : undefined}>
          <View style={layout.isMdUp ? styles.fieldHalf : undefined}>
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
            {!!nameError && (
              <Text variant="bodySmall" style={styles.errorText}>
                {nameError}
              </Text>
            )}
          </View>
          <View style={layout.isMdUp ? styles.fieldHalf : undefined}>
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
            {!!phoneError && (
              <Text variant="bodySmall" style={styles.errorText}>
                {phoneError}
              </Text>
            )}
          </View>
        </View>

        <TextInput
          mode="outlined"
          label="Email"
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
        {!!emailError && (
          <Text variant="bodySmall" style={styles.errorText}>
            {emailError}
          </Text>
        )}
      </Surface>

      <Surface
        style={styles.sectionCard}
        elevation={1}
        onLayout={(e) => {
          symptomsY.current = e.nativeEvent.layout.y;
        }}
      >
        <View style={styles.sectionHead}>
          <IconBubble name="stethoscope" size={18} style={styles.sectionIcon} />
          <View style={{ flex: 1 }}>
            <Text variant="titleMedium" style={styles.sectionTitle}>
              Symptoms
            </Text>
            <Text variant="bodySmall" style={styles.muted}>
              Optional — helps your doctor prepare
            </Text>
          </View>
        </View>

        <View style={styles.symptomWrap}>
          {visibleSymptoms.map((opt) => {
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
                <Text style={[styles.symptomChipText, active && styles.symptomChipTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}

          {(showAllSymptoms || hiddenSymptomCount > 0) && (
            <Pressable
              onPress={toggleSymptomList}
              accessibilityRole="button"
              style={[styles.symptomChip, styles.symptomMoreChip]}
            >
              <MaterialCommunityIcons
                name={showAllSymptoms ? "chevron-up" : "plus"}
                size={14}
                color={colors.primary}
              />
              <Text style={[styles.symptomChipText, styles.symptomMoreText]}>
                {showAllSymptoms ? "Less" : `More (${hiddenSymptomCount})`}
              </Text>
            </Pressable>
          )}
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
    </>
  );

  const confirmFooter = (
    <Surface
      style={[
        styles.stickyFooter,
        layout.isMdUp && styles.stickyFooterDesktop,
        layout.isShort && !layout.isMdUp && styles.stickyFooterShort,
      ]}
      elevation={4}
    >
      <View style={[styles.stickySummary, layout.isShort && styles.stickySummaryShort]}>
        <View style={styles.stickySummaryText}>
          <Text variant="labelMedium" style={styles.muted} numberOfLines={1}>
            {modeMeta.label} · {dateParts.short} · {slotLabel}
          </Text>
          <Text variant="titleMedium" style={styles.stickyFee}>
            {feeLabel}
          </Text>
        </View>
        <View style={[styles.stickyBadge, layout.isShort && { display: "none" }]}>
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
        style={[styles.confirmBtn, layout.isShort && styles.confirmBtnShort]}
        contentStyle={{ height: layout.isShort ? 44 : 52 }}
        labelStyle={{ fontWeight: "700", letterSpacing: 0.2 }}
        buttonColor={colors.secondary}
        textColor={colors.onDark}
      >
        Confirm booking
      </Button>
    </Surface>
  );

  if (confirmed) {
    return (
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        <ScrollView
          contentContainerStyle={[
            styles.successWrap,
            { maxWidth: layout.formMaxWidth, paddingHorizontal: layout.pad },
          ]}
          showsVerticalScrollIndicator={false}
        >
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
              {formatDoctorName(doctor.name)}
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
                  {slotLabel} · {modeMeta.label}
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
            icon="calendar-month"
            buttonColor={colors.primary}
            style={styles.doneBtn}
            contentStyle={{ height: 50 }}
            labelStyle={{ fontWeight: "700" }}
            onPress={onViewAppointments}
          >
            View appointments
          </Button>
          <Button
            mode="outlined"
            icon="home"
            style={styles.doneBtn}
            contentStyle={{ height: 50 }}
            labelStyle={{ fontWeight: "700" }}
            onPress={onBackToHome}
          >
            Back to Home
          </Button>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={[styles.pageShell, { maxWidth: pageMax, paddingHorizontal: layout.pad }]}>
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
              Review details and confirm your visit
            </Text>
          </View>
        </View>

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

        {layout.isMdUp ? (
          <View style={styles.split}>
            <View style={styles.splitAside}>{summaryCard}</View>
            <View style={styles.splitMain}>
              <ScrollView
                ref={scrollRef}
                contentContainerStyle={styles.scrollContentDesktop}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {formBlocks}
              </ScrollView>
              {confirmFooter}
            </View>
          </View>
        ) : (
          <>
            <ScrollView
              ref={scrollRef}
              contentContainerStyle={[styles.scrollContent, layout.isShort && { paddingBottom: 100 }]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {summaryCard}
              {formBlocks}
            </ScrollView>
            {confirmFooter}
          </>
        )}
      </View>
    </SafeAreaView>
  );
};

export default BookingScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  pageShell: {
    flex: 1,
    width: "100%",
    alignSelf: "center",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 4,
    gap: 10,
  },
  backIcon: {
    margin: 0,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pageTitle: {
    fontWeight: "700",
    letterSpacing: -0.4,
    color: colors.text,
  },
  muted: { color: colors.textMuted },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    marginTop: 10,
  },
  progressStep: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  progressDone: { backgroundColor: colors.success },
  progressActive: { backgroundColor: colors.primary },
  progressNum: { color: colors.onDark, fontWeight: "700", fontSize: 12 },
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
    paddingHorizontal: 8,
    marginTop: 6,
    marginBottom: 10,
  },
  progressLabelDone: { color: colors.successDark, fontWeight: "700" },
  progressLabelActive: { color: colors.primary, fontWeight: "700" },
  split: {
    flex: 1,
    flexDirection: "row",
    gap: 20,
    minHeight: 0,
  },
  splitAside: {
    flex: 4.5,
    minWidth: 280,
    maxWidth: 380,
  },
  splitMain: {
    flex: 7.5,
    minWidth: 0,
  },
  scrollContent: {
    paddingBottom: 200,
    gap: 14,
  },
  scrollContentDesktop: {
    paddingBottom: 24,
    gap: 14,
  },
  summaryCard: {
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 18,
    overflow: "hidden",
    marginBottom: 4,
  },
  summaryGlow: {
    position: "absolute",
    right: -40,
    top: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.glow,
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
  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: radii.lg,
    padding: 10,
    gap: 10,
  },
  metaGridWide: {
    gap: 12,
  },
  metaCell: {
    width: "47%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minWidth: 120,
  },
  metaLabel: {
    color: colors.onDarkFaint,
    fontWeight: "600",
  },
  metaValue: {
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
    gap: 4,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 10,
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
  fieldsRow: {
    flexDirection: "row",
    gap: 12,
  },
  fieldHalf: {
    flex: 1,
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
    marginBottom: 8,
  },
  symptomChip: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginRight: 8,
    marginBottom: 8,
    minHeight: 40,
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
  symptomChipTextActive: { color: colors.onDark },
  symptomMoreChip: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
    borderStyle: "dashed",
  },
  symptomMoreText: { color: colors.primary },
  symptomNotes: { minHeight: 88, marginTop: 4 },
  trustRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  stickyFooter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 22,
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  stickyFooterShort: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 8,
    paddingBottom: 8,
    gap: 12,
  },
  stickySummaryShort: { flex: 1 },
  confirmBtnShort: { minWidth: 200 },
  stickyFooterDesktop: {
    position: "relative",
    left: undefined,
    right: undefined,
    bottom: undefined,
    borderRadius: radii.xl,
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stickySummary: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  stickySummaryText: { flex: 1, paddingRight: 10 },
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
  confirmBtn: { borderRadius: radii.md },
  successWrap: {
    flexGrow: 1,
    width: "100%",
    alignSelf: "center",
    paddingTop: 24,
    paddingBottom: 40,
    justifyContent: "center",
    gap: 14,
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
  doctorName: { fontWeight: "700", color: colors.text },
  successMeta: { marginTop: 14, gap: 8 },
  successMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  doneBtn: { borderRadius: radii.md },
});
