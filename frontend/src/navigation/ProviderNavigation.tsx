import React from "react";
import { View, StyleSheet, TouchableOpacity } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Text, Surface, useTheme } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ProviderBookingsScreen from "../screens/ProviderBookingsScreen";
import ProviderProfileScreen from "../screens/ProviderProfileScreen";
import { useSession } from "../context/SessionContext";

const Tab = createBottomTabNavigator();

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

function ProviderTabBar({ state, navigation }: BottomTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const isDoctor = session?.role === "doctor";

  const labels: Record<string, { active: IconName; inactive: IconName; label: string }> = {
    Bookings: {
      active: "calendar-check",
      inactive: "calendar-check-outline",
      label: isDoctor ? "Appointments" : "Care jobs",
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
          const config = labels[route.name];
          const color = focused ? theme.colors.primary : theme.colors.onSurfaceVariant;
          return (
            <TouchableOpacity
              key={route.key}
              onPress={() => {
                if (!focused) navigation.navigate(route.name);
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
              <Text variant="labelSmall" style={{ color, fontWeight: "700", marginTop: 2 }}>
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
  return (
    <Tab.Navigator
      tabBar={(props) => <ProviderTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Bookings" component={ProviderBookingsScreen} />
      <Tab.Screen name="Account" component={ProviderProfileScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 0,
  },
  bar: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    borderRadius: 18,
  },
});
