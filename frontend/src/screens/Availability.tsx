import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RouteProp, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { IconButton, Text as PaperText } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import ConsultationModeToggle, { ConsultMode } from "../components/ConsultationMode";
import CustomTimeSlotPicker from "../components/CustomTimeSlotPicker";
import DateSelector from "../components/Dateselector";
import DoctorCard from "../components/DoctorCard";
import LocationPickerModal from "../components/common/LocationPickerModal";
import TimeSlotsGrid, { TimeSlot } from "../components/TimeSlot";
import type { Doctor } from "../data/doctors";
import { getAvailableSlots } from "../services/bookingApi";
import { API_ROOT_URL } from "../services/apiConfig";
import type { GeoPoint } from "../utils/location";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";
import { logger } from "../utils/logger";
import { formatDoctorName } from "../utils/doctorName";

const DAYS_TO_SHOW = 7;

const toDateKey = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const getDateLabel = (date: Date) => {
  const day = date.toLocaleDateString("en-US", { weekday: "short" });
  const dayNum = date.getDate();
  return { day, dayNum, key: toDateKey(date) };
};

const buildUpcomingDates = () => {
  const now = new Date();
  return Array.from({ length: DAYS_TO_SHOW }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() + i);
    return getDateLabel(d);
  });
};

type AvailabilityRouteParams = {
  AvailabilityDetails: {
    doctor?: Doctor;
    doctorId?: string;
    location?: { lat?: number; lng?: number; label: string };
  };
};

type DoctorAvailabilityScreenProps = {
  route?: RouteProp<AvailabilityRouteParams, "AvailabilityDetails">;
  navigation: {
    navigate: (screen: string, params?: object) => void;
    goBack: () => void;
    canGoBack?: () => boolean;
    getParent?: () => { navigate: (screen: string) => void } | undefined;
  };
};

type TabParamList = {
  Home: undefined;
  Doctor: undefined;
  Care: undefined;
  Profile: undefined;
};

