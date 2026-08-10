import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Linking,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useSession } from "../context/SessionContext";
import {
  getCareBookings,
  getDoctorBookings,
  type CareBooking,
  type DoctorBooking,
} from "../services/providerApi";
import {
  mediaAbsoluteUrl,
  updateBooking,
  uploadBookingMedia,
  type VisitOutcome,
} from "../services/bookingApi";
import { colors, radii } from "../styles/colors";
import { isMissedVisit, isVisitLocked, displayOutcome, visitStatus, notifyUser, DOCTOR_CANCEL_OPTION } from "../utils/visitOutcome";
import FloatingCallFab from "../components/common/FloatingCallFab";

type Filter = "upcoming" | "past" | "all";

type UnifiedBooking = {
  id: string;
  rawId: number;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  date: string;
  slot: string;
  mode: string;
  status: string;
  detail: string;
  extra?: string;
  outcome: string;
  outcomeNote: string;
  outcomeMarkedBy: string;
  doctorNote: string;
  doctorMediaUrl: string;
  doctorMediaName: string;
  rescheduleNotice: string;
  isDoctorBooking: boolean;
};

const toDateKey = (raw: string) => String(raw).slice(0, 10);

const formatDate = (raw: string) => {
  const d = new Date(`${toDateKey(raw)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
};

const isUpcoming = (raw: string) => {
  const key = toDateKey(raw);
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return key >= todayKey;
};

const mapDoctorRow = (b: DoctorBooking): UnifiedBooking => ({
  id: `d-${b.id}`,
  rawId: Number(b.id),
  patientName: b.patient_name,
  patientPhone: b.patient_phone,
  patientEmail: b.patient_email,
  date: b.date,
  slot: b.slot,
  mode: b.mode,
  status: b.status,
  detail: b.symptoms || "No symptoms noted",
  outcome: b.outcome || "",
  outcomeNote: b.outcome_note || "",
  outcomeMarkedBy: b.outcome_marked_by || "",
  doctorNote: b.doctor_note || "",
  doctorMediaUrl: b.doctor_media_url || "",
  doctorMediaName: b.doctor_media_name || "",
  rescheduleNotice: b.reschedule_notice || "",
  isDoctorBooking: true,
});

const ProviderBookingsScreen = () => {
  const { session } = useSession();
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [doctorRows, setDoctorRows] = useState<DoctorBooking[]>([]);
  const [careRows, setCareRows] = useState<CareBooking[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const isDoctor = session?.role === "doctor";
  const providerId = session && session.role !== "patient" ? session.id : "";

  const load = useCallback(async () => {
    if (!providerId || !session || session.role === "patient") return;
    setError("");
    try {
      if (session.role === "doctor") {
        setDoctorRows(await getDoctorBookings(providerId));
        setCareRows([]);
      } else {
        setCareRows(await getCareBookings(providerId));
        setDoctorRows([]);
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to load bookings");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [providerId, session]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load])
  );

  const bookings: UnifiedBooking[] = useMemo(() => {
    if (isDoctor) {
      return doctorRows.map(mapDoctorRow);
    }
    return careRows.map((b) => ({
      id: `c-${b.id}`,
      rawId: b.id,
      patientName: b.patient_name,
      patientPhone: b.patient_phone,
      patientEmail: b.patient_email,
      date: b.date,
      slot: b.slot,
      mode: `${b.mode} · ${b.care_package}`,
      status: b.status,
      detail: b.care_needs || "Care needs not specified",
      extra: [b.patient_age ? `Age ${b.patient_age}` : "", b.patient_notes, b.patient_address]
        .filter(Boolean)
        .join(" · "),
      outcome: "",
      outcomeNote: "",
      outcomeMarkedBy: "",
      doctorNote: "",
      doctorMediaUrl: "",
      doctorMediaName: "",
      rescheduleNotice: "",
      isDoctorBooking: false,
    }));
  }, [isDoctor, doctorRows, careRows]);

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (filter === "all") return true;
      const up = isUpcoming(b.date);
      return filter === "upcoming" ? up : !up;
    });
  }, [bookings, filter]);

  const todayCount = bookings.filter((b) => {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    return toDateKey(b.date) === todayKey;
  }).length;

  const applyDoctorUpdate = (updated: Awaited<ReturnType<typeof updateBooking>>) => {
    setDoctorRows((prev) =>
      prev.map((row) =>
        Number(row.id) === Number(updated.id)
          ? {
              ...row,
              ...updated,
              id: updated.id,
            }
          : row
      )
    );
    setNoteDrafts((prev) => ({
      ...prev,
      [updated.id]: updated.doctor_note || "",
    }));
  };

  const markOutcome = async (bookingId: number, outcome: VisitOutcome) => {
    setSavingId(bookingId);
    try {
      const updated = await updateBooking(bookingId, {
        outcome,
        marked_by: "doctor",
      });
      applyDoctorUpdate(updated);
      notifyUser("Saved", `Visit cancelled. Visible on patient side too.`);
    } catch (e: any) {
      notifyUser("Update failed", e?.message ?? "Try again");
    } finally {
      setSavingId(null);
    }
  };

  const saveNote = async (bookingId: number) => {
    const note = (noteDrafts[bookingId] ?? "").trim();
    if (!note) {
      notifyUser("Empty note", "Write a description before saving.");
      return;
    }
    setSavingId(bookingId);
    try {
      // Saving a note auto-marks the visit as Consulted (backend + local).
      const updated = await updateBooking(bookingId, {
        doctor_note: note,
        outcome: "completed",
        marked_by: "doctor",
      });
      applyDoctorUpdate(updated);
      notifyUser(
        "Saved as Consulted",
        "Note saved and visit marked Consulted on patient and doctor sides."
      );
    } catch (e: any) {
      notifyUser("Save failed", e?.message ?? "Try again");
    } finally {
      setSavingId(null);
    }
  };

  const onPickFile = async (bookingId: number, file: File) => {
    setSavingId(bookingId);
    try {
      const uri = URL.createObjectURL(file);
      const updated = await uploadBookingMedia(bookingId, {
        uri,
        name: file.name,
        type: file.type || "application/octet-stream",
      });
      applyDoctorUpdate(updated);
      notifyUser(
        "Uploaded · Consulted",
        "Attachment saved and visit marked Consulted for patient and doctor."
      );
    } catch (e: any) {
      notifyUser("Upload failed", e?.message ?? "Try again");
    } finally {
      setSavingId(null);
    }
  };

  if (!session || session.role === "patient") {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.error}>Provider session required</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.hero}>
        <View style={styles.heroGlow} />
        <Text style={styles.kicker}>
          {isDoctor ? "DOCTOR INBOX" : "CARE INBOX"}
        </Text>
        <Text style={styles.title}>Hello, {session.name.split(" ")[0]}</Text>
        <Text style={styles.subtitle}>
          {session.title} · {todayCount} today · {bookings.length} total
        </Text>
      </View>

      <View style={styles.filters}>
        {(["upcoming", "past", "all"] as Filter[]).map((f) => {
          const active = filter === f;
          return (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {f === "upcoming" ? "Upcoming" : f === "past" ? "Past" : "All"}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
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
          showsVerticalScrollIndicator={false}
        >
          {!!error && <Text style={styles.error}>{error}</Text>}
          {!filtered.length && !error && (
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons
                name="calendar-blank-outline"
                size={36}
                color={colors.textMuted}
              />
              <Text style={styles.emptyTitle}>No bookings yet</Text>
              <Text style={styles.emptySub}>
                When patients book you, they'll show up here.
              </Text>
            </View>
          )}
          {filtered.map((b) => {
            const expanded = expandedId === b.id;
            const upcoming = isUpcoming(b.date);
            const effective = displayOutcome({
              outcome: b.outcome,
              doctorNote: b.doctorNote,
              doctorMediaUrl: b.doctorMediaUrl,
              isUpcoming: upcoming,
            });
            const locked = isVisitLocked({
              outcome: b.outcome,
              doctorNote: b.doctorNote,
              doctorMediaUrl: b.doctorMediaUrl,
              isUpcoming: upcoming,
            });
            const missed = isMissedVisit(effective);
            const status = visitStatus({
              outcome: b.outcome,
              doctorNote: b.doctorNote,
              doctorMediaUrl: b.doctorMediaUrl,
              markedBy: b.outcomeMarkedBy,
              isUpcoming: upcoming,
            });
            return (
              <View key={b.id} style={styles.card}>
                <Pressable
                  onPress={() => setExpandedId(expanded ? null : b.id)}
                  style={styles.cardTop}
                >
                  <View style={styles.patientAvatar}>
                    <Text style={styles.patientInitials}>
                      {b.patientName
                        .split(" ")
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((p) => p[0]!.toUpperCase())
                        .join("") || "P"}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.patientName}>{b.patientName}</Text>
                    <Text style={styles.meta}>
                      {formatDate(b.date)} · {b.slot}
                    </Text>
                  </View>
                  <View style={styles.statusActions}>
                    <Pressable
                      style={styles.iconBtn}
                      onPress={() => {
                        if (!b.patientPhone) {
                          Alert.alert("No phone", "Patient phone not available");
                          return;
                        }
                        Linking.openURL(`tel:${b.patientPhone}`);
                      }}
                      accessibilityLabel="Call patient"
                    >
                      <MaterialCommunityIcons
                        name="phone"
                        size={16}
                        color={colors.primary}
                      />
                    </Pressable>
                    <Pressable
                      style={styles.iconBtn}
                      onPress={() => {
                        if (!b.patientPhone) {
                          Alert.alert("No phone", "Patient phone not available");
                          return;
                        }
                        const digits = b.patientPhone.replace(/\D/g, "");
                        const wa = `https://wa.me/91${digits.replace(/^91/, "")}`;
                        Linking.openURL(wa);
                      }}
                      accessibilityLabel="Message patient"
                    >
                      <MaterialCommunityIcons
                        name="message-text-outline"
                        size={16}
                        color={colors.primary}
                      />
                    </Pressable>
                    <View style={styles.statusPill}>
                      <Text style={styles.statusText}>{status.label}</Text>
                    </View>
                  </View>
                </Pressable>

                <View style={styles.row}>
                  <MaterialCommunityIcons
                    name={isDoctor ? "video-outline" : "home-heart"}
                    size={16}
                    color={colors.primary}
                  />
                  <Text style={styles.rowText}>{b.mode}</Text>
                </View>
                <View style={styles.row}>
                  <MaterialCommunityIcons
                    name={isDoctor ? "stethoscope" : "hand-heart-outline"}
                    size={16}
                    color={colors.primary}
                  />
                  <Text style={styles.rowText}>{b.detail}</Text>
                </View>
                {!!b.extra && (
                  <View style={styles.row}>
                    <MaterialCommunityIcons
                      name="note-text-outline"
                      size={16}
                      color={colors.primary}
                    />
                    <Text style={styles.rowText}>{b.extra}</Text>
                  </View>
                )}
                {!!b.rescheduleNotice && (
                  <View style={styles.rescheduleBanner}>
                    <MaterialCommunityIcons
                      name="calendar-alert"
                      size={16}
                      color="#B45309"
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rescheduleTitle}>Patient rescheduled</Text>
                      <Text style={styles.rescheduleText}>{b.rescheduleNotice}</Text>
                    </View>
                    <Pressable
                      onPress={async () => {
                        try {
                          const updated = await updateBooking(b.rawId, {
                            reschedule_notice: "",
                          });
                          applyDoctorUpdate(updated);
                        } catch (e: any) {
                          notifyUser("Update failed", e?.message ?? "Try again");
                        }
                      }}
                      hitSlop={8}
                    >
                      <Text style={styles.rescheduleDismiss}>Got it</Text>
                    </Pressable>
                  </View>
                )}
                {!!b.doctorNote && (
                  <Text style={styles.notePreview}>Note: {b.doctorNote}</Text>
                )}
                {!!b.doctorMediaUrl && (
                  <Pressable
                    onPress={() =>
                      Linking.openURL(mediaAbsoluteUrl(b.doctorMediaUrl))
                    }
                  >
                    <Text style={styles.mediaLink}>
                      Attachment: {b.doctorMediaName || "Open file"}
                    </Text>
                  </Pressable>
                )}

                {b.isDoctorBooking && (
                  <>
                    <Pressable
                      onPress={() => setExpandedId(expanded ? null : b.id)}
                      style={styles.expandBtn}
                    >
                      <Text style={styles.expandText}>
                        {expanded
                          ? "Hide actions"
                          : locked
                            ? "View visit status"
                            : "Update visit"}
                      </Text>
                      <MaterialCommunityIcons
                        name={expanded ? "chevron-up" : "chevron-down"}
                        size={18}
                        color={colors.primary}
                      />
                    </Pressable>

                    {expanded && (
                      <View style={styles.actionsBox}>
                        {locked ? (
                          <View style={styles.lockedBox}>
                            <MaterialCommunityIcons
                              name="lock-outline"
                              size={18}
                              color={colors.textMuted}
                            />
                            <Text style={styles.lockedText}>
                              {missed
                                ? `${status.label} — no reports found.`
                                : "Consulted — actions locked."}
                            </Text>
                          </View>
                        ) : (
                          <>
                            <Pressable
                              style={styles.cancelBtn}
                              disabled={savingId === b.rawId}
                              onPress={() =>
                                markOutcome(b.rawId, DOCTOR_CANCEL_OPTION.value)
                              }
                            >
                              <Text style={styles.cancelBtnText}>Cancel</Text>
                            </Pressable>

                            <Text style={[styles.actionsLabel, { marginTop: 12 }]}>
                              Description
                            </Text>
                            <TextInput
                              style={styles.noteInput}
                              multiline
                              placeholder="Write visit summary, advice, or remarks..."
                              placeholderTextColor={colors.gray}
                              value={noteDrafts[b.rawId] ?? b.doctorNote ?? ""}
                              onChangeText={(t) =>
                                setNoteDrafts((prev) => ({
                                  ...prev,
                                  [b.rawId]: t,
                                }))
                              }
                            />
                            <Pressable
                              style={styles.primaryBtn}
                              disabled={savingId === b.rawId}
                              onPress={() => saveNote(b.rawId)}
                            >
                              <Text style={styles.primaryBtnText}>
                                Save description
                              </Text>
                            </Pressable>

                            <Text style={[styles.actionsLabel, { marginTop: 12 }]}>
                              Camera / file upload
                            </Text>
                            <View style={styles.uploadRow}>
                              {Platform.OS === "web" ? (
                                // @ts-expect-error web file input
                                <input
                                  ref={(el: HTMLInputElement | null) => {
                                    fileInputRefs.current[b.rawId] = el;
                                  }}
                                  type="file"
                                  accept="image/*,application/pdf"
                                  capture="environment"
                                  style={{ display: "none" }}
                                  onChange={(e: any) => {
                                    const file = e?.target?.files?.[0];
                                    if (file) onPickFile(b.rawId, file);
                                    e.target.value = "";
                                  }}
                                />
                              ) : null}
                              <Pressable
                                style={styles.secondaryBtn}
                                disabled={savingId === b.rawId}
                                onPress={() => {
                                  if (Platform.OS === "web") {
                                    fileInputRefs.current[b.rawId]?.click();
                                  } else {
                                    notifyUser(
                                      "Upload",
                                      "Open this screen on web to upload photos/PDFs."
                                    );
                                  }
                                }}
                              >
                                <MaterialCommunityIcons
                                  name="camera-plus-outline"
                                  size={18}
                                  color={colors.primary}
                                />
                                <Text style={styles.secondaryBtnText}>
                                  Camera / upload
                                </Text>
                              </Pressable>
                            </View>
                          </>
                        )}
                        {savingId === b.rawId && (
                          <ActivityIndicator
                            color={colors.primary}
                            style={{ marginTop: 10 }}
                          />
                        )}
                      </View>
                    )}
                  </>
                )}

                <View style={styles.contactRow}>
                  <Text style={styles.contact}>{b.patientPhone}</Text>
                  <Text style={styles.contactDot}>·</Text>
                  <Text style={styles.contact} numberOfLines={1}>
                    {b.patientEmail}
                  </Text>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}
      <FloatingCallFab mode="support" stackIndex={0} />
    </SafeAreaView>
  );
};

