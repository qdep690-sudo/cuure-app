import { MD3LightTheme, configureFonts, type MD3Theme } from "react-native-paper";

const fontConfig = {
  fontFamily: "System",
} as const;

export const paperTheme: MD3Theme = {
  ...MD3LightTheme,
  roundness: 16,
  colors: {
    ...MD3LightTheme.colors,
    primary: "#2F6BFF",
    primaryContainer: "#EAF0FF",
    onPrimary: "#FFFFFF",
    onPrimaryContainer: "#0B2A7A",
    secondary: "#0B1220",
    secondaryContainer: "#E8EAEE",
    onSecondary: "#FFFFFF",
    onSecondaryContainer: "#0B1220",
    tertiary: "#22C55E",
    tertiaryContainer: "#ECFDF5",
    background: "#F3F5F8",
    onBackground: "#0A0A0B",
    surface: "#FFFFFF",
    onSurface: "#0A0A0B",
    surfaceVariant: "#EEF1F5",
    onSurfaceVariant: "#6B7280",
    outline: "#E6EAF0",
    outlineVariant: "#EEF1F5",
    error: "#EF4444",
    elevation: {
      ...MD3LightTheme.colors.elevation,
      level0: "transparent",
      level1: "#FFFFFF",
      level2: "#FFFFFF",
      level3: "#FFFFFF",
      level4: "#FFFFFF",
      level5: "#FFFFFF",
    },
  },
  fonts: configureFonts({ config: fontConfig }),
};

export const appColors = {
  primary: paperTheme.colors.primary,
  primarySoft: paperTheme.colors.primaryContainer,
  secondary: paperTheme.colors.secondary,
  background: paperTheme.colors.background,
  white: paperTheme.colors.surface,
  text: paperTheme.colors.onSurface,
  textMuted: paperTheme.colors.onSurfaceVariant,
  border: paperTheme.colors.outline,
  success: paperTheme.colors.tertiary,
  danger: paperTheme.colors.error,
};
