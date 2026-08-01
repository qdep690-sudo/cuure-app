import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { Doctor } from "../services/api";
import { colors } from "../styles/colors";
import { radii, spacing } from "../styles/spacing";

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
  return months > 0 ? `${years} yrs ${months} months` : `${years} yrs`;
};

const getDoctorPhotoUri = (doctor: Doctor) => {
  if (doctor.photo) return doctor.photo;
  const encodedName = encodeURIComponent(doctor.name ?? "Doctor");
  return `https://ui-avatars.com/api/?name=${encodedName}&background=DBEAFE&color=2563EB&size=256&rounded=true`;
};

const getRecommendationLabel = (rating: Doctor["rating"]) => {
  if (typeof rating !== "number") return "95%";
  const percentage = Math.min(99, Math.max(90, Math.round(rating * 20)));
  return `${percentage}%`;
};

export default function DoctorCard({
  doctor,
  isDesktopLike,
  onPressAvailability,
  showAvailabilityButton = true,
  onPress,
}: DoctorCardProps) {
  const specialization = doctor.specialization ?? "-";
  const rating = doctor.rating ?? "-";
  const experience = getExperienceLabel(doctor.experience);
  const recommendation = getRecommendationLabel(doctor.rating);

  return (
    <TouchableOpacity activeOpacity={0.85} onPress={() => onPress?.(doctor)}>
      <View style={[styles.card, isDesktopLike && styles.cardDesktop]}>
        <View style={[styles.row, isDesktopLike && styles.rowDesktop]}>
          <Image
            source={{ uri: getDoctorPhotoUri(doctor) }}
            style={[styles.image, isDesktopLike && styles.imageDesktop]}
          />

          <View style={styles.textWrap}>
            <Text style={[styles.name, isDesktopLike && styles.nameDesktop]}>
              {doctor.name ?? "-"}
            </Text>
            <Text style={styles.sub}>{specialization}</Text>
            <Text style={styles.subMuted}>{experience} experience</Text>
          </View>

          {isDesktopLike && showAvailabilityButton && (
            <TouchableOpacity
              style={[styles.button, styles.buttonDesktop]}
              onPress={() => onPressAvailability?.(doctor)}
            >
              <Text style={styles.buttonText}>Check availability</Text>
            </TouchableOpacity>
          )}
        </View>

        {!isDesktopLike && showAvailabilityButton && (
          <TouchableOpacity
            style={styles.button}
            onPress={() => onPressAvailability?.(doctor)}
          >
            <Text style={styles.buttonText}>Check availability</Text>
          </TouchableOpacity>
        )}

        <View style={styles.badgesRow}>
          <View style={styles.badge}>
            <Text style={styles.badgeValue}>{recommendation}</Text>
            <Text style={styles.badgeText}>Recommended</Text>
          </View>
          <View style={styles.badge}>
            <Text style={styles.badgeValue}>{rating}</Text>
            <Text style={styles.badgeText}>Rating</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  cardDesktop: {
    paddingVertical: 20,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  rowDesktop: {
    alignItems: "center",
  },
  image: {
    width: 72,
    height: 72,
    borderRadius: radii.sm,
    backgroundColor: colors.lightGray,
  },
  imageDesktop: {
    width: 88,
    height: 88,
  },
  textWrap: {
    flex: 1,
    marginLeft: 14,
  },
  name: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.2,
  },
  nameDesktop: {
    fontSize: 20,
  },
  sub: {
    marginTop: 4,
    fontSize: 13,
    color: colors.primary,
    fontWeight: "600",
  },
  subMuted: {
    marginTop: 4,
    fontSize: 13,
    color: colors.textMuted,
  },
  button: {
    marginTop: 14,
    backgroundColor: colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radii.sm,
    alignSelf: "flex-start",
  },
  buttonDesktop: {
    marginLeft: 20,
    marginTop: 0,
  },
  buttonText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "600",
  },
  badgesRow: {
    marginTop: 14,
    flexDirection: "row",
    gap: 16,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  badgeValue: {
    backgroundColor: colors.primarySoft,
    color: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
    fontWeight: "700",
    fontSize: 12,
    overflow: "hidden",
  },
  badgeText: {
    fontSize: 12,
    color: colors.textMuted,
  },
});
