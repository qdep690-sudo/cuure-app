import type { NativeStackNavigationOptions } from "@react-navigation/native-stack";
import { colors } from "../styles/colors";

/** Native header shared by patient stacks (white bar, dark title). */
export const brandedHeader: NativeStackNavigationOptions = {
  headerShown: true,
  headerStyle: { backgroundColor: colors.white },
  headerTintColor: colors.text,
  headerTitleStyle: { color: colors.text, fontWeight: "700", fontSize: 18 },
  headerShadowVisible: true,
  headerBackButtonDisplayMode: "minimal",
  contentStyle: { backgroundColor: colors.background },
};
