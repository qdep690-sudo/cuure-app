import React from "react";
import { View, StyleSheet, TouchableOpacity } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { getFocusedRouteNameFromRoute } from "@react-navigation/native";
import { Text, Surface } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import HomeStackNavigator from "./HomeStackNavigator";
import DoctorStackNavigator from "./DoctorStackNavigator";
import NurseStackNavigator from "./NurseStackNavigator";
import ServicesScreen from "../screens/ServicesScreen";
import ProfileScreen from "../screens/ProfileScreen";
import { useResponsive } from "../styles/responsive";
import { colors } from "../styles/colors";

const Tab = createBottomTabNavigator();

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

const TAB_CONFIG: Record<string, { active: IconName; inactive: IconName; label: string }> = {
  Home: { active: "home", inactive: "home-outline", label: "Home" },
  Doctor: { active: "stethoscope", inactive: "stethoscope", label: "Doctors" },
  Care: { active: "hand-heart", inactive: "hand-heart-outline", label: "Care" },
  Services: { active: "room-service", inactive: "room-service-outline", label: "Services" },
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
          paddingBottom: Math.max(insets.bottom, layout.isShort ? 4 : 10),
          left: layout.tabInset,
          right: layout.tabInset,
        },
      ]}
    >
      <Surface
        style={[
          styles.bar,
          layout.isSmUp && styles.barDesktop,
          layout.isShort && styles.barCompact,
        ]}
        elevation={4}
      >
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const config = TAB_CONFIG[route.name];
          const color = focused ? colors.primary : colors.textMuted;

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityLabel={config.label}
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
                layout.isShort && styles.itemCompact,
                focused && styles.itemActive,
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
                style={{ color, fontWeight: "700", marginTop: layout.isShort ? 0 : 2 }}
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
    backgroundColor: colors.white,
    borderRadius: 24,
    paddingVertical: 8,
    paddingHorizontal: 8,
    width: "100%",
    borderWidth: 1,
    borderColor: colors.border,
  },
  barDesktop: {
    maxWidth: 620,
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
  barCompact: {
    paddingVertical: 4,
    borderRadius: 20,
  },
  itemCompact: {
    flexDirection: "row",
    gap: 6,
    minHeight: 38,
    paddingVertical: 6,
    borderRadius: 14,
  },
  itemActive: {
    backgroundColor: colors.primarySoft,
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
      <Tab.Screen name="Services" component={ServicesScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
};

export default MainNavigation;
