import React, { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import {
  ActivityIndicator,
  Button,
  Searchbar,
  Surface,
  Text,
} from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import DoctorCard from "../components/DoctorCard";
import DoctorDetails from "../components/DoctorDetails";
import { doctorApi, type Doctor } from "../services/api";
import { logger } from "../utils/logger";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";

const DoctorScreen = () => {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [query, setQuery] = useState("");
  const [activeSpec, setActiveSpec] = useState<string | null>(null);

  const navigation = useNavigation<any>();
  const layout = useResponsive();
  const { isDesktopLike, cardColumns: cols, width, pad } = layout;

  const fetchDoctors = async () => {
    logger.info("DoctorScreen", "Fetching doctors…");
    setLoading(true);
    setError(null);
    try {
      const data = await doctorApi.getAll();
      const doctorsArray = Array.isArray(data)
        ? data
        : (data as any)?.doctors ?? (data as any)?.results ?? [];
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

  const specializations = useMemo(() => {
    const unique = [...new Set(doctors.map((d) => d.specialization).filter(Boolean))];
    return unique.sort();
  }, [doctors]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return doctors.filter((d) => {
      const matchesSpec = !activeSpec || d.specialization === activeSpec;
      if (!matchesSpec) return false;
      if (!q) return true;
      return (
        d.name?.toLowerCase().includes(q) ||
        d.specialization?.toLowerCase().includes(q)
      );
    });
  }, [doctors, query, activeSpec]);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} />
          <Text variant="bodyMedium" style={styles.muted}>
            Loading doctors…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <MaterialCommunityIcons name="wifi-off" size={36} color={colors.danger} />
          <Text variant="bodyMedium" style={[styles.muted, { color: colors.danger, textAlign: "center" }]}>
            {error}
          </Text>
          <Button mode="contained" onPress={fetchDoctors} style={{ marginTop: 16, borderRadius: 12 }}>
            Retry
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={[styles.pageInner, { maxWidth: layout.maxWidth, paddingHorizontal: pad }]}>
        <Surface style={styles.hero} elevation={0}>
          <View style={styles.heroGlow} />
          <View style={styles.heroRing} />
          <View style={styles.heroIcon}>
            <MaterialCommunityIcons name="stethoscope" size={24} color={colors.primary} />
          </View>
          <Text variant="headlineSmall" style={[styles.heroTitle, { fontSize: layout.titleSize }]}>
            Doctors
          </Text>
          <Text variant="bodyMedium" style={styles.heroSubtitle}>
            {doctors.length} trusted specialists ready to book
          </Text>
        </Surface>

        <Searchbar
          placeholder="Search name or specialty"
          value={query}
          onChangeText={setQuery}
          style={styles.search}
          inputStyle={{ minHeight: 0 }}
          iconColor={colors.primary}
          placeholderTextColor={colors.gray}
        />

        {specializations.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipScroll}
            contentContainerStyle={styles.chipRow}
          >
            {[{ id: "__all", label: "All" }, ...specializations.map((s) => ({ id: s, label: s }))].map((item) => {
              const selected = item.id === "__all" ? !activeSpec : activeSpec === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setActiveSpec(item.id === "__all" ? null : item.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[
                    styles.chip,
                    { maxWidth: Math.max(120, width - pad * 2 - 48) },
                    selected ? styles.chipSelected : styles.chipIdle,
                  ]}
                >
                  <Text
                    variant="labelLarge"
                    style={[styles.chipText, selected && styles.chipTextSelected]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <Text variant="labelLarge" style={styles.countLabel}>
          {filtered.length} result{filtered.length === 1 ? "" : "s"}
        </Text>

        {filtered.length > 0 ? (
          <FlatList
            data={filtered}
            key={`docs-${cols}`}
            keyExtractor={(item) => item.id}
            numColumns={cols}
            columnWrapperStyle={cols > 1 ? styles.columnWrap : undefined}
            renderItem={({ item }) => (
              <View style={styles.gridCell}>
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
              </View>
            )}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        ) : (
          <View style={styles.centered}>
            <MaterialCommunityIcons name="account-search-outline" size={40} color={colors.gray} />
            <Text variant="bodyMedium" style={styles.muted}>
              No doctors match your filters
            </Text>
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
    paddingBottom: 100,
  },
  pageInner: {
    flex: 1,
    width: "100%",
    alignSelf: "center",
  },
  columnWrap: { gap: 0 },
  gridCell: { flex: 1, paddingHorizontal: 6, marginBottom: 4 },
  hero: {
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 18,
    marginTop: 8,
    marginBottom: 14,
    overflow: "hidden",
  },
  heroGlow: {
    position: "absolute",
    right: -36,
    top: -36,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.glow,
  },
  heroRing: {
    position: "absolute",
    right: 18,
    bottom: 14,
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: "rgba(47,107,255,0.4)",
  },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  heroTitle: {
    color: colors.onDark,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  heroSubtitle: {
    color: colors.onDarkMuted,
    marginTop: 4,
  },
  search: {
    borderRadius: radii.md,
    backgroundColor: colors.card,
    marginBottom: 12,
    elevation: 0,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipScroll: {
    flexGrow: 0,
    flexShrink: 0,
    marginHorizontal: -20,
    marginBottom: 4,
  },
  chip: {
    borderRadius: radii.pill,
    minHeight: 34,
    minWidth: 44,
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  chipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  chipSelected: {
    backgroundColor: colors.primary,
  },
  chipIdle: {
    backgroundColor: colors.primarySoft,
  },
  chipText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 13,
    lineHeight: 16,
  },
  chipTextSelected: {
    color: colors.onDark,
  },
  countLabel: {
    color: colors.textMuted,
    fontWeight: "700",
    marginBottom: 10,
    letterSpacing: 0.2,
  },
  listContent: {
    paddingBottom: 28,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 10,
  },
  muted: {
    color: colors.textMuted,
    marginTop: 4,
  },
});
