import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, radii } from "../../styles/colors";
import { useResponsive } from "../../styles/responsive";

type Props = {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  title: string;
  subtitle?: string;
  /** Slightly smaller, single-row hero for secondary screens */
  compact?: boolean;
  titleSize?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

/** Ocean-blue hero card shared by patient list / step screens. */
export default function PageHero({
  icon,
  title,
  subtitle,
  compact = false,
  titleSize,
  style,
  children,
}: Props) {
  // Short viewports (landscape phones): skip the hero so the list gets the screen.
  const layout = useResponsive();
  if (layout.isShort) return null;
  return (
    <View style={[styles.hero, compact && styles.heroCompact, style]}>
      <View style={styles.glow} />
      <View style={styles.glowSoft} />
      <View style={styles.ring} />
      <View style={[compact ? styles.rowCompact : undefined]}>
        <View style={[styles.icon, compact && styles.iconCompact]}>
          <MaterialCommunityIcons name={icon} size={compact ? 20 : 24} color={colors.primary} />
        </View>
        <View style={compact ? styles.textCompact : undefined}>
          <Text
            variant="headlineSmall"
            style={[styles.title, titleSize && !compact ? { fontSize: titleSize, lineHeight: titleSize + 6 } : null]}
          >
            {title}
          </Text>
          {!!subtitle && (
            <Text variant="bodyMedium" style={styles.subtitle}>
              {subtitle}
            </Text>
          )}
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 18,
    marginTop: 8,
    marginBottom: 14,
    overflow: "hidden",
  },
  heroCompact: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  glow: {
    position: "absolute",
    right: -36,
    top: -36,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.glow,
  },
  glowSoft: {
    position: "absolute",
    left: -28,
    bottom: -40,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.glowSoft,
  },
  ring: {
    position: "absolute",
    right: 18,
    bottom: 14,
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: colors.ring,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  iconCompact: {
    width: 38,
    height: 38,
    borderRadius: 12,
    marginBottom: 0,
  },
  rowCompact: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  textCompact: {
    flex: 1,
  },
  title: {
    color: colors.onDark,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  subtitle: {
    color: colors.onDarkMuted,
    marginTop: 4,
  },
});
