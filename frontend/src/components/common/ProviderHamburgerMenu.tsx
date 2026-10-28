import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { Divider, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radii } from "../../styles/colors";
import IconBubble from "./IconBubble";

export type ProviderMenuItemId = "home" | "appointments" | "schedule" | "profile" | "logout";

export interface ProviderHamburgerMenuProps {
  visible: boolean;
  onClose: () => void;
  onItemPress: (id: ProviderMenuItemId) => void;
  /** Doctor-only: shows the "Schedule & Availability" row. */
  showSchedule?: boolean;
}

type MenuRow = {
  id: Exclude<ProviderMenuItemId, "logout">;
  label: string;
  hint: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
};

const BASE_ROWS: MenuRow[] = [
  { id: "home", label: "Home", hint: "Dashboard and schedule", icon: "home-heart" },
  {
    id: "appointments",
    label: "Appointments",
    hint: "View and manage visits",
    icon: "calendar-check-outline",
  },
];

const SCHEDULE_ROW: MenuRow = {
  id: "schedule",
  label: "Schedule & Availability",
  hint: "Manage your calendar",
  icon: "calendar-month-outline",
};

const PROFILE_ROW: MenuRow = {
  id: "profile",
  label: "Profile",
  hint: "Account and settings",
  icon: "account-outline",
};

const DRAWER_MAX = 340;

function useDrawerWidth() {
  return useMemo(() => {
    const w = Dimensions.get("window").width;
    const max = Math.min(DRAWER_MAX, Math.round(w * 0.85));
    return Math.max(280, max);
  }, []);
}

const ProviderHamburgerMenu: React.FC<ProviderHamburgerMenuProps> = ({
  visible,
  onClose,
  onItemPress,
  showSchedule = false,
}) => {
  const rows = useMemo(
    () => (showSchedule ? [...BASE_ROWS, SCHEDULE_ROW, PROFILE_ROW] : [...BASE_ROWS, PROFILE_ROW]),
    [showSchedule]
  );
  const insets = useSafeAreaInsets();
  const drawerW = useDrawerWidth();
  const slideAnim = useRef(new Animated.Value(-drawerW)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const [modalShown, setModalShown] = useState(visible);

  useEffect(() => {
    if (visible) setModalShown(true);
  }, [visible]);

  useEffect(() => {
    if (!modalShown) return;

    if (visible) {
      slideAnim.setValue(-drawerW);
      fadeAnim.setValue(0);
      const id = requestAnimationFrame(() => {
        Animated.parallel([
          Animated.spring(slideAnim, {
            toValue: 0,
            useNativeDriver: true,
            damping: 22,
            stiffness: 220,
            mass: 0.9,
          }),
          Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 220,
            useNativeDriver: true,
          }),
        ]).start();
      });
      return () => cancelAnimationFrame(id);
    }

    const anim = Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -drawerW,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]);
    anim.start(({ finished }) => {
      if (finished) setModalShown(false);
    });
    return () => anim.stop();
  }, [visible, modalShown, drawerW, slideAnim, fadeAnim]);

  const select = (id: ProviderMenuItemId) => {
    onItemPress(id);
    onClose();
  };

  return (
    <Modal visible={modalShown} animationType="none" transparent onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.panel,
            {
              width: drawerW,
              paddingTop: Math.max(insets.top, 16),
              paddingBottom: Math.max(insets.bottom, 20),
              transform: [{ translateX: slideAnim }],
            },
          ]}
        >
          <View style={styles.brandBlock}>
            <View style={styles.brandGlow} />
            <View style={styles.brandTop}>
              <View style={styles.logoMark}>
                <MaterialCommunityIcons name="heart-pulse" size={22} color={colors.primary} />
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel="Close menu"
              >
                <MaterialCommunityIcons name="close" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>
            <Text variant="headlineSmall" style={styles.brandTitle}>
              Cuure
            </Text>
            <Text variant="bodyMedium" style={styles.brandSubtitle}>
              Care, without the hassle
            </Text>
          </View>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <Text variant="labelLarge" style={styles.sectionLabel}>
              Explore
            </Text>
            <View style={styles.card}>
              {rows.map((row) => (
                <TouchableOpacity
                  key={row.id}
                  style={styles.row}
                  activeOpacity={0.75}
                  onPress={() => select(row.id)}
                  accessibilityRole="button"
                  accessibilityLabel={row.label}
                >
                  <IconBubble name={row.icon} size={20} style={styles.rowIcon} />
                  <View style={styles.rowText}>
                    <Text variant="titleSmall" style={styles.rowLabel}>
                      {row.label}
                    </Text>
                    <Text variant="bodySmall" style={styles.rowHint}>
                      {row.hint}
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={20} color={colors.gray} />
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={styles.logoutBtn}
              activeOpacity={0.8}
              onPress={() => select("logout")}
            >
              <MaterialCommunityIcons name="logout" size={18} color={colors.danger} />
              <Text variant="titleSmall" style={styles.logoutText}>
                Switch account
              </Text>
            </TouchableOpacity>

            <Divider style={styles.footerDivider} />
            <Text variant="bodySmall" style={styles.footerMeta}>
              Cuure Health · v1.0
            </Text>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

export default ProviderHamburgerMenu;

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.overlay,
  },
  panel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.background,
    zIndex: 1,
    shadowColor: colors.secondary,
    shadowOffset: { width: 8, height: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 16,
  },
  brandBlock: {
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 18,
    overflow: "hidden",
  },
  brandGlow: {
    position: "absolute",
    width: 108,
    height: 108,
    borderRadius: 54,
    right: -20,
    top: -18,
    backgroundColor: colors.glow,
  },
  brandTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  logoMark: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(10,20,44,0.25)",
  },
  brandTitle: {
    color: colors.white,
    fontWeight: "700",
    marginTop: 10,
    letterSpacing: -0.3,
  },
  brandSubtitle: {
    color: colors.onDarkFaint,
    marginTop: 3,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    fontSize: 11,
    marginTop: 10,
    marginBottom: 8,
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    paddingHorizontal: 12,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowLabel: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 13,
    lineHeight: 16,
  },
  rowHint: {
    color: colors.textMuted,
    marginTop: 1,
    fontSize: 11,
  },
  logoutBtn: {
    marginTop: 14,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: "#FBD5D5",
    backgroundColor: "#FFF5F5",
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  logoutText: {
    color: colors.danger,
    fontWeight: "700",
  },
  footerDivider: {
    marginTop: 14,
    marginBottom: 8,
    backgroundColor: colors.border,
  },
  footerMeta: {
    textAlign: "center",
    color: colors.textMuted,
    fontSize: 11,
  },
});
