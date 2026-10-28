import { useMemo } from "react";
import { useWindowDimensions, type ViewStyle } from "react-native";

/** MUI-aligned breakpoints */
export const breakpoints = {
  xs: 0,
  sm: 600,
  md: 900,
  lg: 1200,
  xl: 1536,
} as const;

/** Centered content max widths by density */
export const contentMaxWidth = {
  sm: 560,
  md: 860,
  lg: 1120,
  xl: 1280,
} as const;

export type ResponsiveLayout = {
  width: number;
  height: number;
  /** ≥ 600 */
  isSmUp: boolean;
  /** ≥ 900 */
  isMdUp: boolean;
  /** ≥ 1200 */
  isLgUp: boolean;
  /** Legacy alias used by existing screens */
  isDesktopLike: boolean;
  /** Viewport height < 520 (landscape phones, tiny screens): compact chrome, no tall heroes */
  isShort: boolean;
  /** Bottom space to reserve for the floating tab bar */
  tabBarSpace: number;
  /** Horizontal page padding */
  pad: number;
  /** Vertical section gap */
  gap: number;
  /** Preferred content max width for list/detail screens */
  maxWidth: number;
  /** Form / auth card max width */
  formMaxWidth: number;
  /** FlatList / grid column count for provider cards */
  cardColumns: number;
  /** Slightly larger titles on desktop */
  titleSize: number;
  subtitleSize: number;
  /** Tab bar side inset */
  tabInset: number;
};

export function useResponsive(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();

  return useMemo(() => {
    const isSmUp = width >= breakpoints.sm;
    const isMdUp = width >= breakpoints.md;
    const isLgUp = width >= breakpoints.lg;
    const isShort = height < 520;

    return {
      width,
      height,
      isSmUp,
      isMdUp,
      isLgUp,
      isDesktopLike: isMdUp,
      isShort,
      tabBarSpace: isShort ? 76 : 100,
      pad: isLgUp ? 32 : isMdUp ? 28 : isSmUp ? 20 : 16,
      gap: isMdUp ? 20 : 14,
      // Phones use the full width; portrait tablets get a readable centered column.
      maxWidth: isLgUp
        ? contentMaxWidth.lg
        : isMdUp
          ? contentMaxWidth.md
          : isSmUp
            ? 720
            : contentMaxWidth.lg,
      formMaxWidth: contentMaxWidth.sm,
      cardColumns: isLgUp ? 3 : isMdUp ? 2 : 1,
      titleSize: isMdUp ? 28 : 22,
      subtitleSize: isMdUp ? 16 : 14,
      tabInset: isMdUp ? Math.max(24, (width - contentMaxWidth.lg) / 2) : 16,
    };
  }, [width, height]);
}

/** Style helper: centered column with max width */
export function pageInnerStyle(layout: ResponsiveLayout, opts?: { maxWidth?: number }): ViewStyle {
  return {
    width: "100%",
    maxWidth: opts?.maxWidth ?? layout.maxWidth,
    alignSelf: "center",
    paddingHorizontal: layout.pad,
    flex: 1,
  };
}
