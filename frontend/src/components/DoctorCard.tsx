import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Button, Surface, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Doctor } from "../services/api";
import { colors, radii } from "../styles/colors";
import { formatDoctorName } from "../utils/doctorName";
import ProviderAvatar from "./common/ProviderAvatar";

type DoctorCardProps = {
  doctor: Doctor;
  isDesktopLike?: boolean;
  onPressAvailability?: (doctor: Doctor) => void;
  showAvailabilityButton?: boolean;
  onPress?: (doctor: Doctor) => void;
};

const getExperienceLabel = (experience: Doctor["experience"]) => {
  const years = experience?.years ?? 0;
  const months = experience?.months ?? 0;
  return months > 0 ? `${years}y ${months}m` : `${years} yrs`;
};

export default function DoctorCard({
  doctor,
  isDesktopLike,
  onPressAvailability,
  showAvailabilityButton = true,
  onPress,
}: DoctorCardProps) {
  const specialization = doctor.specialization ?? "-";
  const rating = doctor.rating ?? 0;
  const experience = getExperienceLabel(doctor.experience);
  const fee = doctor.fee ? `₹${doctor.fee}` : null;

  return (
    <Surface
      style={[styles.card, isDesktopLike && styles.cardDesktop]}
      elevation={1}
    >
      <View style={styles.pressArea}>
        <Pressable
          onPress={() => onPress?.(doctor)}
          disabled={!onPress}
          accessibilityRole={onPress ? "button" : undefined}
          accessibilityLabel={`View profile of ${formatDoctorName(doctor.name)}`}
          style={[styles.row, isDesktopLike && styles.rowDesktop]}
        >
          <View style={styles.avatarWrap}>
            <ProviderAvatar
              name={doctor.name}
              photo={doctor.photo}
              size={isDesktopLike ? 84 : 68}
              radius={isDesktopLike ? 22 : 18}
            />
            <View style={styles.onlineDot} />
          </View>

          <View style={styles.textWrap}>
            <Text variant="titleMedium" style={styles.name} numberOfLines={1}>
              {formatDoctorName(doctor.name)}
            </Text>
            <View style={styles.specRow}>
              <MaterialCommunityIcons name="stethoscope" size={14} color={colors.primary} />
              <Text variant="labelLarge" style={styles.spec} numberOfLines={1}>
                {specialization}
              </Text>
            </View>

            <View style={styles.metaRow}>
              <View style={styles.ratingChip}>
                <MaterialCommunityIcons name="star" size={14} color={colors.primary} />
                <Text style={styles.ratingText}>{String(rating)}</Text>
              </View>
              <View style={styles.metaPill}>
                <MaterialCommunityIcons name="clock-outline" size={13} color={colors.textMuted} />
                <Text variant="labelSmall" style={styles.metaPillText}>
                  {experience}
                </Text>
              </View>
              {fee && (
                <View style={[styles.metaPill, styles.feePill]}>
                  <Text variant="labelSmall" style={styles.feeText}>
                    {fee}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </Pressable>

        {showAvailabilityButton && (
          <View style={styles.actions}>
            <Button
              mode="outlined"
              compact
              icon="account-circle-outline"
              style={styles.secondaryBtn}
              labelStyle={styles.secondaryLabel}
              onPress={() => onPress?.(doctor)}
            >
              Profile
            </Button>
            <Button
              mode="contained"
              compact
              icon="calendar-check"
              style={styles.primaryBtn}
              labelStyle={styles.primaryLabel}
              buttonColor={colors.secondary}
              textColor={colors.onDark}
              onPress={() => onPressAvailability?.(doctor)}
            >
              Book
            </Button>
          </View>
        )}
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
    borderRadius: radii.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    shadowColor: colors.secondary,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  cardDesktop: {
    paddingVertical: 2,
  },
  pressArea: {
    padding: 14,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  rowDesktop: {
    alignItems: "center",
  },
  avatarWrap: {
    position: "relative",
  },
  onlineDot: {
    position: "absolute",
    right: 2,
    bottom: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.success,
    borderWidth: 2,
    borderColor: colors.white,
  },
  textWrap: {
    flex: 1,
    marginLeft: 14,
  },
  name: {
    fontWeight: "700",
    letterSpacing: -0.3,
    color: colors.text,
  },
  specRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
  },
  spec: {
    color: colors.primary,
    fontWeight: "600",
    flex: 1,
  },
  metaRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  ratingChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  ratingText: { color: colors.primary, fontWeight: "700", fontSize: 12 },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.lightGray,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  metaPillText: {
    color: colors.textMuted,
    fontWeight: "600",
  },
  feePill: {
    backgroundColor: colors.successSoft,
  },
  feeText: {
    color: colors.successDark,
    fontWeight: "700",
  },
  actions: {
    marginTop: 14,
    flexDirection: "row",
    gap: 8,
  },
  secondaryBtn: {
    flex: 1,
    borderRadius: radii.md,
    borderColor: colors.border,
  },
  secondaryLabel: {
    fontWeight: "700",
    fontSize: 12,
  },
  primaryBtn: {
    flex: 1.2,
    borderRadius: radii.md,
  },
  primaryLabel: {
    fontWeight: "700",
    fontSize: 12,
  },
});
