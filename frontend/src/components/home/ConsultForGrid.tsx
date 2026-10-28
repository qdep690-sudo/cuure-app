import React, { useCallback, useEffect, useState } from "react";
import { View, StyleSheet, ScrollView, Pressable } from "react-native";
import { ActivityIndicator, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import { doctorApi } from "../../services/api";
import { colors, radii } from "../../styles/colors";

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

const SPEC_ICON: Record<string, IconName> = {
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
  const navigation = useNavigation<NavProp>();
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    doctorApi
      .getAll()
      .then((data) => {
        const unique = [...new Set(data.map((d) => d.specialization).filter(Boolean))].sort();
        setSpecializations(unique);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text variant="titleLarge" style={styles.heading}>
          Specialties
        </Text>
        {!loading && !failed && specializations.length > 0 && (
          <Text variant="labelLarge" style={styles.count}>
            {specializations.length}
          </Text>
        )}
      </View>

      {loading ? (
        <View style={styles.statusRow}>
          <ActivityIndicator color={colors.primary} />
          <Text variant="bodySmall" style={styles.muted}>
            Loading…
          </Text>
        </View>
      ) : failed ? (
        <View style={styles.statusRow}>
          <MaterialCommunityIcons name="wifi-off" size={18} color={colors.textMuted} />
          <Text variant="bodySmall" style={[styles.muted, { flex: 1 }]}>
            Couldn't load specialties
          </Text>
          <Pressable onPress={load} accessibilityRole="button" style={styles.retry}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : specializations.length === 0 ? (
        <View style={styles.statusRow}>
          <Text variant="bodySmall" style={styles.muted}>
            No specialties available yet
          </Text>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {specializations.map((spec) => (
            <Pressable
              key={spec}
              accessibilityRole="button"
              accessibilityLabel={`Doctors for ${spec}`}
              onPress={() =>
                navigation.navigate("DoctorsBySpecialization", {
                  specialization: spec,
                })
              }
              style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
            >
              <View style={styles.chipIcon}>
                <MaterialCommunityIcons
                  name={SPEC_ICON[spec] ?? "stethoscope"}
                  size={16}
                  color={colors.primary}
                />
              </View>
              <Text style={styles.chipText} numberOfLines={1}>
                {spec}
              </Text>
            </Pressable>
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
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  heading: {
    fontWeight: "700",
    letterSpacing: -0.4,
    color: colors.text,
  },
  count: {
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 2,
    overflow: "hidden",
    fontWeight: "700",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 16,
  },
  muted: { color: colors.textMuted },
  retry: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.md,
  },
  retryText: { color: colors.primary, fontWeight: "700" },
  chips: {
    gap: 10,
    paddingRight: 8,
    paddingVertical: 4,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingLeft: 8,
    paddingRight: 16,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipPressed: { backgroundColor: colors.primarySoft },
  chipIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    color: colors.text,
    fontWeight: "600",
    fontSize: 14,
  },
});
