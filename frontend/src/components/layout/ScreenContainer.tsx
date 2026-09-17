import React, { type ReactNode } from "react";
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../styles/colors";
import { useResponsive, pageInnerStyle, contentMaxWidth } from "../styles/responsive";

type Edge = "top" | "right" | "bottom" | "left";

type Props = {
  children: ReactNode;
  /** Scrollable body (default true for form/profile pages) */
  scroll?: boolean;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  /** sm form | md lists | lg wide dashboards */
  maxWidth?: keyof typeof contentMaxWidth | number;
  /** Extra bottom padding for floating tab bar */
  tabSafe?: boolean;
};

/**
 * Shared responsive page shell: SafeArea + centered max-width column.
 */
export default function ScreenContainer({
  children,
  scroll = false,
  edges = ["top"],
  style,
  contentStyle,
  maxWidth = "md",
  tabSafe = true,
}: Props) {
  const layout = useResponsive();
  const resolvedMax =
    typeof maxWidth === "number" ? maxWidth : contentMaxWidth[maxWidth] ?? layout.maxWidth;

  const inner = (
    <View
      style={[
        pageInnerStyle(layout, { maxWidth: resolvedMax }),
        tabSafe && styles.tabSafe,
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView style={[styles.root, style]} edges={edges}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scrollGrow}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scrollGrow: { flexGrow: 1, paddingBottom: 24 },
  tabSafe: { paddingBottom: 100 },
});
