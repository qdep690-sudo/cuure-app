import React, { useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, radii } from "../styles/colors";

export type TimeSlot = {
  id: string;
  label: string;
  available: boolean;
};

export type SlotGroup = {
  title: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  accent: string;
  accentSoft: string;
  slots: TimeSlot[];
};

type Props = {
  slots: TimeSlot[];
  selectedSlotId: string | null;
  onSelectSlot: (slot: TimeSlot | null) => void;
};

const INITIAL_VISIBLE = 6;

const GROUP_META: Record<
  string,
  { icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"]; accent: string; accentSoft: string }
> = {
  Morning: { icon: "weather-sunny", accent: "#D97706", accentSoft: "#FFF7ED" },
  Afternoon: { icon: "weather-partly-cloudy", accent: colors.sky, accentSoft: colors.skySoft },
  Evening: { icon: "weather-night", accent: colors.primary, accentSoft: colors.primarySoft },
};

const parseHour = (label: string): number => {
  const match = label.match(/^(\d{1,2}):\d{2}\s?(AM|PM)$/i);
  if (!match) return 0;
  const hour = Number(match[1]) % 12;
  const isPM = match[2].toUpperCase() === "PM";
  return hour + (isPM ? 12 : 0);
};

const getGroupTitle = (slot: TimeSlot): string => {
  const hour24 = parseHour(slot.label);
  if (hour24 < 12) return "Morning";
  if (hour24 < 17) return "Afternoon";
  return "Evening";
};

const TimeSlotsGrid = ({ slots, selectedSlotId, onSelectSlot }: Props) => {
  const groups = useMemo(() => {
    const grouped: Record<string, SlotGroup> = {};
    slots.forEach((slot) => {
      const title = getGroupTitle(slot);
      const meta = GROUP_META[title];
      if (!grouped[title]) {
        grouped[title] = { title, ...meta, slots: [] };
      }
      grouped[title].slots.push(slot);
    });
    return ["Morning", "Afternoon", "Evening"]
      .map((title) => grouped[title])
      .filter(Boolean) as SlotGroup[];
  }, [slots]);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const totalAvailable = useMemo(
    () => groups.reduce((acc, g) => acc + g.slots.filter((s) => s.available).length, 0),
    [groups]
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Available slots</Text>
          <Text style={styles.subtitle}>Tap a time to select</Text>
        </View>
        <View style={styles.countPill}>
          <MaterialCommunityIcons name="clock-check-outline" size={14} color={colors.successDark} />
          <Text style={styles.countTxt}>{totalAvailable} open</Text>
        </View>
      </View>

      {groups.map((g) => {
        const openCount = g.slots.filter((s) => s.available).length;
        const isExpanded = !!expanded[g.title];
        const visibleSlots = isExpanded ? g.slots : g.slots.slice(0, INITIAL_VISIBLE);
        const hiddenCount = g.slots.length - INITIAL_VISIBLE;

        return (
          <View key={g.title} style={[styles.group, { backgroundColor: g.accentSoft }]}>
            <View style={styles.groupHead}>
              <View style={[styles.groupIconWrap, { backgroundColor: colors.white }]}>
                <MaterialCommunityIcons name={g.icon} size={16} color={g.accent} />
              </View>
              <Text style={[styles.groupTitle, { color: g.accent }]}>{g.title}</Text>
              <Text style={styles.groupCount}>{openCount} open</Text>
            </View>

            <View style={styles.slotsWrap}>
              {visibleSlots.map((s) => {
                const isSelected = s.id === selectedSlotId;
                const disabled = !s.available;
                return (
                  <TouchableOpacity
                    key={s.id}
                    disabled={disabled}
                    onPress={() => onSelectSlot(isSelected ? null : s)}
                    activeOpacity={0.8}
                    style={[
                      styles.slotChip,
                      disabled && styles.slotChipDisabled,
                      isSelected && styles.slotChipSelected,
                    ]}
                  >
                    {isSelected && (
                      <MaterialCommunityIcons
                        name="check"
                        size={12}
                        color={colors.onDark}
                        style={{ marginRight: 4 }}
                      />
                    )}
                    <Text
                      style={[
                        styles.slotTxt,
                        disabled && styles.slotTxtDisabled,
                        isSelected && styles.slotTxtSelected,
                      ]}
                    >
                      {s.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {hiddenCount > 0 && (
              <TouchableOpacity
                onPress={() => setExpanded((prev) => ({ ...prev, [g.title]: !prev[g.title] }))}
                activeOpacity={0.7}
                style={styles.showMoreBtn}
              >
                <Text style={styles.showMoreTxt}>
                  {isExpanded ? "Show less" : `Show more (+${hiddenCount})`}
                </Text>
                <MaterialCommunityIcons
                  name={isExpanded ? "chevron-up" : "chevron-down"}
                  size={14}
                  color={colors.secondary}
                />
              </TouchableOpacity>
            )}
          </View>
        );
      })}
    </View>
  );
};

export default TimeSlotsGrid;

const styles = StyleSheet.create({
  wrap: {
    marginTop: 14,
    marginHorizontal: 16,
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  title: { fontSize: 16, fontWeight: "700", color: colors.text, letterSpacing: -0.2 },
  subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  countPill: {
    backgroundColor: colors.successSoft,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  countTxt: { color: colors.successDark, fontWeight: "700", fontSize: 11 },
  group: {
    marginTop: 10,
    borderRadius: radii.lg,
    padding: 12,
  },
  groupHead: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    gap: 8,
  },
  groupIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  groupTitle: { fontSize: 13, fontWeight: "700", flex: 1 },
  groupCount: { fontSize: 11, color: colors.textMuted, fontWeight: "600" },
  slotsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  slotChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
    minWidth: 92,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  slotChipSelected: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  slotChipDisabled: {
    backgroundColor: colors.lightGray,
    borderColor: "transparent",
    opacity: 0.7,
  },
  slotTxt: { fontSize: 13, color: colors.text, fontWeight: "700" },
  slotTxtSelected: { color: colors.onDark },
  slotTxtDisabled: { color: colors.gray, textDecorationLine: "line-through", fontWeight: "500" },
  showMoreBtn: {
    marginTop: 10,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    gap: 4,
  },
  showMoreTxt: { color: colors.secondary, fontSize: 12, fontWeight: "700" },
});
