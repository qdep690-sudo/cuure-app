import React, { useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Searchbar } from "react-native-paper";
import DoctorCard from "../components/DoctorCard";
import DoctorDetails from "../components/DoctorDetails";
import FilterChips from "../components/common/FilterChips";
import PageHero from "../components/common/PageHero";
import StateMessage from "../components/common/StateMessage";
import { Text } from "react-native-paper";
import { doctorApi, type Doctor } from "../services/api";
import { logger } from "../utils/logger";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";

const ALL = "__all";

const DoctorScreen = () => {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [query, setQuery] = useState("");
  const [activeSpec, setActiveSpec] = useState<string>(ALL);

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
      const matchesSpec = activeSpec === ALL || d.specialization === activeSpec;
      if (!matchesSpec) return false;
      if (!q) return true;
      return (
        d.name?.toLowerCase().includes(q) ||
        d.specialization?.toLowerCase().includes(q)
      );
    });
  }, [doctors, query, activeSpec]);

  const openAvailability = (doc: Doctor) => {
    logger.info("DoctorScreen", `Check availability → ${doc.id}`);
    navigation.navigate("AvailabilityDetails", { doctorId: doc.id });
  };

  const resetFilters = () => {
    setQuery("");
    setActiveSpec(ALL);
  };

  const subtitle = loading
    ? "Finding specialists for you…"
    : error
      ? "Browse and book trusted specialists"
      : `${doctors.length} trusted specialist${doctors.length === 1 ? "" : "s"} ready to book`;

  return (
    <SafeAreaView style={[styles.container, { paddingBottom: layout.tabBarSpace }]} edges={["top"]}>
      <View style={[styles.pageInner, { maxWidth: layout.maxWidth, paddingHorizontal: pad }]}>
        <PageHero icon="stethoscope" title="Doctors" subtitle={subtitle} titleSize={layout.titleSize} />

        <Searchbar
          placeholder="Search name or specialty"
          value={query}
          onChangeText={setQuery}
          style={styles.search}
          inputStyle={styles.searchInput}
          iconColor={colors.primary}
          placeholderTextColor={colors.gray}
          editable={!loading && !error}
        />

        {specializations.length > 0 && (
          <FilterChips
            bleed={pad}
            maxChipWidth={Math.max(120, width - pad * 2 - 48)}
            selectedId={activeSpec}
            onSelect={setActiveSpec}
            options={[{ id: ALL, label: "All" }, ...specializations.map((s) => ({ id: s, label: s }))]}
          />
        )}

        {loading ? (
          <StateMessage kind="loading" message="Loading doctors…" />
        ) : error ? (
          <StateMessage kind="error" message={error} onRetry={fetchDoctors} retryLabel="Retry" />
        ) : filtered.length > 0 ? (
          <>
            <Text variant="labelLarge" style={styles.countLabel}>
              {filtered.length} result{filtered.length === 1 ? "" : "s"}
            </Text>
            <FlatList
              data={filtered}
              key={`docs-${cols}`}
              keyExtractor={(item) => item.id}
              numColumns={cols}
              columnWrapperStyle={cols > 1 ? styles.columnWrap : undefined}
              renderItem={({ item }) => (
                <View style={[styles.gridCell, cols > 1 && styles.gridCellMulti, cols > 1 && { maxWidth: `${100 / cols}%` }]}>
                  <DoctorCard
                    doctor={item}
                    isDesktopLike={isDesktopLike}
                    onPress={(doc) => {
                      logger.info("DoctorScreen", `Opened details for ${doc.name}`);
                      setSelectedDoctor(doc);
                    }}
                    onPressAvailability={openAvailability}
                  />
                </View>
              )}
              contentContainerStyle={[styles.listContent, cols > 1 && styles.listBleed]}
              showsVerticalScrollIndicator={false}
            />
          </>
        ) : (
          <StateMessage
            kind="empty"
            icon="account-search-outline"
            message={doctors.length === 0 ? "No doctors are available right now" : "No doctors match your filters"}
            onRetry={doctors.length === 0 ? fetchDoctors : resetFilters}
            retryLabel={doctors.length === 0 ? "Refresh" : "Clear filters"}
          />
        )}

        <DoctorDetails
          doctor={selectedDoctor}
          visible={!!selectedDoctor}
          onClose={() => setSelectedDoctor(null)}
          onPressAvailability={openAvailability}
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
  gridCell: { flex: 1 },
  gridCellMulti: { paddingHorizontal: 6 },
  search: {
    borderRadius: radii.md,
    backgroundColor: colors.card,
    marginBottom: 12,
    elevation: 0,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: { minHeight: 0 },
  countLabel: {
    color: colors.textMuted,
    fontWeight: "700",
    marginBottom: 10,
    letterSpacing: 0.2,
  },
  listBleed: { marginHorizontal: -6 },
  listContent: {
    paddingBottom: 28,
  },
});
