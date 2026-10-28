import React, { useEffect, useState } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "react-native-paper";
import { colors } from "../../styles/colors";

type Props = {
  name?: string;
  photo?: string | null;
  size?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

const initialsOf = (name?: string) => {
  const clean = String(name ?? "")
    .replace(/^dr\.?\s*/i, "")
    .trim();
  const letters = clean
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
  return letters || "?";
};

/**
 * Doctor / nurse avatar. Shows the uploaded photo and falls back to tinted initials
 * when there is no photo or the image fails to load (offline, broken URL).
 */
export default function ProviderAvatar({ name, photo, size = 68, radius = 18, style }: Props) {
  const [failed, setFailed] = useState(false);
  const uri = typeof photo === "string" ? photo.trim() : "";

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  const box = { width: size, height: size, borderRadius: radius };

  return (
    <View style={[styles.wrap, box, style]}>
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={[styles.image, box]}
          onError={() => setFailed(true)}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text style={[styles.initials, { fontSize: Math.round(size * 0.34) }]}>
          {initialsOf(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  image: {
    position: "absolute",
    top: 0,
    left: 0,
  },
  initials: {
    color: colors.primary,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
});
