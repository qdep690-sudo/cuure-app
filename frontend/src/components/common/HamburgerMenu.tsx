import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  View,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ScrollView,
  Animated,
  Dimensions,
} from "react-native";
import { Text, Divider } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radii } from "../../styles/colors";
import IconBubble from "./IconBubble";

export type HamburgerMenuItemId =
  | "patient"
  | "doctor"
  | "services"
  | "payment"
  | "nursing"
  | "records"
  | "reports"
  | "logout";

export interface HamburgerMenuProps {
  visible: boolean;
  onClose: () => void;
  onItemPress: (id: HamburgerMenuItemId) => void;
}

type MenuRow = {
  id: HamburgerMenuItemId;
  label: string;
  hint: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
};

const PRIMARY_ROWS: MenuRow[] = [
  { id: "patient", label: "Patient home", hint: "Book care & browse", icon: "home-heart" },
  { id: "doctor", label: "Doctors", hint: "Find specialists", icon: "stethoscope" },
  { id: "services", label: "Services", hint: "Explore healthcare services", icon: "room-service-outline" },
  { id: "payment", label: "Payments", hint: "Bills & receipts", icon: "credit-card-outline" },
  { id: "nursing", label: "Nursing", hint: "At-home support", icon: "hand-heart-outline" },
];

const SECONDARY_ROWS: MenuRow[] = [
  { id: "records", label: "Health records", hint: "Your profile & history", icon: "folder-account-outline" },
  { id: "reports", label: "Reports", hint: "Rx & lab results", icon: "file-document-outline" },
];

const DRAWER_MAX = 340;

function useDrawerWidth() {
  return useMemo(() => {
    const w = Dimensions.get("window").width;
    return Math.min(DRAWER_MAX, Math.round(w * 0.86));
  }, []);
}

const HamburgerMenu: React.FC<HamburgerMenuProps> = ({
  visible,
  onClose,
  onItemPress,
}) => {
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

  const select = (id: HamburgerMenuItemId) => {
    onItemPress(id);
    onClose();
  };

  const renderRow = (row: MenuRow) => (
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
  );

  return (
    <Modal
      visible={modalShown}
      animationType="none"
      transparent
      onRequestClose={onClose}
    >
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
          {/* Brand header */}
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
            <View style={styles.card}>{PRIMARY_ROWS.map(renderRow)}</View>

            <Text variant="labelLarge" style={[styles.sectionLabel, { marginTop: 18 }]}>
              Account
            </Text>
            <View style={styles.card}>{SECONDARY_ROWS.map(renderRow)}</View>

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

export default HamburgerMenu;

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
    right: -30,
    top: -30,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.glow,
  },
  brandTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  logoMark: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.onDarkSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  brandTitle: {
    color: colors.onDark,
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  brandSubtitle: {
    color: colors.onDarkMuted,
    marginTop: 2,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
  },
  rowText: {
    flex: 1,
    gap: 1,
  },
  rowLabel: {
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.2,
  },
  rowHint: {
    color: colors.textMuted,
  },
  logoutBtn: {
    marginTop: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.dangerSoft,
    borderRadius: radii.md,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  logoutText: {
    color: colors.danger,
    fontWeight: "700",
  },
  footerDivider: {
    marginTop: 20,
    marginBottom: 10,
    backgroundColor: colors.border,
  },
  footerMeta: {
    textAlign: "center",
    color: colors.gray,
    marginBottom: 4,
  },
});
