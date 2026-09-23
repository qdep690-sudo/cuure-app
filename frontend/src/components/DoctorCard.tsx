import React from "react";
import { Image, StyleSheet, View } from "react-native";
import { Button, Chip, Surface, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Doctor } from "../services/api";
import { colors, radii } from "../styles/colors";
import { formatDoctorName } from "../utils/doctorName";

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

const getDoctorPhotoUri = (doctor: Doctor) => {
  if (doctor.photo) return doctor.photo;
  const encodedName = encodeURIComponent(doctor.name ?? "Doctor");
  return `https://ui-avatars.com/api/?name=${encodedName}&background=EAF0FF&color=2F6BFF&size=256&rounded=true`;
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
      <View
        style={styles.pressArea}
        // Surface doesn't take onPress; wrap interaction via Touchable from parent optional
      >
        <View style={[styles.row, isDesktopLike && styles.rowDesktop]}>
          <View style={styles.avatarWrap}>
            <Image
              source={{ uri: getDoctorPhotoUri(doctor) }}
              style={[styles.image, isDesktopLike && styles.imageDesktop]}
            />
            <View style={styles.onlineDot} />
          </View>

          <View style={styles.textWrap}>
            <Text
              variant="titleMedium"
              style={styles.name}
              numberOfLines={1}
              onPress={() => onPress?.(doctor)}
            >
              {formatDoctorName(doctor.name)}
            </Text>
            <View style={styles.specRow}>
              <MaterialCommunityIcons name="stethoscope" size={14} color={colors.primary} />
              <Text variant="labelLarge" style={styles.spec} numberOfLines={1}>
                {specialization}
              </Text>
            </View>

            <View style={styles.metaRow}>
              <Chip
                compact
                icon="star"
                style={styles.ratingChip}
                textStyle={styles.ratingText}
              >
                {String(rating)}
              </Chip>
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
        </View>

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
  image: {
    width: 68,
    height: 68,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
  },
  imageDesktop: {
    width: 84,
    height: 84,
    borderRadius: 22,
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
    backgroundColor: colors.primarySoft,
    height: 28,
  },
  ratingText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 12,
  },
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