export default ProviderBookingsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  hero: {
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 20,
    overflow: "hidden",
  },
  heroGlow: {
    position: "absolute",
    right: -36,
    top: -36,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.glow,
  },
  kicker: {
    color: colors.onDarkFaint,
    fontWeight: "700",
    letterSpacing: 0.8,
    fontSize: 11,
  },
  title: {
    color: colors.onDark,
    fontSize: 24,
    fontWeight: "800",
    marginTop: 6,
    letterSpacing: -0.4,
  },
  subtitle: { color: colors.onDarkMuted, marginTop: 4, fontSize: 13 },
  filters: {
    flexDirection: "row",
    paddingHorizontal: 16,
    marginTop: 14,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  filterText: { color: colors.text, fontWeight: "700", fontSize: 13 },
  filterTextActive: { color: colors.onDark },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { padding: 16, paddingBottom: 120 },
  error: { color: colors.danger, marginBottom: 12 },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    marginTop: 12,
    fontWeight: "700",
    color: colors.text,
    fontSize: 16,
  },
  emptySub: {
    marginTop: 6,
    color: colors.textMuted,
    textAlign: "center",
    fontSize: 13,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  cardTop: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  patientAvatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  patientInitials: { color: colors.primary, fontWeight: "800", fontSize: 13 },
  patientName: { fontWeight: "700", color: colors.text, fontSize: 15 },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  statusActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  statusPill: {
    backgroundColor: colors.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: 120,
  },
  statusText: {
    color: colors.successDark,
    fontWeight: "700",
    fontSize: 11,
  },
  cancelBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: "#FEE2E2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  cancelBtnText: { fontSize: 13, fontWeight: "700", color: "#B91C1C" },
  row: { flexDirection: "row", alignItems: "flex-start", marginBottom: 6 },
  rowText: { flex: 1, marginLeft: 8, color: colors.text, fontSize: 13 },
  outcomeLine: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  notePreview: { marginTop: 4, fontSize: 12, color: colors.textMuted },
  rescheduleBanner: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 10,
    padding: 10,
  },
  rescheduleTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#B45309",
  },
  rescheduleText: {
    marginTop: 2,
    fontSize: 12,
    color: "#92400E",
    lineHeight: 16,
  },
  rescheduleDismiss: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  mediaLink: {
    marginTop: 4,
    fontSize: 12,
    color: colors.primary,
    fontWeight: "600",
  },
  expandBtn: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.primarySoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  expandText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  actionsBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionsLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textMuted,
    marginBottom: 8,
  },
  lockHint: {
    fontSize: 11,
    color: colors.textMuted,
    marginBottom: 8,
  },
  lockedBox: {
    marginTop: 14,
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    backgroundColor: colors.lightGray,
    borderRadius: 10,
    padding: 12,
  },
  lockedText: {
    flex: 1,
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 17,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.lightGray,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  chipText: { fontSize: 12, fontWeight: "600", color: colors.text },
  chipTextActive: { color: colors.onDark },
  noteInput: {
    minHeight: 80,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 10,
    textAlignVertical: "top",
    color: colors.text,
    backgroundColor: "#fff",
    fontSize: 13,
  },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  primaryBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  uploadRow: { flexDirection: "row", gap: 8 },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.primarySoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  secondaryBtnText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  contactRow: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  contact: { color: colors.textMuted, fontSize: 12, flexShrink: 1 },
  contactDot: { color: colors.gray, marginHorizontal: 6 },
});
