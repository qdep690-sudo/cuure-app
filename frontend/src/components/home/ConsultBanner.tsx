import React from "react";
import { View, StyleSheet } from "react-native";
import { Button, Surface, Text, useTheme } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import { colors } from "../../styles/colors";

const ConsultBanner = () => {
  const theme = useTheme();
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList, "HomeMain">>();

  return (
    <Surface style={styles.container} elevation={2}>
      <View style={[styles.blob, { backgroundColor: theme.colors.primary }]} />
      <View style={styles.vectorRing} />
      <View style={styles.textWrap}>
        <View style={styles.iconBadge}>
          <MaterialCommunityIcons name="map-marker-radius" size={22} color={colors.primary} />
        </View>
        <Text variant="labelMedium" style={styles.kicker}>
          Near you
        </Text>
        <Text variant="headlineSmall" style={styles.title}>
          Book appointment
        </Text>
        <Text variant="bodyMedium" style={styles.subtitle}>
          Find doctors and nurses within 30 km of your location
        </Text>
        <Button
          mode="contained"
          onPress={() => navigation.navigate("NearbyProviders")}
          style={styles.cta}
          contentStyle={styles.ctaContent}
          icon="arrow-right"
        >
          Book appointment
        </Button>
      </View>
    </Surface>
  );
};

export default ConsultBanner;

const styles = StyleSheet.create({
  container: {
    marginTop: 28,
    borderRadius: 20,
    backgroundColor: "#0B1220",
    padding: 22,
    overflow: "hidden",
  },
  blob: {
    position: "absolute",
    right: -28,
    top: -28,
    width: 140,
    height: 140,
    borderRadius: 70,
    opacity: 0.35,
  },
  vectorRing: {
    position: "absolute",
    right: 24,
    bottom: 24,
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: "rgba(47, 107, 255, 0.4)",
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  textWrap: {
    gap: 6,
  },
  kicker: {
    color: colors.onDarkFaint,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  title: {
    color: colors.onDark,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  subtitle: {
    color: colors.onDarkMuted,
    marginBottom: 8,
  },
  cta: {
    alignSelf: "flex-start",
    borderRadius: 12,
    marginTop: 8,
  },
  ctaContent: {
    paddingHorizontal: 4,
  },
});
