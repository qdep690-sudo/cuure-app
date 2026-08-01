import React, { useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import DoctorCard from "../components/DoctorCard";
import DoctorDetails from "../components/DoctorDetails";
import { doctorApi, type Doctor } from "../services/api";
import { colors } from "../styles/colors";
import { logger } from "../utils/logger";

const DoctorScreen = () => {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);

  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const isDesktopLike = useMemo(() => width >= 920, [width]);

  const fetchDoctors = async () => {
    logger.info("DoctorScreen", "Fetching doctors…");
    setLoading(true);
    setError(null);
    try {
      const data = await doctorApi.getAll();
      const doctorsArray = Array.isArray(data) ? data : (data as any)?.doctors ?? (data as any)?.results ?? [];
      logger.info("DoctorScreen", `Loaded ${doctorsArray.length} doctors`);
      setDoctors(doctorsArray);
    } catch (err: any) {
      logger.error("DoctorScreen", err.message ?? "Failed to fetch doctors");
      setError(err.message ?? "Failed to fetch doctors");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDoctors();
  }, []);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.loadingText}>Loading doctors...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchDoctors}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (doctors.length === 0 && !loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.emptyText}>No doctors found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={[styles.pageInner, isDesktopLike && styles.pageInnerDesktop]}>
        <Text style={[styles.screenTitle, isDesktopLike && styles.screenTitleDesktop]}>
          {doctors.length} doctors available
        </Text>

        <Text style={styles.screenSubtitle}>Book appointments with experienced doctors</Text>

        {doctors.length > 0 ? (
          <FlatList
            data={doctors}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <DoctorCard
                doctor={item}
                isDesktopLike={isDesktopLike}
                onPress={(doc) => {
                  logger.info("DoctorScreen", `Opened details for ${doc.name}`);
                  setSelectedDoctor(doc);
                }}
                onPressAvailability={(doc) => {
                  logger.info("DoctorScreen", `Check availability → ${doc.id}`);
                  navigation.navigate("AvailabilityDetails", { doctorId: doc.id });
                }}
              />
            )}
            contentContainerStyle={[
              styles.listContent,
              isDesktopLike && styles.listContentDesktop,
            ]}
            showsVerticalScrollIndicator={false}
          />
        ) : (
          <View style={styles.centered}>
            <Text style={styles.emptyText}>No doctors found</Text>
          </View>
        )}

        <DoctorDetails
          doctor={selectedDoctor}
          visible={!!selectedDoctor}
          onClose={() => setSelectedDoctor(null)}
          onPressAvailability={(doc) =>
            navigation.navigate("AvailabilityDetails", { doctorId: doc.id })
          }
        />
      </View>
    </SafeAreaView>
  );
};

export default DoctorScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  pageInner: {
    flex: 1,
  },
  pageInnerDesktop: {
    maxWidth: 860,
    width: "100%",
    alignSelf: "center",
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.3,
  },
  screenTitleDesktop: {
    fontSize: 28,
  },
  screenSubtitle: {
    marginTop: 4,
    color: colors.textMuted,
    fontSize: 14,
    marginBottom: 18,
  },
  listContent: {
    paddingBottom: 28,
  },
  listContentDesktop: {
    paddingBottom: 26,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  loadingText: { marginTop: 12, fontSize: 14, color: colors.textMuted },
  errorText: {
    fontSize: 14,
    color: colors.danger,
    textAlign: "center",
    marginBottom: 16,
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  retryText: { color: colors.white, fontWeight: "600", fontSize: 14 },
  emptyText: { fontSize: 14, color: colors.textMuted },
});