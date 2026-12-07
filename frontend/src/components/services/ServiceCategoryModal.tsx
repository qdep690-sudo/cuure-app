import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, radii } from "../../styles/colors";
import { useResponsive } from "../../styles/responsive";
import type { ServiceCategory, SubService } from "../../data/servicesData";

type Props = {
  /** Category whose popup is open (null = closed) */
  category: ServiceCategory | null;
  onClose: () => void;
  onSelectItem: (item: SubService) => void;
};

/**
 * Urban Company–style category popup: a centered white dialog on desktop
 * and a bottom sheet on phones, listing every sub-service of a category.
 */
export default function ServiceCategoryModal({ category, onClose, onSelectItem }: Props) {
  const layout = useResponsive();
  const insets = useSafeAreaInsets();
  const isSheet = !layout.isSmUp;
  const progress = useRef(new Animated.Value(0)).current;
  const [rendered, setRendered] = useState(false);
  const lastCategory = useRef<ServiceCategory | null>(null);

  useEffect(() => {
    if (category) {
      lastCategory.current = category;
      setRendered(true);
    }
  }, [category]);

  useEffect(() => {
    if (rendered && category) {
      Animated.timing(progress, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else if (rendered && !category) {
      Animated.timing(progress, {
        toValue: 0,
        duration: 170,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(() => setRendered(false));
    }
  }, [rendered, category, progress]);

  if (!rendered) return null;
  const active = category ?? lastCategory.current;
  if (!active) return null;

  const panelWidth = isSheet ? layout.width : Math.min(760, layout.width - 48);
  const cols = isSheet ? 1 : 2;
  const gridGap = 10;
  const gridPadding = 18;
  const tileWidth = (panelWidth - gridPadding * 2 - gridGap * (cols - 1)) / cols;

  const animatedStyle = {
    opacity: progress,
    transform: [
      {
        translateY: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [isSheet ? layout.height : 28, 0],
        }),
      },
    ],
  };

  return (
    <Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={onClose}>
      <View style={[styles.screen, isSheet ? styles.screenSheet : styles.screenDialog]}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable
            accessibilityLabel="Close services popup"
            accessibilityRole="button"
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.panel,
            isSheet ? styles.panelSheet : styles.panelDialog,
            { width: panelWidth, paddingBottom: isSheet ? Math.max(insets.bottom, 14) : 18 },
            animatedStyle,
          ]}
        >
          {isSheet ? <View style={styles.grabHandle} /> : null}
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <MaterialCommunityIcons name={active.icon} size={22} color={colors.primary} />
            </View>
            <View style={styles.headerCopy}>
              <Text style={styles.title}>{active.title}</Text>
              <Text style={styles.tagline} numberOfLines={2}>
                {active.tagline}
              </Text>
            </View>
            <Pressable
              accessibilityLabel={`Close ${active.title}`}
              accessibilityRole="button"
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
            >
              <MaterialCommunityIcons name="close" size={19} color={colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.gridContent, { paddingHorizontal: gridPadding }]}
          >
            <View style={[styles.grid, { gap: gridGap }]}>
              {active.items.map((item) => (
                <ServiceTile
                  key={item.id}
                  item={item}
                  width={tileWidth}
                  onSelect={() => onSelectItem(item)}
                />
              ))}
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

function ServiceTile({
  item,
  width,
  onSelect,
}: {
  item: SubService;
  width: number;
  onSelect: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Book ${item.label}`}
      onPress={onSelect}
      style={({ pressed }) => [styles.tile, { width }, pressed && styles.tilePressed]}
    >
      <View style={styles.tileIcon}>
        <MaterialCommunityIcons name={item.icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.tileCopy}>
        <Text style={styles.tileLabel} numberOfLines={1}>
          {item.label}
        </Text>
        <Text style={styles.tileDescription} numberOfLines={2}>
          {item.description}
        </Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={18} color={colors.gray} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  screenDialog: { justifyContent: "center", alignItems: "center" },
  screenSheet: { justifyContent: "flex-end", alignItems: "stretch" },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.overlay,
  },
  panel: {
    backgroundColor: colors.white,
    maxHeight: "82%",
    overflow: "hidden",
  },
  panelDialog: {
    borderRadius: 24,
    shadowColor: colors.secondary,
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.18,
    shadowRadius: 36,
    elevation: 12,
  },
  panelSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "88%",
  },
  grabHandle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D8DFEA",
    marginTop: 10,
    marginBottom: 2,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: { flex: 1 },
  title: { color: colors.secondary, fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },
  tagline: { color: colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 3 },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.lightGray,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.72 },
  gridContent: { paddingTop: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  tile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.white,
  },
  tilePressed: { backgroundColor: colors.primarySoft, borderColor: colors.primaryMuted },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  tileCopy: { flex: 1 },
  tileLabel: { color: colors.text, fontSize: 14, fontWeight: "700" },
  tileDescription: { color: colors.textMuted, fontSize: 12, lineHeight: 16, marginTop: 2 },
});
