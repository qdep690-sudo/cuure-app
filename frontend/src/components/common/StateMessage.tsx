import React from "react";
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Button, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, radii } from "../../styles/colors";

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

type Props = {
  kind: "loading" | "error" | "empty";
  message: string;
  icon?: IconName;
  onRetry?: () => void;
  retryLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Centered loading / error / empty block used by every patient list screen. */
export default function StateMessage({ kind, message, icon, onRetry, retryLabel = "Try again", style }: Props) {
  const isError = kind === "error";
  const iconName: IconName = icon ?? (isError ? "wifi-off" : "magnify-close");

  return (
    <View style={[styles.wrap, style]}>
      {kind === "loading" ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : (
        <View style={[styles.iconCircle, isError && styles.iconCircleError]}>
          <MaterialCommunityIcons
            name={iconName}
            size={28}
            color={isError ? colors.danger : colors.primary}
          />
        </View>
      )}
      <Text variant="bodyMedium" style={[styles.text, isError && styles.textError]}>
        {message}
      </Text>
      {onRetry && kind !== "loading" && (
        <Button
          mode="contained"
          onPress={onRetry}
          buttonColor={colors.primary}
          style={styles.btn}
          labelStyle={styles.btnLabel}
        >
          {retryLabel}
        </Button>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 32,
    gap: 12,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  iconCircleError: { backgroundColor: colors.dangerSoft },
  text: { color: colors.textMuted, textAlign: "center", maxWidth: 320 },
  textError: { color: colors.dangerDark },
  btn: { marginTop: 4, borderRadius: radii.md },
  btnLabel: { fontWeight: "700" },
});
