import React from "react";
import { Image, StyleSheet, View } from "react-native";
import { Button, Chip, Surface, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Nurse } from "../services/nurseApi";
import { colors, radii } from "../styles/colors";

type Props = {
  nurse: Nurse;
  onPress?: (nurse: Nurse) => void;
  onPressBook?: (nurse: Nurse) => void;
  showBookButton?: boolean;
};

const getPhoto = (nurse: Nurse) => {
  if (nurse.photo) return nurse.photo;
  const name = encodeURIComponent(nurse.name || "Nurse");
  return `https://ui-avatars.com/api/?name=${name}&background=EAF0FF&color=2F6BFF&size=256&rounded=true`;
};

export default function NurseCard({
  nurse,
  onPress,
  onPressBook,
  showBookButton = true,
}: Props) {
  const years = nurse.experience?.years ?? 0;
  const months = nurse.experience?.months ?? 0;
  const exp = months > 0 ? `${years}y ${months}m` : `${years} yrs`;
  const fee = nurse.fee ? `₹${nurse.fee}` : null;
  const isCaretaker = nurse.role?.toLowerCase().includes("care");

  return (
    <Surface style={styles.card} elevation={1}>
      <View style={styles.row}>
        <View style={styles.avatarWrap}>
          <Image source={{ uri: getPhoto(nurse) }} style={styles.image} />
        </View>
        <View style={styles.textWrap}>
          <Text variant="titleMedium" style={styles.name} numberOfLines={1} onPress={() => onPress?.(nurse)}>
            {nurse.name}
          </Text>
          <View style={styles.roleRow}>
            <MaterialCommunityIcons
              name={isCaretaker ? "hand-heart-outline" : "medical-bag"}
              size={14}
              color={colors.primary}
            />
            <Text variant="labelLarge" style={styles.role}>
              {nurse.role}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Chip
              compact
              icon="star"
              style={styles.ratingChip}
              textStyle={styles.ratingText}
            >
              {String(nurse.rating)}
            </Chip>
            <View style={styles.metaPill}>
              <MaterialCommunityIcons name="clock-outline" size={13} color={colors.textMuted} />
              <Text variant="labelSmall" style={styles.metaPillText}>
                {exp}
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

      {showBookButton && (
        <View style={styles.actions}>
          <Button
            mode="outlined"
            compact
            icon="account-circle-outline"
            style={styles.secondaryBtn}
            labelStyle={styles.btnLabel}
            onPress={() => onPress?.(nurse)}
          >
            Profile
          </Button>
          <Button
            mode="contained"
            compact
            icon="calendar-check"
            style={styles.primaryBtn}
            labelStyle={styles.btnLabel}
            buttonColor={colors.secondary}
            textColor={colors.onDark}
            onPress={() => onPressBook?.(nurse)}
          >
            Book
          </Button>
        </View>
      )}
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
    padding: 14,
  },
  row: { flexDirection: "row", alignItems: "center" },
  avatarWrap: { position: "relative" },
  image: {
    width: 68,
    height: 68,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
  },
  textWrap: { flex: 1, marginLeft: 14 },
  name: { fontWeight: "700", letterSpacing: -0.3, color: colors.text },
  roleRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  role: { color: colors.primary, fontWeight: "600", flex: 1 },
  metaRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  ratingChip: { backgroundColor: colors.primarySoft, height: 28 },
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
  metaPillText: { color: colors.textMuted, fontWeight: "600" },
  feePill: { backgroundColor: colors.successSoft },
  feeText: { color: colors.successDark, fontWeight: "700" },
  actions: { marginTop: 14, flexDirection: "row", gap: 8 },
  secondaryBtn: { flex: 1, borderRadius: radii.md, borderColor: colors.border },
  primaryBtn: { flex: 1.2, borderRadius: radii.md },
  btnLabel: { fontWeight: "700", fontSize: 12 },
});
