import React, { useEffect, useState } from "react";
import { View, StyleSheet, ScrollView } from "react-native";
import { ActivityIndicator, Chip, Text, useTheme } from "react-native-paper";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import { doctorApi } from "../../services/api";

const SPEC_ICON: Record<string, string> = {
  Cardiologist: "heart-pulse",
  Dermatologist: "lotion-outline",
  Pediatrician: "baby-face-outline",
  "ENT Specialist": "ear-hearing",
  Orthopedic: "bone",
  Neurologist: "brain",
  Gynecologist: "gender-female",
  Diabetologist: "water",
  Psychiatrist: "head-heart-outline",
  Ophthalmologist: "eye-outline",
  Dentist: "tooth-outline",
  Urologist: "medication-outline",
};

type NavProp = NativeStackNavigationProp<HomeStackParamList>;

const ConsultForGrid = () => {
  const theme = useTheme();
  const navigation = useNavigation<NavProp>();
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    doctorApi
      .getAll()
      .then((data) => {
        const unique = [...new Set(data.map((d) => d.specialization))].sort();
        setSpecializations(unique);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text variant="titleLarge" style={styles.heading}>
          Specialties
        </Text>
        <Text variant="labelLarge" style={{ color: theme.colors.onSurfaceVariant }}>
          {loading ? "…" : String(specializations.length)}
        </Text>
      </View>

      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={theme.colors.primary} />
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            Loading…
          </Text>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {specializations.map((spec) => (
            <Chip
              key={spec}
              mode="flat"
              elevated
              icon={SPEC_ICON[spec] ?? "stethoscope"}
              onPress={() =>
                navigation.navigate("DoctorsBySpecialization", {
                  specialization: spec,
                })
              }
              style={[
                styles.chip,
                { backgroundColor: theme.colors.surface },
              ]}
              textStyle={{ fontWeight: "600" }}
            >
              {spec}
            </Chip>
          ))}
        </ScrollView>
      )}
    </View>
  );
};

export default ConsultForGrid;

const styles = StyleSheet.create({
  container: { marginTop: 28 },
  headerRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  heading: {
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 16,
  },
  chips: {
    gap: 10,
    paddingRight: 8,
    paddingVertical: 4,
  },
  chip: {
    borderRadius: 999,
  },
});
