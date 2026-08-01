import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { colors } from "../../styles/colors";
import { radii, spacing } from "../../styles/spacing";

type TabParamList = {
  Home: undefined;
  Doctor: undefined;
  Profile: undefined;
};

const ConsultBanner = () => {
  const navigation = useNavigation();
  const tabNavigation =
    navigation.getParent<BottomTabNavigationProp<TabParamList>>();

  return (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={0.85}
      onPress={() => tabNavigation?.navigate("Doctor")}
    >
      <View style={styles.textWrap}>
        <Text style={styles.title}>Need a doctor?</Text>
        <Text style={styles.subtitle}>Book a visit in minutes</Text>
      </View>
      <View style={styles.cta}>
        <Ionicons name="arrow-forward" size={18} color={colors.white} />
      </View>
    </TouchableOpacity>
  );
};

export default ConsultBanner;

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    marginTop: spacing.md,
    paddingVertical: 18,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  textWrap: { flex: 1 },
  title: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  subtitle: {
    marginTop: 3,
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  cta: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});
