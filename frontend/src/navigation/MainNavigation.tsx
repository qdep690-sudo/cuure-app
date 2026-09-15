import React from "react";
import { View, StyleSheet, TouchableOpacity } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { getFocusedRouteNameFromRoute } from "@react-navigation/native";
import { Text, Surface, useTheme } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import HomeStackNavigator from "./HomeStackNavigator";
import DoctorStackNavigator from "./DoctorStackNavigator";
import NurseStackNavigator from "./NurseStackNavigator";
import ProfileScreen from "../screens/ProfileScreen";
import { useResponsive } from "../styles/responsive";

const Tab = createBottomTabNavigator();

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

const TAB_CONFIG: Record<string, { active: IconName; inactive: IconName; label: string }> = {
  Home: { active: "home", inactive: "home-outline", label: "Home" },
  Doctor: { active: "stethoscope", inactive: "stethoscope", label: "Doctors" },
  Care: { active: "hand-heart", inactive: "hand-heart-outline", label: "Care" },
  Profile: { active: "account", inactive: "account-outline", label: "Profile" },
};

/** Nested stack screens where the floating tab bar would block Continue / booking CTAs */
const HIDE_TAB_ROUTES = new Set([
  "AvailabilityDetails",
  "Booking",
  "NurseAvailability",
  "NurseBooking",
  "Reschedule",
  "NearbyProviders",
]);

function CustomTabBar({ state, navigation }: BottomTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const layout = useResponsive();

  const focusedRoute = state.routes[state.index];
  const nestedName = getFocusedRouteNameFromRoute(focusedRoute) ?? focusedRoute.name;
  if (HIDE_TAB_ROUTES.has(nestedName)) {
    return null;
  }

  return (
    <View
      style={[
        styles.wrap,
        {
          paddingBottom: Math.max(insets.bottom, 10),
          left: layout.tabInset,
          right: layout.tabInset,
        },
      ]}
    >
      <Surface
        style={[styles.bar, layout.isMdUp && styles.barDesktop]}
        elevation={4}
      >
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const config = TAB_CONFIG[route.name];
          const color = focused ? theme.colors.primary : theme.colors.onSurfaceVariant;

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              onPress={() => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigation.navigate(route.name);
                }
              }}
              style={[
                styles.item,
                focused && { backgroundColor: theme.colors.primaryContainer },
              ]}
              activeOpacity={0.85}
            >
              <MaterialCommunityIcons
                name={focused ? config.active : config.inactive}
                size={22}
                color={color}
              />
              <Text
                variant="labelSmall"
                style={{ color, fontWeight: "700", marginTop: 2 }}
              >
                {config.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    bottom: 0,
    alignItems: "center",
  },
  bar: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    paddingVertical: 8,
    paddingHorizontal: 8,
    width: "100%",
  },
  barDesktop: {
    maxWidth: 560,
    alignSelf: "center",
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    minHeight: 52,
    borderRadius: 18,
  },
});

const MainNavigation = () => {
  return (
    <Tab.Navigator
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeStackNavigator} />
      <Tab.Screen name="Doctor" component={DoctorStackNavigator} />
      <Tab.Screen name="Care" component={NurseStackNavigator} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
};

export default MainNavigation;
