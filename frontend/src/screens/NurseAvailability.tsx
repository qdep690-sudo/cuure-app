import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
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
import DateSelector from "../components/Dateselector";
import NurseCard from "../components/NurseCard";
import TimeSlotsGrid, { TimeSlot } from "../components/TimeSlot";
import { CareLocationPicker, CareNeedsPicker } from "../components/CareOptions";
import {
  CARE_NEED_OPTIONS,
  type CareLocation,
} from "../data/careOptions";
import { getNurseAvailableSlots, nurseApi, type Nurse } from "../services/nurseApi";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";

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

const buildUpcomingDates = () =>
  Array.from({ length: DAYS_TO_SHOW }, (_, i) => {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() + i);
    return getDateLabel(d);
  });

type Params = {
  NurseAvailability: { nurseId: string; nurse?: Nurse };
};

type Props = {
  route: RouteProp<Params, "NurseAvailability">;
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

const NurseAvailabilityScreen = ({ route, navigation }: Props) => {
  const layout = useResponsive();
  const split = layout.isMdUp || (layout.isShort && layout.isSmUp);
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

  const [location, setLocation] = useState<CareLocation>("Home Care");
  const [careNeedIds, setCareNeedIds] = useState<string[]>([]);
  const upcomingDates = useMemo(buildUpcomingDates, []);
  const [selectedDateKey, setSelectedDateKey] = useState(() => buildUpcomingDates()[0].key);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [nurse, setNurse] = useState<Nurse | null>(route.params?.nurse ?? null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotError, setSlotError] = useState("");
  const [availableSlots, setAvailableSlots] = useState<TimeSlot[]>([]);

  const scrollRef = useRef<ScrollView>(null);
  const careSectionY = useRef(0);
  const locationSectionY = useRef(0);
  const dateSectionY = useRef(0);
  const slotSectionY = useRef(0);

  const notify = (title: string, message: string) => {
    if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
    else Alert.alert(title, message);
  };

  const scrollToY = useCallback((y: number) => {
    scrollRef.current?.scrollTo({ y: Math.max(y - 12, 0), animated: true });
  }, []);

  const scrollToSectionSoon = useCallback(
    (target: React.MutableRefObject<number>) => {
      setTimeout(() => scrollToY(target.current), 120);
    },
    [scrollToY]
  );

  const handleSelectDate = useCallback(
    (dateKey: string) => {
      setSelectedDateKey(dateKey);
      scrollToSectionSoon(slotSectionY);
    },
    [scrollToSectionSoon]
  );

  const handleCalendarToggle = useCallback(
    (open: boolean) => {
      if (!open) return;
      scrollToSectionSoon(dateSectionY);
    },
    [scrollToSectionSoon]
  );

  const handleLocationChange = useCallback(
    (loc: CareLocation) => {
      setLocation(loc);
      scrollToSectionSoon(dateSectionY);
    },
    [scrollToSectionSoon]
  );

  useEffect(() => {
    const id = route.params?.nurseId;
    if (!id || nurse?.id === id) return;
    nurseApi
      .getAll()
      .then((list) => setNurse(list.find((n) => n.id === id) ?? null))
      .catch(() => setNurse(null));
  }, [route.params?.nurseId]);

  useEffect(() => {
    const load = async () => {
      if (!nurse?.id) return;
      setLoadingSlots(true);
      setSlotError("");
      setSelectedSlot(null);
      try {
        const slots = await getNurseAvailableSlots(nurse.id, selectedDateKey);

        const now = new Date();
        const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        const filteredSlots =
          selectedDateKey === todayKey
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

        setAvailableSlots(
          filteredSlots.map((label, i) => ({
            id: `${nurse.id}-${selectedDateKey}-${i}`,
            label,
            available: true,
          }))
        );
      } catch (e: any) {
        setAvailableSlots([]);
        setSlotError(e?.message ?? "Failed to load slots");
      } finally {
        setLoadingSlots(false);
      }
    };
    load();
  }, [nurse?.id, selectedDateKey]);

  const careNeedLabels = useMemo(
    () => CARE_NEED_OPTIONS.filter((o) => careNeedIds.includes(o.id)).map((o) => o.label),
    [careNeedIds]
  );

  const selectedSummary = useMemo(() => {
    const d = new Date(`${selectedDateKey}T12:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    const day = d.toLocaleDateString("en-US", { weekday: "short" });
    const care = careNeedLabels.length
      ? `${careNeedLabels[0]}${careNeedLabels.length > 1 ? ` +${careNeedLabels.length - 1}` : ""}`
      : "Select care type";
    const base = `${care} · ${location} · ${day}, ${d.getDate()}`;
    return selectedSlot ? `${base} · ${selectedSlot.label}` : base;
  }, [careNeedLabels, location, selectedDateKey, selectedSlot]);

  const canContinue = !!nurse && !!selectedSlot && careNeedIds.length > 0;

  const goToBooking = (slot: TimeSlot) => {
    if (!nurse || !slot) return;
    if (!careNeedIds.length) {
      setSelectedSlot(slot);
      notify("Select care type", "Please choose at least one care type to continue.");
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setSelectedSlot(slot);
    navigation.navigate("NurseBooking", {
      nurse,
      dateKey: selectedDateKey,
      slotLabel: slot.label,
      careLocation: location,
      careNeedIds,
    });
  };

  const hero = layout.isShort ? null : (
    <View style={styles.hero}>
      <View style={styles.heroGlow} />
      <View style={styles.heroIcon}>
        <MaterialCommunityIcons name="hand-heart-outline" size={22} color={colors.primary} />
      </View>
      <Text style={[styles.title, layout.isMdUp && { fontSize: layout.titleSize }]}>
        Plan your care
      </Text>
      <Text style={styles.subtitle}>
        Pick the care needed, then choose a date & start time
      </Text>
    </View>
  );

  const scheduleBlocks = (
    <>
      <View
        onLayout={(e) => {
          careSectionY.current = e.nativeEvent.layout.y;
        }}
      >
        <CareNeedsPicker
          location={location}
          selected={careNeedIds}
          onChange={setCareNeedIds}
          onSelect={() => scrollToSectionSoon(locationSectionY)}
          onExpand={() => scrollToSectionSoon(careSectionY)}
        />
      </View>

      <View
        onLayout={(e) => {
          locationSectionY.current = e.nativeEvent.layout.y;
        }}
      >
        <CareLocationPicker value={location} onChange={handleLocationChange} />
      </View>

      <View
        style={styles.dateSection}
        onLayout={(e) => {
          dateSectionY.current = e.nativeEvent.layout.y;
        }}
      >
        <Text style={styles.dateSectionLabel}>Select start date</Text>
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
        {!nurse ? (
          <View style={styles.feedbackBox}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.feedbackText}>Loading caregiver…</Text>
          </View>
        ) : (
          <>
            {!split && (
              <View style={styles.selectedBlock}>
                <NurseCard nurse={nurse} showBookButton={false} />
              </View>
            )}
            {loadingSlots ? (
              <View style={styles.feedbackBox}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.feedbackText}>Loading available slots…</Text>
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
                  if (!slot) {
                    setSelectedSlot(null);
                    return;
                  }
                  goToBooking(slot);
                }}
              />
            )}
          </>
        )}
      </View>
    </>
  );

  const bottomBar = (
    <View
      style={[
        styles.bottomBar,
        split && styles.bottomBarDesktop,
        layout.isShort && !split && styles.bottomBarShort,
      ]}
    >
      <View
        style={[
          styles.selectionRow,
          canContinue && styles.selectionRowReady,
          layout.isShort && !split && { flex: 1, marginBottom: 0 },
        ]}
      >
        <MaterialCommunityIcons
          name={canContinue ? "check-circle" : "information-outline"}
          size={16}
          color={canContinue ? colors.successDark : colors.textMuted}
        />
        <Text
          style={[styles.selectionText, canContinue && styles.selectionTextReady]}
          numberOfLines={2}
        >
          {selectedSummary ?? "Select care type, place, date and a time"}
        </Text>
      </View>
      <TouchableOpacity
        style={[
          styles.bookBtn,
          !canContinue && styles.bookBtnDisabled,
          layout.isShort && !split && { paddingHorizontal: 18, paddingVertical: 8, minHeight: 44 },
        ]}
        disabled={!canContinue}
        onPress={() => {
          if (!nurse || !selectedSlot) {
            notify("Incomplete", "Please pick a time slot to continue.");
            return;
          }
          goToBooking(selectedSlot);
        }}
      >
        <MaterialCommunityIcons name="arrow-right" size={18} color={colors.onDark} />
        <Text style={styles.bookBtnText}>Next · patient details</Text>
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
              Care availability
            </PaperText>
            <PaperText variant="bodySmall" style={styles.pageSubtitle}>
              Choose care type, date & time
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

        {split ? (
          <View style={styles.split}>
            <View style={styles.splitAside}>
              {hero}
              {nurse ? (
                <View style={styles.asideCard}>
                  <NurseCard nurse={nurse} showBookButton={false} />
                </View>
              ) : null}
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
    </SafeAreaView>
  );
};

export default NurseAvailabilityScreen;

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
    justifyContent: "flex-start",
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
  asideCard: { flexShrink: 0 },
  asideSticky: { flexShrink: 0 },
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
  dateSection: { marginHorizontal: 16, marginTop: 14, marginBottom: -6 },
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
  selectedBlock: { paddingHorizontal: 16, paddingTop: 16 },
  feedbackBox: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginHorizontal: 16,
    marginTop: 12,
    alignItems: "center",
  },
  feedbackText: { color: colors.textMuted, fontSize: 13, textAlign: "center", marginTop: 8 },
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
  bottomBarShort: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 8,
    paddingBottom: 8,
  },
  bottomBarDesktop: {
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  selectionRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: colors.background,
  },
  selectionRowReady: { backgroundColor: colors.successSoft },
  selectionText: { color: colors.textMuted, fontSize: 13, flex: 1, marginLeft: 6 },
  selectionTextReady: { color: colors.successDark, fontWeight: "600" },
  bookBtn: {
    backgroundColor: colors.secondary,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 13,
    minHeight: 50,
    flexDirection: "row",
  },
  bookBtnDisabled: { backgroundColor: colors.gray, opacity: 0.45 },
  bookBtnText: { color: colors.onDark, fontWeight: "700", fontSize: 15, marginLeft: 8 },
});
