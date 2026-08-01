import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import Card from "../common/Card";
import { colors } from "../../styles/colors";
import { radii } from "../../styles/spacing";

type TabParamList = {
  Home: undefined;
  Doctor: undefined;
  Profile: undefined;
};

const actions: {
  id: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
}[] = [
  { id: "prescriptions", icon: "document-text-outline", label: "Reports" },
  { id: "appointments", icon: "calendar-outline", label: "Book" },
  { id: "health", icon: "heart-outline", label: "Health" },
];

const QuickActions = () => {
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList, "HomeMain">>();
  const tabNavigation =
    navigation.getParent<BottomTabNavigationProp<TabParamList>>();

  return (
    <View style={styles.row}>
      {actions.map((action) => (
        <Card
          key={action.id}
          style={styles.card}
          onPress={() => {
            if (action.id === "prescriptions") {
              navigation.navigate("PrescriptionsReports");
            } else if (action.id === "appointments") {
              tabNavigation?.navigate("Doctor");
            } else if (action.id === "health") {
              tabNavigation?.navigate("Profile");
            }
          }}
        >
          <View style={styles.iconCircle}>
            <Ionicons name={action.icon} size={20} color={colors.primary} />
          </View>
          <Text style={styles.label}>{action.label}</Text>
        </Card>
      ))}
    </View>
  );
};

export default QuickActions;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: -20,
    marginBottom: 8,
    gap: 10,
  },
  card: {
    flex: 1,
    alignItems: "center",
    borderRadius: radii.md,
    paddingVertical: 16,
    paddingHorizontal: 8,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  label: {
    textAlign: "center",
    fontSize: 13,
    color: colors.text,
    fontWeight: "600",
  },
});
