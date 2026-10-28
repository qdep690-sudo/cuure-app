import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, radii } from "../../styles/colors";

export type AvailabilityCardOption = {
  id: string;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  description: string;
};

type Props = {
  options: AvailabilityCardOption[];
  selectedIds: string[];
  /** Options that can't be chosen right now (shown dimmed). */
  lockedIds?: string[];
  /** Options that behave as multi-select and show a checkbox. */
  checkIds?: string[];
  onSelect: (id: string) => void;
  disabled?: boolean;
};

export default function AvailabilityTypeCards({
  options,
  selectedIds,
  lockedIds = [],
  checkIds = [],
  onSelect,
  disabled,
}: Props) {
  return (
    <View style={styles.grid}>
      {options.map((opt) => {
        const active = selectedIds.includes(opt.id);
        const locked = lockedIds.includes(opt.id);
        const hasCheck = checkIds.includes(opt.id);
        return (
          <Pressable
            key={opt.id}
            onPress={() => onSelect(opt.id)}
            disabled={disabled || locked}
            style={[styles.card, active && styles.cardActive, (disabled || locked) && styles.cardDisabled]}
            accessibilityRole={hasCheck ? "checkbox" : "button"}
            accessibilityState={{ selected: active, checked: hasCheck ? active : undefined, disabled: disabled || locked }}
          >
            <View style={[styles.iconWrap, active && styles.iconWrapActive]}>
              <MaterialCommunityIcons name={opt.icon} size={18} color={active ? colors.onDark : colors.primary} />
            </View>
            <View style={styles.textWrap}>
              <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
                {opt.label}
              </Text>
              <Text style={[styles.desc, active && styles.descActive]} numberOfLines={1}>
                {opt.description}
              </Text>
            </View>
            {hasCheck && (
              <MaterialCommunityIcons
                name={active ? "checkbox-marked" : "checkbox-blank-outline"}
                size={20}
                color={active ? colors.onDark : colors.gray}
              />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  card: {
    flexGrow: 1,
    flexBasis: "30%",
    minWidth: 150,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  cardActive: { backgroundColor: colors.secondary, borderColor: colors.secondary },
  cardDisabled: { opacity: 0.5 },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  iconWrapActive: { backgroundColor: "rgba(255,255,255,0.14)" },
  textWrap: { flex: 1 },
  label: { fontSize: 13, fontWeight: "700", color: colors.text },
  labelActive: { color: colors.onDark },
  desc: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  descActive: { color: colors.onDarkMuted },
});
