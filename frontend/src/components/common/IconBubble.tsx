import React from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, radii } from "../../styles/colors";

type IconBubbleProps = {
  name: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  size?: number;
  color?: string;
  backgroundColor?: string;
  style?: ViewStyle;
};

/** Soft rounded vector icon chip — used across home, doctors, booking. */
export default function IconBubble({
  name,
  size = 20,
  color = colors.primary,
  backgroundColor = colors.primarySoft,
  style,
}: IconBubbleProps) {
  return (
    <View style={[styles.wrap, { backgroundColor }, style]}>
      <MaterialCommunityIcons name={name} size={size} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
