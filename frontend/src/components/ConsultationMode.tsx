import React from "react";
import { StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, radii } from "../styles/colors";

export type ConsultMode = "Video" | "In-Clinic" | "At-Home";

type ConsultationModeToggleProps = {
  value: ConsultMode;
  onChange: (mode: ConsultMode) => void;
  style?: StyleProp<ViewStyle>;
};

const MODE_OPTIONS: {
  id: ConsultMode;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  label: string;
}[] = [
  { id: "At-Home", icon: "home-outline", label: "Home" },
  { id: "In-Clinic", icon: "hospital-building", label: "Clinic" },
  { id: "Video", icon: "video-outline", label: "Video" },
];

const ConsultationModeToggle = ({ value, onChange, style }: ConsultationModeToggleProps) => {
  return (
    <View style={[styles.wrap, style]}>
      <Text variant="labelLarge" style={styles.sectionLabel}>
        Consultation mode
      </Text>
      <View style={styles.modeToggle}>
        {MODE_OPTIONS.map((mode) => {
          const active = value === mode.id;
          return (
            <TouchableOpacity
              key={mode.id}
              style={[styles.modeBtn, active && styles.modeBtnActive]}
              onPress={() => onChange(mode.id)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <View
                style={[
                  styles.iconWrap,
                  { backgroundColor: active ? colors.onDarkBorder : colors.primarySoft },
                ]}
              >
                <MaterialCommunityIcons
                  name={mode.icon}
                  size={16}
                  color={active ? colors.onDark : colors.primary}
                />
              </View>
              <Text
                variant="labelLarge"
                style={[styles.modeBtnText, active && styles.modeBtnTextActive]}
              >
                {mode.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 16,
    marginTop: 14,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginBottom: 8,
    marginLeft: 4,
  },
  modeToggle: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    gap: 6,
  },
  modeBtnActive: {
    backgroundColor: colors.secondary,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  modeBtnText: {
    color: colors.text,
    fontWeight: "700",
  },
  modeBtnTextActive: {
    color: colors.onDark,
  },
});

export default ConsultationModeToggle;
