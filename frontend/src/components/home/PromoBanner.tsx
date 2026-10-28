import React from "react";
import { View, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { Button, Surface, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, radii } from "../../styles/colors";

type Props = {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  kicker: string;
  title: string;
  subtitle: string;
  cta: string;
  onPress: () => void;
  /** ocean = deep blue hero card, light = white card with blue accents */
  variant?: "ocean" | "light";
  style?: StyleProp<ViewStyle>;
};

/** Call-to-action card used on patient Home (appointments / book near you). */
export default function PromoBanner({
  icon,
  kicker,
  title,
  subtitle,
  cta,
  onPress,
  variant = "ocean",
  style,
}: Props) {
  const ocean = variant === "ocean";

  return (
    <Surface
      style={[styles.container, ocean ? styles.ocean : styles.light, style]}
      elevation={ocean ? 2 : 1}
    >
      <View style={[styles.blob, ocean ? styles.blobOcean : styles.blobLight]} />
      <View style={[styles.blobSmall, ocean ? styles.blobSmallOcean : styles.blobSmallLight]} />
      <View style={[styles.ring, !ocean && styles.ringLight]} />

      <View style={styles.textWrap}>
        <View style={[styles.iconBadge, !ocean && styles.iconBadgeLight]}>
          <MaterialCommunityIcons
            name={icon}
            size={22}
            color={ocean ? colors.primary : colors.primaryDark}
          />
        </View>
        <Text variant="labelMedium" style={[styles.kicker, !ocean && styles.kickerLight]}>
          {kicker}
        </Text>
        <Text variant="headlineSmall" style={[styles.title, !ocean && styles.titleLight]}>
          {title}
        </Text>
        <Text variant="bodyMedium" style={[styles.subtitle, !ocean && styles.subtitleLight]}>
          {subtitle}
        </Text>
        <Button
          mode="contained"
          onPress={onPress}
          style={styles.cta}
          contentStyle={styles.ctaContent}
          labelStyle={styles.ctaLabel}
          buttonColor={ocean ? colors.white : colors.primary}
          textColor={ocean ? colors.secondary : colors.white}
          icon="arrow-right"
        >
          {cta}
        </Button>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: radii.xl,
    padding: 22,
    overflow: "hidden",
  },
  ocean: {
    backgroundColor: colors.secondary,
  },
  light: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  blob: {
    position: "absolute",
    right: -32,
    top: -32,
    width: 150,
    height: 150,
    borderRadius: 75,
  },
  blobOcean: { backgroundColor: colors.glow },
  blobLight: { backgroundColor: colors.primarySoft },
  blobSmall: {
    position: "absolute",
    left: -30,
    bottom: -40,
    width: 110,
    height: 110,
    borderRadius: 55,
  },
  blobSmallOcean: { backgroundColor: colors.glowSoft },
  blobSmallLight: { backgroundColor: colors.accentSoft },
  ring: {
    position: "absolute",
    right: 24,
    bottom: 24,
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: colors.ring,
  },
  ringLight: { borderColor: colors.primaryMuted },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  iconBadgeLight: { backgroundColor: colors.primarySoft },
  textWrap: { gap: 6 },
  kicker: {
    color: colors.onDarkFaint,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  kickerLight: { color: colors.textMuted },
  title: {
    color: colors.onDark,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  titleLight: { color: colors.text },
  subtitle: {
    color: colors.onDarkMuted,
    marginBottom: 8,
  },
  subtitleLight: { color: colors.textMuted },
  cta: {
    alignSelf: "flex-start",
    borderRadius: 12,
    marginTop: 8,
  },
  ctaContent: { paddingHorizontal: 4, flexDirection: "row-reverse" },
  ctaLabel: { fontWeight: "700" },
});
