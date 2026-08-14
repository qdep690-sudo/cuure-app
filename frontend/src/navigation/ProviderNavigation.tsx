import React from "react";
import { View, StyleSheet, TouchableOpacity } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Text, Surface } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ProviderBookingsScreen from "../screens/ProviderBookingsScreen";
import ProviderProfileScreen from "../screens/ProviderProfileScreen";
import DoctorHomeScreen from "../screens/DoctorHomeScreen";
import CareHomeScreen from "../screens/CareHomeScreen";
import { useSession } from "../context/SessionContext";
import { colors } from "../styles/colors";

const Tab = createBottomTabNavigator();

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

function ProviderTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const isDoctor = session?.role === "doctor";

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
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <Surface style={styles.bar} elevation={4}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const config = labels[route.name] ?? {
            active: "circle",
            inactive: "circle-outline",
            label: route.name,
          };
          const color = focused ? colors.onDark : colors.textMuted;
          return (
            <TouchableOpacity
              key={route.key}
              onPress={() => {
                if (!focused) navigation.navigate(route.name);
              }}
              style={[
                styles.item,
                focused && styles.itemActive,
              ]}
              activeOpacity={0.85}
            >
              <MaterialCommunityIcons
                name={focused ? config.active : config.inactive}
                size={22}
                color={color}
              />
              <Text variant="labelSmall" style={[styles.label, { color }]}> 
                {config.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </Surface>
    </View>
  );
}

export default function ProviderNavigation() {
  const { session } = useSession();
  const isDoctor = session?.role === "doctor";

  return (
    <Tab.Navigator
      initialRouteName="Home"
      tabBar={(props) => <ProviderTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={isDoctor ? DoctorHomeScreen : CareHomeScreen} />
      <Tab.Screen name="Bookings" component={ProviderBookingsScreen} />
      <Tab.Screen name="Account" component={ProviderProfileScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 0,
  },
  bar: {
    flexDirection: "row",
    backgroundColor: colors.white,
    borderRadius: 24,
    paddingVertical: 9,
    paddingHorizontal: 9,
    shadowColor: "#0B1A37",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
    elevation: 16,
  },
  item: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 18,
    gap: 6,
  },
  itemActive: {
    backgroundColor: colors.primary,
  },
  label: {
    fontWeight: "700",
    marginTop: 1,
  },
});
