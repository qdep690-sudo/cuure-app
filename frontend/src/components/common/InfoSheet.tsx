import React from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Button, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radii } from "../../styles/colors";
import { useResponsive } from "../../styles/responsive";

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

type Props = {
  visible: boolean;
  onClose: () => void;
  title: string;
  message: string;
  icon?: IconName;
  badge?: string;
  actionLabel?: string;
};

/** Friendly in-app message sheet (works on web + native, unlike Alert.alert). */
export default function InfoSheet({
  visible,
  onClose,
  title,
  message,
  icon = "clock-outline",
  badge = "Coming soon",
  actionLabel = "Got it",
}: Props) {
  const layout = useResponsive();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType={layout.isSmUp ? "fade" : "slide"}
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, layout.isSmUp && styles.overlayCentered]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Dismiss" />
        <View
          style={[
            styles.card,
            layout.isSmUp
              ? styles.cardDesktop
              : { paddingBottom: Math.max(insets.bottom, 16) + 12 },
          ]}
        >
          <View style={styles.iconCircle}>
            <MaterialCommunityIcons name={icon} size={28} color={colors.primary} />
          </View>
          {!!badge && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          )}
          <Text variant="titleLarge" style={styles.title}>
            {title}
          </Text>
          <Text variant="bodyMedium" style={styles.message}>
            {message}
          </Text>
          <Button
            mode="contained"
            buttonColor={colors.primary}
            style={styles.btn}
            labelStyle={styles.btnLabel}
            onPress={onClose}
          >
            {actionLabel}
          </Button>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "flex-end",
  },
  overlayCentered: {
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    alignItems: "center",
  },
  cardDesktop: {
    width: "100%",
    maxWidth: 420,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    marginTop: 12,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  badgeText: {
    color: colors.accentDark,
    fontWeight: "700",
    fontSize: 12,
    letterSpacing: 0.3,
  },
  title: {
    marginTop: 10,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  message: {
    marginTop: 6,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 21,
  },
  btn: {
    marginTop: 20,
    alignSelf: "stretch",
    borderRadius: radii.md,
  },
  btnLabel: { fontWeight: "700" },
});
