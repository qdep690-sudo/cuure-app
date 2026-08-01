import React from "react";
import { TouchableOpacity, Text, StyleSheet } from "react-native";
import { colors } from "../../styles/colors";
import { radii, spacing } from "../../styles/spacing";

interface Props {
  title: string;
  onPress?: () => void;
}

const Button: React.FC<Props> = ({ title, onPress }) => {
  return (
    <TouchableOpacity style={styles.btn} onPress={onPress} activeOpacity={0.85}>
      <Text style={styles.text}>{title}</Text>
    </TouchableOpacity>
  );
};

export default Button;

const styles = StyleSheet.create({
  btn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.sm,
    alignItems: "center",
  },
  text: {
    color: colors.white,
    fontWeight: "600",
    fontSize: 15,
    letterSpacing: 0.2,
  },
});