const DoctorAvailabilityScreen = ({ route, navigation }: DoctorAvailabilityScreenProps) => {
  const layout = useResponsive();
  const tabNavigation = useNavigation<BottomTabNavigationProp<TabParamList>>();

  const goHome = () => {
    const parent = navigation.getParent?.();
    if (parent?.navigate) {
      parent.navigate("Home");
      return;
    }
    tabNavigation.navigate("Home");
  };

  const goBackOrHome = () => {
    if (navigation.canGoBack?.()) {
      navigation.goBack();
      return;
    }
    goHome();
  };

  const [mode, setMode] = useState<ConsultMode>("At-Home");
  const upcomingDates = useMemo(buildUpcomingDates, []);
  const [selectedDateKey, setSelectedDateKey] = useState(() => buildUpcomingDates()[0].key);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotError, setSlotError] = useState("");
  const [availableSlots, setAvailableSlots] = useState<TimeSlot[]>([]);
  const [activeDoctor, setActiveDoctor] = useState<Doctor | null>(route?.params?.doctor ?? null);
  const [suggestionModalOpen, setSuggestionModalOpen] = useState(false);
  const [suggestedDoctors, setSuggestedDoctors] = useState<Doctor[]>([]);
  const [customSlotLabel, setCustomSlotLabel] = useState("");
  const [pickedLocation, setPickedLocation] = useState<GeoPoint | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const pendingBookingRef = useRef<{ slot: TimeSlot; doctor: Doctor } | null>(null);
  const location = route?.params?.location ?? pickedLocation ?? undefined;

  const scrollRef = useRef<ScrollView>(null);
  const dateSectionY = useRef(0);
  const slotSectionY = useRef(0);

  const scrollToY = useCallback((y: number) => {
    scrollRef.current?.scrollTo({ y: Math.max(y - 12, 0), animated: true });
  }, []);

  const handleSelectDate = useCallback(
    (dateKey: string) => {
      setSelectedDateKey(dateKey);
      // Let the slot section re-render before scrolling to it.
      setTimeout(() => scrollToY(slotSectionY.current), 120);
    },
    [scrollToY]
  );

  const handleCalendarToggle = useCallback(
    (open: boolean) => {
      if (!open) return;
      setTimeout(() => scrollToY(dateSectionY.current), 120);
    },
    [scrollToY]
  );

  const selectedDoctor = activeDoctor;

  const notify = (title: string, message: string) => {
    if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
    else Alert.alert(title, message);
  };

  const normalizeSlotLabel = (value: string) => {
    const compact = value.trim().toUpperCase().replace(/\s+/g, " ");
    const match = compact.match(/^(\d{1,2}):(\d{2})\s?(AM|PM)$/);
    if (!match) return null;
    const hh = Number(match[1]);
    const mm = match[2];
    if (hh < 1 || hh > 12) return null;
    return `${String(hh).padStart(2, "0")}:${mm} ${match[3]}`;
  };

  const toMinutesFrom12h = (label: string): number | null => {
    const match = label.match(/^(\d{1,2}):(\d{2})\s?(AM|PM)$/i);
    if (!match) return null;
    let hour = Number(match[1]) % 12;
    const minute = Number(match[2]);
    const isPM = match[3].toUpperCase() === "PM";
    if (isPM) hour += 12;
    return hour * 60 + minute;
  };

  const toMinutesFrom24h = (label: string): number | null => {
    const match = label.match(/^(\d{2}):(\d{2})(?::\d{2})?$/);
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    return hour * 60 + minute;
  };

  const applyCustomSlot = async (value: string) => {
    if (!selectedDoctor) return;
    const normalized = normalizeSlotLabel(value);
    if (!normalized) {
      notify("Invalid time format", "Use time like 10:00 AM.");
      return;
    }

    const matched = availableSlots.find((slot) => slot.label === normalized);
    if (!matched) {
      setCustomSlotLabel(normalized);
      const customMinutes = toMinutesFrom12h(normalized);
      const candidates = customMinutes === null
        ? []
        : (doctors as any[])
            .filter((doc) => doc?.id !== selectedDoctor.id)
            .filter((doc) => {
              const from = toMinutesFrom24h(String(doc?.available_from ?? ""));
              const to = toMinutesFrom24h(String(doc?.available_to ?? ""));
              if (from === null || to === null) return false;
              return customMinutes >= from && customMinutes < to;
            });

      const customSlotMinutes = toMinutesFrom12h(normalized);

      // Keep only doctors whose live available-slots still include this time.
      const withBookingStatus = await Promise.all(
        candidates.map(async (doc) => {
          try {
            const url = `${API_ROOT_URL}/api/doctors/${encodeURIComponent(doc.id)}/available-slots?date=${encodeURIComponent(selectedDateKey)}`;
            const res = await fetch(url);
            if (!res.ok) {
              return { doc, blocked: true };
            }
            const payload = await res.json();
            const available = Array.isArray(payload?.slots) ? payload.slots : [];
            const slotStillOpen = available.some(
              (slot: string) => toMinutesFrom12h(String(slot ?? "")) === customSlotMinutes
            );
            return { doc, blocked: !slotStillOpen };
          } catch {
            // If availability check fails, do not suggest to avoid false positives.
            return { doc, blocked: true };
          }
        })
      );

      const suggested = withBookingStatus
        .filter((item) => !item.blocked)
        .map((item) => item.doc)
        .slice(0, 6);
      setSuggestedDoctors(suggested);
      const suggestedNames = suggested.map((doc) => doc?.name).slice(0, 5);

      notify(
        "Doctor unavailable",
        suggestedNames.length
          ? `This doctor is not available at ${normalized}.`
          : `This doctor is not available at ${normalized}.`
      );
      if (suggested.length) {
        setTimeout(() => setSuggestionModalOpen(true), 50);
      }
      return;
    }

    setSelectedSlot(matched);
  };

  useEffect(() => {
    setSelectedSlot(null);
  }, [selectedDateKey, mode]);

  useEffect(() => {
    setActiveDoctor(route?.params?.doctor ?? null);
  }, [route?.params?.doctor]);

  useEffect(() => {
    const routeDoctorId = route?.params?.doctorId;
    if (!routeDoctorId || activeDoctor?.id === routeDoctorId) return;
    const matched = doctors.find((d) => d.id === routeDoctorId);
    if (matched) setActiveDoctor(matched);
  }, [route?.params?.doctorId, doctors, activeDoctor?.id]);

  useEffect(() => {
    let cancelled = false;
    const fetchSlots = async () => {
      if (!selectedDoctor) {
        setAvailableSlots([]);
        setSlotError("");
        return;
      }
      try {
        setLoadingSlots(true);
        setSlotError("");
        const slots = await getAvailableSlots(selectedDoctor.id, selectedDateKey);
        if (cancelled) return;

        // Filter out past time slots if selected date is today
        const now = new Date();
        const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        const filteredSlots = selectedDateKey === todayKey 
          ? slots.filter((label) => {
              const match = label.match(/^(\d{1,2}):(\d{2})\s?(AM|PM)$/i);
              if (!match) return true;
              let hour = Number(match[1]) % 12;
              const minute = Number(match[2]);
              const isPM = match[3].toUpperCase() === "PM";
              if (isPM) hour += 12;
              const slotTime = hour * 60 + minute;
              const currentTime = now.getHours() * 60 + now.getMinutes();
              return slotTime > currentTime;
            })
          : slots;

        setAvailableSlots(filteredSlots.map((label) => ({ id: label, label, available: true })));
      } catch (error: any) {
        if (!cancelled) {
          setAvailableSlots([]);
          setSlotError(error?.message ?? "Failed to load available slots");
        }
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    };
    fetchSlots();
    return () => {
      cancelled = true;
    };
  }, [selectedDoctor, selectedDateKey]);

  useEffect(() => {
    let cancelled = false;
    const fetchDoctors = async () => {
      try {
        const url = `${API_ROOT_URL}/api/doctors?date=${selectedDateKey}&mode=${encodeURIComponent(mode)}`;
        const r = await fetch(url);
        const payload = await r.json();
        if (!cancelled && r.ok) setDoctors(payload.doctors ?? []);
      } catch {
        if (!cancelled) setDoctors([]);
      }
    };
    fetchDoctors();
    return () => {
      cancelled = true;
    };
  }, [mode, selectedDateKey]);

  const selectedSummary = useMemo(() => {
    const d = new Date(`${selectedDateKey}T12:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    const day = d.toLocaleDateString("en-US", { weekday: "short" });
    const dayNum = d.getDate();
    const base = `${day}, ${dayNum} • ${mode}`;
    return selectedSlot ? `${base} • ${selectedSlot.label}` : base;
  }, [mode, selectedDateKey, selectedSlot]);

  const canBook = !!selectedDoctor && !!selectedSlot;

  const goToBooking = (slot: TimeSlot, doctor: Doctor = selectedDoctor!) => {
    if (!doctor || !slot) return;
    setSelectedSlot(slot);

    if (!location) {
      logger.info("booking", `Location required before booking doctor=${doctor.id}`);
      pendingBookingRef.current = { slot, doctor };
      setLocationModalOpen(true);
      return;
    }

    logger.info("booking", `Continue to booking doctor=${doctor.id} date=${selectedDateKey} slot=${slot.label}`);
    navigation.navigate("Booking", {
      doctor,
      dateKey: selectedDateKey,
      slotLabel: slot.label,
      mode,
      location,
    });
  };

  const onLocationConfirmed = (point: GeoPoint) => {
    setPickedLocation(point);
    setLocationModalOpen(false);
    const pending = pendingBookingRef.current;
    pendingBookingRef.current = null;
    if (pending) {
      navigation.navigate("Booking", {
        doctor: pending.doctor,
        dateKey: selectedDateKey,
        slotLabel: pending.slot.label,
        mode,
        location: point,
      });
    }
  };

  const hero = (
    <View style={styles.hero}>
      <View style={styles.heroGlow} />
      <View style={styles.heroIcon}>
        <MaterialCommunityIcons name="calendar-clock" size={22} color={colors.primary} />
      </View>
      <Text style={[styles.title, layout.isMdUp && { fontSize: layout.titleSize }]}>
        Pick your slot
      </Text>
      <Text style={styles.subtitle}>Step 1 of 2 · Date, mode & time</Text>
    </View>
  );

  const scheduleBlocks = (
    <>
      <ConsultationModeToggle value={mode} onChange={setMode} />

      <View
        style={styles.dateSection}
        onLayout={(e) => {
          dateSectionY.current = e.nativeEvent.layout.y;
        }}
      >
        <Text style={styles.dateSectionLabel}>Select date</Text>
      </View>
      <DateSelector
        dates={upcomingDates}
        selectedDateKey={selectedDateKey}
        onSelectDate={handleSelectDate}
        onCalendarToggle={handleCalendarToggle}
      />

      <View
        onLayout={(e) => {
          slotSectionY.current = e.nativeEvent.layout.y;
        }}
      >
        {!selectedDoctor ? (
          <View style={styles.feedbackBox}>
            <MaterialCommunityIcons name="stethoscope" size={28} color={colors.primary} />
            <Text style={styles.feedbackText}>Open a doctor card and tap Check availability first.</Text>
          </View>
        ) : (
          <>
            {!layout.isMdUp && (
              <View style={styles.selectedDoctorBlock}>
                <DoctorCard doctor={selectedDoctor} showAvailabilityButton={false} />
              </View>
            )}
            <CustomTimeSlotPicker onApply={applyCustomSlot} disabled={loadingSlots} />
            {loadingSlots ? (
              <View style={styles.feedbackBox}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.feedbackText}>Loading available slots...</Text>
              </View>
            ) : slotError ? (
              <View style={styles.feedbackBox}>
                <Text style={styles.feedbackText}>{slotError}</Text>
              </View>
            ) : availableSlots.length === 0 ? (
              <View style={styles.feedbackBox}>
                <MaterialCommunityIcons name="calendar-remove" size={28} color={colors.textMuted} />
                <Text style={styles.feedbackText}>No slots available for this date.</Text>
              </View>
            ) : (
              <TimeSlotsGrid
                slots={availableSlots}
                selectedSlotId={selectedSlot?.id ?? null}
                onSelectSlot={(slot) => {
                  if (!slot || !selectedDoctor) {
                    setSelectedSlot(null);
                    return;
                  }
                  goToBooking(slot, selectedDoctor);
                }}
              />
            )}
          </>
        )}
      </View>
    </>
  );

  const bottomBar = (
    <View style={[styles.bottomBar, layout.isMdUp && styles.bottomBarDesktop]}>
      <View style={[styles.selectionRow, canBook && styles.selectionRowReady]}>
        <MaterialCommunityIcons
          name={canBook ? "check-circle" : "information-outline"}
          size={16}
          color={canBook ? colors.successDark : colors.textMuted}
        />
        <Text style={[styles.selectionText, canBook && styles.selectionTextReady]}>
          {selectedSummary ?? "Select a slot to continue"}
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.bookBtn, !canBook && styles.bookBtnDisabled]}
        disabled={!canBook}
        onPress={() => {
          if (!selectedDoctor || !selectedSlot) return;
          goToBooking(selectedSlot, selectedDoctor);
        }}
      >
        <MaterialCommunityIcons name="calendar-check" size={18} color={colors.onDark} />
        <Text style={styles.bookBtnText}>Continue to booking</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View
        style={[
          styles.pageShell,
          {
            maxWidth: layout.maxWidth,
            paddingHorizontal: layout.pad,
            paddingTop: layout.isMdUp ? 8 : 0,
          },
        ]}
      >
        <View style={styles.topBar}>
          <IconButton
            icon="arrow-left"
            size={22}
            iconColor={colors.text}
            onPress={goBackOrHome}
            style={styles.backIcon}
            accessibilityLabel="Go back"
          />
          <View style={{ flex: 1 }}>
            <PaperText variant="titleMedium" style={styles.pageTitle}>
              Availability
            </PaperText>
            <PaperText variant="bodySmall" style={styles.pageSubtitle}>
              Choose date, mode & time
            </PaperText>
          </View>
          <TouchableOpacity
            style={styles.homeBtn}
            onPress={goHome}
            accessibilityRole="button"
            accessibilityLabel="Go to Home"
          >
            <MaterialCommunityIcons name="home-outline" size={18} color={colors.primary} />
            <Text style={styles.homeBtnText}>Home</Text>
          </TouchableOpacity>
        </View>

        {layout.isMdUp ? (
          <View style={styles.split}>
            <View style={styles.splitAside}>
              {hero}
              {selectedDoctor ? (
                <View style={styles.asideCard}>
                  <DoctorCard
                    doctor={selectedDoctor}
                    showAvailabilityButton={false}
                    isDesktopLike
                  />
                </View>
              ) : (
                <View style={[styles.feedbackBox, styles.asideFeedback]}>
                  <MaterialCommunityIcons name="stethoscope" size={28} color={colors.primary} />
                  <Text style={styles.feedbackText}>
                    Choose a doctor, then pick date and time here.
                  </Text>
                </View>
              )}
              <View style={styles.asideSticky}>{bottomBar}</View>
            </View>
            <View style={styles.splitMain}>
              <ScrollView
                ref={scrollRef}
                style={styles.scroll}
                contentContainerStyle={styles.scrollContentDesktop}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {scheduleBlocks}
              </ScrollView>
            </View>
          </View>
        ) : (
          <>
            <ScrollView
              ref={scrollRef}
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {hero}
              {scheduleBlocks}
            </ScrollView>
            {bottomBar}
          </>
        )}
      </View>

      <Modal
        transparent
        visible={suggestionModalOpen}
        animationType="fade"
        onRequestClose={() => setSuggestionModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setSuggestionModalOpen(false)} />
        <View
          style={[
            styles.modalCard,
            layout.isMdUp && styles.modalCardDesktop,
          ]}
        >
          <Text style={styles.modalTitle}>Available doctors at {customSlotLabel}</Text>
          <ScrollView showsVerticalScrollIndicator={false}>
            {suggestedDoctors.map((doc) => (
              <View key={doc.id} style={styles.modalOption}>
                <View style={styles.modalDocInfo}>
                  <Text style={styles.modalOptionText}>{formatDoctorName(doc.name)}</Text>
                  <Text style={styles.modalOptionSub}>
                    {(doc as any).specialization ?? (doc as any).specialty ?? "Doctor"}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.bookNowBtn}
                  onPress={() => {
                    setSuggestionModalOpen(false);
                    navigation.navigate("Booking", {
                      doctor: doc,
                      dateKey: selectedDateKey,
                      slotLabel: customSlotLabel,
                      mode,
                      location,
                    });
                  }}
                >
                  <Text style={styles.bookNowText}>Book now</Text>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>

      <LocationPickerModal
        visible={locationModalOpen}
        onClose={() => {
          setLocationModalOpen(false);
          pendingBookingRef.current = null;
        }}
        onConfirm={onLocationConfirmed}
        providerType="doctor"
      />
    </SafeAreaView>
  );
};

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
    marginBottom: 8,
    gap: 4,
  },
  backIcon: {
    margin: 0,
    backgroundColor: colors.card,
    borderRadius: 12,
  },
  pageTitle: {
    fontWeight: "700",
    letterSpacing: -0.3,
    color: colors.text,
  },
  pageSubtitle: {
    color: colors.textMuted,
    marginTop: 1,
  },
  homeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.border,
  },
  homeBtnText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 13,
  },
  split: {
    flex: 1,
    flexDirection: "row",
    gap: 24,
    minHeight: 0,
  },
  splitAside: {
    flex: 4.2,
    minWidth: 280,
    maxWidth: 400,
    gap: 14,
    justifyContent: "space-between",
  },
  splitMain: {
    flex: 7,
    minWidth: 0,
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  asideCard: {
    flexShrink: 0,
  },
  asideFeedback: {
    marginHorizontal: 0,
  },
  asideSticky: {
    flexShrink: 0,
  },
  hero: {
    marginHorizontal: 0,
    marginTop: 8,
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 18,
    overflow: "hidden",
  },
  heroGlow: {
    position: "absolute",
    right: -36,
    top: -36,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.glow,
  },
  heroIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  title: { fontSize: 22, fontWeight: "700", color: colors.onDark, letterSpacing: -0.4 },
  subtitle: { marginTop: 4, color: colors.onDarkMuted, fontSize: 13 },
  dateSection: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: -6,
  },
  dateSectionLabel: {
    color: colors.textMuted,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    fontSize: 12,
  },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  scrollContentDesktop: { paddingBottom: 40, paddingTop: 8 },
  selectedDoctorBlock: { paddingHorizontal: 16, paddingTop: 20 },
  feedbackBox: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginHorizontal: 16,
    marginTop: 12,
    alignItems: "center",
    gap: 8,
  },
  feedbackText: { color: colors.textMuted, fontSize: 13, textAlign: "center" },
  bottomBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 18,
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  bottomBarDesktop: {
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  selectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: colors.background,
  },
  selectionRowReady: {
    backgroundColor: colors.successSoft,
  },
  selectionText: { color: colors.textMuted, fontSize: 13, flex: 1 },
  selectionTextReady: { color: colors.successDark, fontWeight: "600" },
  bookBtn: {
    backgroundColor: colors.secondary,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 13,
    minHeight: 50,
    flexDirection: "row",
    gap: 8,
  },
  bookBtnDisabled: { backgroundColor: colors.gray, opacity: 0.45 },
  bookBtnText: { color: colors.onDark, fontWeight: "700", fontSize: 15 },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.overlay,
  },
  modalCard: {
    position: "absolute",
    left: 20,
    right: 20,
    top: "25%",
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    maxHeight: "55%",
  },
  modalCardDesktop: {
    alignSelf: "center",
    left: undefined,
    right: undefined,
    width: 440,
    maxWidth: "92%",
    top: "18%",
    maxHeight: "64%",
    ...(Platform.OS === "web"
      ? ({ left: "50%", transform: "translateX(-50%)" } as object)
      : {}),
  },
  modalTitle: { fontSize: 16, fontWeight: "700", color: colors.text, marginBottom: 10 },
  modalOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.lightGray,
  },
  modalDocInfo: { flex: 1, marginRight: 10 },
  modalOptionText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  modalOptionSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  bookNowBtn: {
    backgroundColor: colors.secondary,
    borderRadius: radii.pill,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  bookNowText: { color: colors.onDark, fontWeight: "700", fontSize: 13 },
});

export default DoctorAvailabilityScreen;
