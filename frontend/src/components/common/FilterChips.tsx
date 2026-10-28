import React from "react";
import { Pressable, ScrollView, StyleSheet } from "react-native";
import { Text } from "react-native-paper";
import { colors, radii } from "../../styles/colors";

type Option = { id: string; label: string };

type Props = {
  options: Option[];
  selectedId: string;
  onSelect: (id: string) => void;
  /** Extends the scroll area to the screen edge: pass the page's horizontal padding. */
  bleed?: number;
  maxChipWidth?: number;
};

/** Horizontally scrollable single-select chip row (specialty / role filters). */
export default function FilterChips({
  options,
  selectedId,
  onSelect,
  bleed = 0,
  maxChipWidth = 220,
}: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.scroll, { marginHorizontal: -bleed }]}
      contentContainerStyle={[styles.row, { paddingHorizontal: bleed }]}
    >
      {options.map((item) => {
        const selected = item.id === selectedId;
        return (
          <Pressable
            key={item.id}
            onPress={() => onSelect(item.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={[
              styles.chip,
              { maxWidth: maxChipWidth },
              selected ? styles.chipSelected : styles.chipIdle,
            ]}
          >
            <Text
              style={[styles.text, selected && styles.textSelected]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 0, marginBottom: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingBottom: 10,
  },
  chip: {
    borderRadius: radii.pill,
    minHeight: 36,
    minWidth: 44,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipIdle: {
    backgroundColor: colors.white,
    borderColor: colors.border,
  },
  text: {
    color: colors.text,
    fontWeight: "600",
    fontSize: 13,
    lineHeight: 16,
  },
  textSelected: {
    color: colors.onDark,
    fontWeight: "700",
  },
});
