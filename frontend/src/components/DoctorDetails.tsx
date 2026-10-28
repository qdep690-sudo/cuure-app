import React, { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Button, Chip, Divider, IconButton, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Doctor } from "../services/api";
import { getAvailableSlots } from "../services/bookingApi";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";
import { formatDoctorName } from "../utils/doctorName";
import { GROUP_META, GROUP_ORDER, getGroupTitle } from "../utils/scheduleGroups";
import IconBubble from "./common/IconBubble";
import ProviderAvatar from "./common/ProviderAvatar";

const todayDateKey = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

type TimingsState = { status: "loading" | "ready" | "error"; groups: { title: string; range: string }[] };

type Props = {
  doctor: Doctor | null;
  visible: boolean;
  onClose: () => void;
  onPressAvailability?: (doctor: Doctor) => void;
};

const getRatingTag = (rating: Doctor["rating"]) => {
  if (typeof rating !== "number") return { label: "Good", tone: "good" as const };
  if (rating >= 4.7) return { label: "Excellent", tone: "excellent" as const };
  if (rating >= 4.3) return { label: "Good", tone: "good" as const };
  return { label: "Average", tone: "avg" as const };
};

export default function DoctorDetails({
  doctor,
  visible,
  onClose,
  onPressAvailability,
}: Props) {
  const insets = useSafeAreaInsets();
  const layout = useResponsive();
  const isDesktopLike = layout.isSmUp;

  const [timings, setTimings] = useState<TimingsState>({ status: "loading", groups: [] });

  useEffect(() => {
    if (!doctor || !visible) return;
    let cancelled = false;
    setTimings({ status: "loading", groups: [] });
    getAvailableSlots(doctor.id, todayDateKey())
      .then((slots) => {
        if (cancelled) return;
        const byGroup: Record<string, string[]> = {};
        slots.forEach((label) => {
          const title = getGroupTitle(label);
          (byGroup[title] ??= []).push(label);
        });
        const groups = GROUP_ORDER.filter((title) => byGroup[title]?.length).map((title) => {
          const times = byGroup[title];
          const range = times.length > 1 ? `${times[0]} – ${times[times.length - 1]}` : times[0];
          return { title, range };
        });
        setTimings({ status: "ready", groups });
      })
      .catch(() => {
        if (!cancelled) setTimings({ status: "error", groups: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [doctor?.id, visible]);

  if (!doctor) return null;

  const years = doctor.experience?.years ?? 0;
  const months = doctor.experience?.months ?? 0;
  const experience = months > 0 ? `${years} yrs ${months} months` : `${years} yrs`;

  const certificateUrl =
    (typeof doctor.certificate_image === "string" && doctor.certificate_image.trim()) ||
    (typeof doctor.certificateImage === "string" && doctor.certificateImage.trim()) ||
    "";
  const hasCertificate = certificateUrl.length > 0;
  const ratingTag = getRatingTag(doctor.rating);
  const fee = doctor.fee ? `₹${doctor.fee}` : "On request";

  const openUrl = async (url: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) await Linking.openURL(url);
    } catch {
      // ignore
    }
  };

  return (
    <Modal
      visible={visible}
      animationType={isDesktopLike ? "fade" : "slide"}
      transparent
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, isDesktopLike && styles.overlayCentered]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            isDesktopLike
              ? [styles.sheetDesktop, { paddingBottom: 16 }]
              : { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          {isDesktopLike ? (
            <View style={styles.desktopHeader}>
              <Text variant="titleMedium" style={styles.desktopHeaderTitle}>
                Doctor profile
              </Text>
              <IconButton icon="close" size={20} onPress={onClose} accessibilityLabel="Close" />
            </View>
          ) : (
            <View style={styles.handle} />
          )}

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
            <View style={styles.hero}>
              <View style={styles.heroGlow} />
              <ProviderAvatar name={doctor.name} photo={doctor.photo} size={72} radius={20} />
              <View style={styles.heroText}>
                <Text variant="titleLarge" style={styles.name}>
                  {formatDoctorName(doctor.name)}
                </Text>
                <Text variant="bodyMedium" style={styles.spec}>
                  {doctor.specialization}
                </Text>
                <View style={styles.chipRow}>
                  <Chip
                    compact
                    icon="star"
                    style={styles.ratingChip}
                    textStyle={{ color: colors.primary, fontWeight: "700" }}
                  >
                    {String(doctor.rating)}
                  </Chip>
                  <Chip
                    compact
                    style={[
                      styles.toneChip,
                      ratingTag.tone === "excellent" && { backgroundColor: colors.successSoft },
                      ratingTag.tone === "good" && { backgroundColor: colors.primarySoft },
                      ratingTag.tone === "avg" && { backgroundColor: colors.warningSoft },
                    ]}
                    textStyle={{ fontWeight: "700", color: colors.text }}
                  >
                    {ratingTag.label}
                  </Chip>
                </View>
              </View>
            </View>

            <View style={styles.statRow}>
              <View style={styles.statTile}>
                <IconBubble name="clock-outline" size={18} style={styles.statIcon} />
                <Text variant="labelSmall" style={styles.statLabel}>
                  Experience
                </Text>
                <Text variant="titleSmall" style={styles.statValue}>
                  {experience}
                </Text>
              </View>
              <View style={styles.statTile}>
                <IconBubble
                  name="currency-inr"
                  size={18}
                  style={styles.statIcon}
                  backgroundColor={colors.successSoft}
                  color={colors.successDark}
                />
                <Text variant="labelSmall" style={styles.statLabel}>
                  Fee
                </Text>
                <Text variant="titleSmall" style={styles.statValue}>
                  {fee}
                </Text>
              </View>
            </View>

            <View style={styles.section}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                About
              </Text>
              <Text variant="bodyMedium" style={styles.info}>
                {doctor.about?.trim()
                  ? doctor.about
                  : "Experienced doctor providing high-quality care with a patient-first approach."}
              </Text>
            </View>

            <Divider style={styles.divider} />

            <View style={styles.section}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                Available timings
              </Text>
              {timings.status === "loading" ? (
                <View style={styles.timingsLoadingRow}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text variant="bodySmall" style={styles.info}>
                    Loading schedule...
                  </Text>
                </View>
              ) : timings.status === "error" ? (
                <Text variant="bodySmall" style={styles.info}>
                  Unable to load schedule. Please try again.
                </Text>
              ) : timings.groups.length === 0 ? (
                <Text variant="bodySmall" style={styles.info}>
                  No availability configured for today.
                </Text>
              ) : (
                <View style={styles.timingsWrap}>
                  {timings.groups.map((g) => {
                    const meta = GROUP_META[g.title as keyof typeof GROUP_META];
                    return (
                      <View key={g.title} style={[styles.timingRow, { backgroundColor: meta.accentSoft }]}>
                        <MaterialCommunityIcons name={meta.icon} size={16} color={meta.accent} />
                        <Text variant="labelLarge" style={[styles.timingGroupTitle, { color: meta.accent }]}>
                          {g.title}
                        </Text>
                        <Text variant="bodySmall" style={styles.timingRange}>
                          {g.range}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            <Divider style={styles.divider} />

            <View style={styles.section}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                Documents
              </Text>
              {hasCertificate ? (
                <Button
                  mode="outlined"
                  icon="certificate"
                  style={styles.docBtn}
                  textColor={colors.primary}
                  onPress={() => openUrl(certificateUrl)}
                >
                  View certificate
                </Button>
              ) : (
                <View style={styles.emptyDoc}>
                  <MaterialCommunityIcons name="file-document-outline" size={18} color={colors.gray} />
                  <Text variant="bodySmall" style={{ color: colors.textMuted }}>
                    Certificate not uploaded
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Button mode="outlined" onPress={onClose} style={styles.footerBtn} textColor={colors.text}>
              Close
            </Button>
            <Button
              mode="contained"
              icon="calendar-check"
              buttonColor={colors.secondary}
              textColor={colors.onDark}
              style={styles.footerBtnPrimary}
              onPress={() => {
                onClose();
                onPressAvailability?.(doctor);
              }}
            >
              {layout.width < 380 ? "Availability" : "Check availability"}
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "flex-end",
  },
  overlayCentered: {
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: "88%",
    paddingTop: 8,
  },
  sheetDesktop: {
    width: "100%",
    maxWidth: 560,
    maxHeight: "85%",
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 24px 60px rgba(15,27,45,0.25)" } as object) : {}),
  },
  desktopHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  desktopHeaderTitle: {
    fontWeight: "700",
    color: colors.text,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 8,
  },
  scrollBody: {
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  hero: {
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
    marginBottom: 14,
  },
  heroGlow: {
    position: "absolute",
    right: -24,
    top: -24,
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: colors.glow,
  },
  heroText: {
    flex: 1,
    marginLeft: 14,
  },
  name: {
    color: colors.onDark,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  spec: {
    color: colors.onDarkMuted,
    marginTop: 2,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  ratingChip: {
    backgroundColor: colors.primarySoft,
  },
  toneChip: {
    backgroundColor: colors.primarySoft,
  },
  statRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 8,
  },
  statTile: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    marginBottom: 8,
  },
  statLabel: {
    color: colors.textMuted,
    fontWeight: "600",
  },
  statValue: {
    fontWeight: "700",
    color: colors.text,
    marginTop: 2,
  },
  section: {
    marginTop: 10,
  },
  sectionTitle: {
    fontWeight: "700",
    marginBottom: 6,
    letterSpacing: -0.2,
  },
  info: {
    color: colors.textMuted,
    lineHeight: 21,
  },
  timingsLoadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  timingsWrap: {
    gap: 8,
  },
  timingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  timingGroupTitle: {
    fontWeight: "700",
    flex: 1,
  },
  timingRange: {
    color: colors.textMuted,
    fontWeight: "600",
  },
  divider: {
    marginVertical: 14,
    backgroundColor: colors.border,
  },
  docBtn: {
    alignSelf: "flex-start",
    borderRadius: radii.md,
    borderColor: colors.primary,
  },
  emptyDoc: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.lightGray,
    borderRadius: radii.md,
    padding: 12,
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.white,
  },
  footerBtn: {
    flex: 1,
    borderRadius: radii.md,
    borderColor: colors.border,
  },
  footerBtnPrimary: {
    flex: 1.6,
    borderRadius: radii.md,
  },
});
