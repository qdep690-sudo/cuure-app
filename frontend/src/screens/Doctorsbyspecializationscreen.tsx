import React, { useEffect, useState } from "react";
import { View, FlatList, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRoute, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp, NativeStackScreenProps } from "@react-navigation/native-stack";
import { IconButton, Text } from "react-native-paper";
import type { HomeStackParamList } from "../navigation/HomeStackNavigator";
import { doctorApi, type Doctor } from "../services/api";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";
import DoctorCard from "../components/DoctorCard";
import DoctorDetails from "../components/DoctorDetails";
import PageHero from "../components/common/PageHero";
import StateMessage from "../components/common/StateMessage";

type RouteProp = NativeStackScreenProps<HomeStackParamList, "DoctorsBySpecialization">["route"];
type NavProp = NativeStackNavigationProp<HomeStackParamList>;

export default function DoctorsBySpecializationScreen() {
  const route = useRoute<RouteProp>();
  const navigation = useNavigation<NavProp>();
  const layout = useResponsive();
  const { specialization } = route.params;
  const cols = layout.cardColumns;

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

  const goBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate("HomeMain");
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={[styles.pageInner, { maxWidth: layout.maxWidth, paddingHorizontal: layout.pad }]}>
        <View style={styles.header}>
          <IconButton
            icon="arrow-left"
            size={22}
            onPress={goBack}
            style={styles.backBtn}
            iconColor={colors.text}
            accessibilityLabel="Go back"
          />
          <View style={styles.headerText}>
            <Text variant="titleLarge" style={styles.headerTitle} numberOfLines={1}>
              {specialization}
            </Text>
            {!loading && !error && (
              <Text variant="bodySmall" style={styles.headerSub}>
                {doctors.length} doctor{doctors.length !== 1 ? "s" : ""} available
              </Text>
            )}
          </View>
        </View>

        <PageHero
          compact
          icon="medical-bag"
          title={`${specialization} care`}
          subtitle={`Specialists in ${specialization.toLowerCase()} care`}
          style={styles.hero}
        />

        {loading ? (
          <StateMessage kind="loading" message="Finding doctors…" />
        ) : error ? (
          <StateMessage kind="error" message={error} onRetry={fetchDoctors} retryLabel="Retry" />
        ) : doctors.length === 0 ? (
          <StateMessage
            kind="empty"
            icon="account-off-outline"
            message={`No doctors found for ${specialization}`}
          />
        ) : (
          <FlatList
            data={doctors}
            key={`spec-${cols}`}
            numColumns={cols}
            columnWrapperStyle={cols > 1 ? styles.columnWrap : undefined}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[styles.list, cols > 1 && styles.listBleed]}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <View style={[styles.gridCell, cols > 1 && styles.gridCellMulti, cols > 1 && { maxWidth: `${100 / cols}%` }]}>
                <DoctorCard
                  doctor={item}
                  isDesktopLike={layout.isMdUp}
                  onPress={(doc) => setSelectedDoctor(doc)}
                  onPressAvailability={goAvailability}
                />
              </View>
            )}
          />
        )}
      </View>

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
  pageInner: { flex: 1, width: "100%", alignSelf: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 6,
    gap: 10,
  },
  backBtn: {
    margin: 0,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerText: { flex: 1 },
  headerTitle: { fontWeight: "700", letterSpacing: -0.3, color: colors.text },
  headerSub: { color: colors.textMuted, marginTop: 2 },
  hero: { marginTop: 12 },
  columnWrap: { gap: 0 },
  gridCell: { flex: 1 },
  gridCellMulti: { paddingHorizontal: 6 },
  listBleed: { marginHorizontal: -6 },
  list: { paddingBottom: 130 },
});
