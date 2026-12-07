import React from "react";
import { View, StyleSheet } from "react-native";
import { Text, IconButton, useTheme } from "react-native-paper";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import Card from "../common/Card";

type TabParamList = {
  Home: undefined;
  Doctor: undefined;
  Care: undefined;
  Services: undefined;
  Profile: undefined;
};

const actions = [
  { id: "prescriptions", icon: "file-document-outline", label: "Reports", hint: "Rx & labs" },
  { id: "appointments", icon: "calendar-month-outline", label: "Book", hint: "Find a slot" },
  { id: "health", icon: "heart-outline", label: "Health", hint: "Your profile" },
] as const;

const QuickActions = () => {
  const theme = useTheme();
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
          contentStyle={styles.cardContent}
          onPress={() => {
            if (action.id === "prescriptions") {
              navigation.navigate("PrescriptionsReports");
            } else if (action.id === "appointments") {
              navigation.navigate("NearbyProviders");
            } else if (action.id === "health") {
              tabNavigation?.navigate("Profile");
            }
          }}
        >
          <View
            style={[
              styles.iconWrap,
              { backgroundColor: theme.colors.primaryContainer },
            ]}
          >
            <IconButton
              icon={action.icon}
              size={20}
              iconColor={theme.colors.primary}
              style={styles.iconBtn}
            />
          </View>
          <Text variant="titleSmall" style={styles.label}>
            {action.label}
          </Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {action.hint}
          </Text>
        </Card>
      ))}
    </View>
  );
};

export default QuickActions;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 12,
    marginTop: -28,
    marginBottom: 8,
  },
  card: {
    flex: 1,
  },
  cardContent: {
    alignItems: "flex-start",
    paddingVertical: 12,
  },
  iconWrap: {
    borderRadius: 14,
    marginBottom: 8,
    overflow: "hidden",
  },
  iconBtn: {
    margin: 0,
  },
  label: {
    fontWeight: "700",
    marginBottom: 2,
  },
});
