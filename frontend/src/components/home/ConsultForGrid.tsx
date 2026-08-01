import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import { doctorApi } from "../../services/api";
import { colors } from "../../styles/colors";

const SPEC_ICON: Record<string, React.ComponentProps<typeof Ionicons>["name"]> = {
  Cardiologist: "heart-outline",
  Dermatologist: "body-outline",
  Pediatrician: "happy-outline",
  "ENT Specialist": "headset-outline",
  Orthopedic: "walk-outline",
  Neurologist: "pulse-outline",
  Gynecologist: "female-outline",
  Diabetologist: "water-outline",
  Psychiatrist: "leaf-outline",
  Ophthalmologist: "eye-outline",
  Dentist: "medical-outline",
  Urologist: "fitness-outline",
};

const getIcon = (spec: string) => SPEC_ICON[spec] ?? "medkit-outline";

type NavProp = NativeStackNavigationProp<HomeStackParamList>;

const VISIBLE_COUNT = 7;

const ConsultForGrid = () => {
  const navigation = useNavigation<NavProp>();
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);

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

  const displayed = showAll
    ? specializations
    : specializations.slice(0, VISIBLE_COUNT);

  const remaining = specializations.length - VISIBLE_COUNT;

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Specialties</Text>

      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={colors.primary} size="small" />
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      ) : (
        <View style={styles.grid}>
          {displayed.map((spec) => (
            <TouchableOpacity
              key={spec}
              style={styles.item}
              onPress={() =>
                navigation.navigate("DoctorsBySpecialization", {
                  specialization: spec,
                })
              }
              activeOpacity={0.7}
            >
              <View style={styles.iconCircle}>
                <Ionicons name={getIcon(spec)} size={22} color={colors.primary} />
              </View>
              <Text style={styles.text} numberOfLines={2}>
                {spec}
              </Text>
            </TouchableOpacity>
          ))}

          {specializations.length > VISIBLE_COUNT && (
            <TouchableOpacity
              style={styles.item}
              onPress={() => setShowAll((v) => !v)}
              activeOpacity={0.7}
            >
              <View style={[styles.iconCircle, styles.viewAllCircle]}>
                <Text style={styles.viewAllIcon}>
                  {showAll ? "−" : `+${remaining}`}
                </Text>
              </View>
              <Text style={[styles.text, styles.viewAllText]}>
                {showAll ? "Less" : "More"}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
};

export default ConsultForGrid;

const styles = StyleSheet.create({
  container: { marginTop: 16 },
  heading: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 14,
    letterSpacing: -0.2,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 16,
  },
  loadingText: { fontSize: 13, color: colors.textMuted },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  item: { width: "23%", alignItems: "center", marginBottom: 16 },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  text: {
    fontSize: 11,
    lineHeight: 15,
    textAlign: "center",
    color: colors.text,
    fontWeight: "500",
  },
  viewAllCircle: { backgroundColor: colors.primary },
  viewAllIcon: { fontSize: 15, fontWeight: "700", color: colors.white },
  viewAllText: { color: colors.primary, fontWeight: "600" },
});
