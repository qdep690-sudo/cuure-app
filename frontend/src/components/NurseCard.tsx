import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Button, Surface, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Nurse } from "../services/nurseApi";
import { colors, radii } from "../styles/colors";
import ProviderAvatar from "./common/ProviderAvatar";

type Props = {
  nurse: Nurse;
  onPress?: (nurse: Nurse) => void;
  onPressBook?: (nurse: Nurse) => void;
  showBookButton?: boolean;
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
      <Pressable
        style={styles.row}
        onPress={() => onPress?.(nurse)}
        disabled={!onPress}
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityLabel={`View profile of ${nurse.name}`}
      >
        <View style={styles.avatarWrap}>
          <ProviderAvatar name={nurse.name} photo={nurse.photo} size={68} radius={18} />
        </View>
        <View style={styles.textWrap}>
          <Text variant="titleMedium" style={styles.name} numberOfLines={1}>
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
            <View style={styles.ratingChip}>
              <MaterialCommunityIcons name="star" size={14} color={colors.primary} />
              <Text style={styles.ratingText}>{String(nurse.rating)}</Text>
            </View>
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
      </Pressable>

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
    shadowColor: colors.secondary,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  row: { flexDirection: "row", alignItems: "center" },
  avatarWrap: { position: "relative" },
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
  metaPillText: { color: colors.textMuted, fontWeight: "600" },
  feePill: { backgroundColor: colors.successSoft },
  feeText: { color: colors.successDark, fontWeight: "700" },
  actions: { marginTop: 14, flexDirection: "row", gap: 8 },
  secondaryBtn: { flex: 1, borderRadius: radii.md, borderColor: colors.border },
  primaryBtn: { flex: 1.2, borderRadius: radii.md },
  btnLabel: { fontWeight: "700", fontSize: 12 },
});
