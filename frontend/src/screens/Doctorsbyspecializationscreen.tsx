import React, { useEffect, useState } from "react";
import { View, FlatList, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRoute, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp, NativeStackScreenProps } from "@react-navigation/native-stack";
import { ActivityIndicator, IconButton, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { HomeStackParamList } from "../navigation/HomeStackNavigator";
import { doctorApi, type Doctor } from "../services/api";
import { colors, radii } from "../styles/colors";
import DoctorCard from "../components/DoctorCard";
import DoctorDetails from "../components/DoctorDetails";

type RouteProp = NativeStackScreenProps<HomeStackParamList, "DoctorsBySpecialization">["route"];
type NavProp = NativeStackNavigationProp<HomeStackParamList>;

export default function DoctorsBySpecializationScreen() {
  const route = useRoute<RouteProp>();
  const navigation = useNavigation<NavProp>();
  const { specialization } = route.params;

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);

  const fetchDoctors = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await doctorApi.getBySpecialization(specialization);
      setDoctors(data);
    } catch (err: any) {
      setError(err.message ?? "Failed to fetch doctors");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDoctors();
  }, [specialization]);

  const goAvailability = (doctor: Doctor) => {
    const parent = navigation.getParent() as { navigate: (name: string, params?: object) => void } | undefined;
    parent?.navigate("Doctor", {
      screen: "AvailabilityDetails",
      params: { doctorId: doctor.id },
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <IconButton
          icon="arrow-left"
          size={22}
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          iconColor={colors.text}
        />
        <View style={styles.headerText}>
          <Text variant="titleLarge" style={styles.headerTitle}>
            {specialization}
          </Text>
          {!loading && !error && (
            <Text variant="bodySmall" style={styles.headerSub}>
              {doctors.length} doctor{doctors.length !== 1 ? "s" : ""} available
            </Text>
          )}
        </View>
      </View>

      <View style={styles.hero}>
        <View style={styles.heroGlow} />
        <MaterialCommunityIcons name="medical-bag" size={22} color={colors.primary} />
        <Text variant="bodyMedium" style={styles.heroCopy}>
          Specialists in {specialization.toLowerCase()} care
        </Text>
      </View>

      {loading && (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text variant="bodyMedium" style={styles.hint}>
            Finding doctors…
          </Text>
        </View>
      )}

      {!loading && error && (
        <View style={styles.centered}>
          <Text variant="bodyMedium" style={styles.errorText}>
            {error}
          </Text>
          <IconButton icon="refresh" onPress={fetchDoctors} iconColor={colors.primary} />
        </View>
      )}

      {!loading && !error && doctors.length === 0 && (
        <View style={styles.centered}>
          <MaterialCommunityIcons name="account-off-outline" size={44} color={colors.gray} />
          <Text variant="bodyMedium" style={styles.hint}>
            No doctors found for {specialization}
          </Text>
        </View>
      )}

      {!loading && !error && doctors.length > 0 && (
        <FlatList
          data={doctors}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <DoctorCard
              doctor={item}
              onPress={(doc) => setSelectedDoctor(doc)}
              onPressAvailability={goAvailability}
            />
          )}
        />
      )}

      <DoctorDetails
        doctor={selectedDoctor}
        visible={!!selectedDoctor}
        onClose={() => setSelectedDoctor(null)}
        onPressAvailability={goAvailability}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingBottom: 4,
    gap: 4,
  },
  backBtn: {
    margin: 0,
    backgroundColor: colors.card,
    borderRadius: 12,
  },
  headerText: { flex: 1, paddingRight: 12 },
  headerTitle: { fontWeight: "700", letterSpacing: -0.3, color: colors.text },
  headerSub: { color: colors.textMuted, marginTop: 2 },
  hero: {
    marginHorizontal: 20,
    marginTop: 8,
    marginBottom: 12,
    backgroundColor: colors.secondary,
    borderRadius: radii.lg,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    overflow: "hidden",
  },
  heroGlow: {
    position: "absolute",
    right: -20,
    top: -20,
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.glow,
  },
  heroCopy: {
    color: colors.onDarkMuted,
    flex: 1,
  },
  list: { paddingHorizontal: 20, paddingBottom: 28 },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 10,
  },
  hint: { color: colors.textMuted, textAlign: "center" },
  errorText: { color: colors.danger, textAlign: "center" },
});
