import React from "react";
import { View, StyleSheet, TouchableOpacity } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Text, Surface } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ProviderBookingsScreen from "../screens/ProviderBookingsScreen";
import ProviderProfileScreen from "../screens/ProviderProfileScreen";
import DoctorHomeScreen from "../screens/DoctorHomeScreen";
import DoctorScheduleScreen from "../screens/DoctorScheduleScreen";
import CareHomeScreen from "../screens/CareHomeScreen";
import NurseHomeWeb from "../screens/NurseHomeWeb";
import { useSession } from "../context/SessionContext";
import { colors } from "../styles/colors";
import { useResponsive } from "../styles/responsive";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

function ProviderTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const layout = useResponsive();

  const labels: Record<string, { active: IconName; inactive: IconName; label: string }> = {
    Home: {
      active: "home",
      inactive: "home-outline",
      label: "Home",
    },
    Bookings: {
      active: "calendar-check",
      inactive: "calendar-check-outline",
      label: "Appointments",
    },
    Account: {
      active: "account",
      inactive: "account-outline",
      label: "Profile",
    },
  };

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
          const config = labels[route.name] ?? {
            active: "circle" as IconName,
            inactive: "circle-outline" as IconName,
            label: route.name,
          };
          const color = focused ? colors.onDark : colors.textMuted;
          return (
            <TouchableOpacity
              key={route.key}
              onPress={() => {
                if (!focused) navigation.navigate(route.name);
              }}
              style={[styles.item, layout.isShort && styles.itemCompact, focused && styles.itemActive]}
              activeOpacity={0.85}
            >
              <MaterialCommunityIcons
                name={focused ? config.active : config.inactive}
                size={22}
                color={color}
              />
              {/* On narrow phones only the active tab shows its label, so nothing is truncated. */}
              {(focused || layout.width >= 400) && (
                <Text variant="labelSmall" style={[styles.label, { color }]} numberOfLines={1}>
                  {config.label}
                </Text>
              )}
            </TouchableOpacity>
          );
        })}
      </Surface>
    </View>
  );
}

function ProviderTabs() {
  const { session } = useSession();
  const isDoctor = session?.role === "doctor";

  // Use unified responsive screens - DoctorHomeScreen and CareHomeScreen handle both mobile and web
  const HomeComponent = isDoctor ? DoctorHomeScreen : CareHomeScreen;

  return (
    <Tab.Navigator
      initialRouteName="Home"
      tabBar={(props) => <ProviderTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeComponent} />
      <Tab.Screen name="Bookings" component={ProviderBookingsScreen} />
      <Tab.Screen name="Account" component={ProviderProfileScreen} />
    </Tab.Navigator>
  );
}

export default function ProviderNavigation() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ProviderTabs" component={ProviderTabs} />
      <Stack.Screen
        name="DoctorSchedule"
        component={DoctorScheduleScreen}
        options={{ headerShown: false, animation: "slide_from_right" }}
      />
    </Stack.Navigator>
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
    paddingVertical: 9,
    paddingHorizontal: 9,
    width: "100%",
    shadowColor: "#0B1A37",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
    elevation: 16,
  },
  barDesktop: {
    maxWidth: 520,
    alignSelf: "center",
  },
  item: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    minHeight: 48,
    borderRadius: 18,
    gap: 6,
  },
  barCompact: {
    paddingVertical: 4,
    borderRadius: 20,
  },
  itemCompact: {
    minHeight: 38,
    paddingVertical: 6,
    borderRadius: 14,
  },
  itemActive: {
    backgroundColor: colors.primary,
  },
  label: {
    fontWeight: "700",
    marginTop: 1,
  },
});
