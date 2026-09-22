import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Chip, Searchbar, Surface, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";

import type { HomeStackParamList } from "../navigation/HomeStackNavigator";
import {
  checkServiceability,
  fetchNearbyProviders,
  type NearbyProvider,
  type NearbyProviderFilter,
} from "../services/nearbyProvidersApi";
import {
  filterLocationPresets,
  requestCurrentLocation,
  type GeoPoint,
} from "../utils/location";
import { colors, radii } from "../styles/colors";

type Nav = NativeStackNavigationProp<HomeStackParamList, "NearbyProviders">;
type TabNav = BottomTabNavigationProp<{
  Home: undefined;
  Doctor: { screen?: string; params?: object };
  Care: { screen?: string; params?: object };
  Profile: undefined;
}>;

/** MUI-aligned breakpoints: xs < 600, sm ≥ 600, md ≥ 900, lg ≥ 1200 */
const BP = { sm: 600, md: 900, lg: 1200 } as const;
const CONTAINER_MAX = 1120;

const RADIUS_OPTIONS = [30, 50, 100] as const;

const FILTERS: { key: NearbyProviderFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "doctor", label: "Doctors" },
  { key: "nurse", label: "Nurses" },
];

function useLayout() {
  const { width } = useWindowDimensions();
  const isSmUp = width >= BP.sm;
  const isMdUp = width >= BP.md;
  const isLgUp = width >= BP.lg;

  // Full-bleed grid (mobile/tablet): xs=1, sm=2, md+=3 when not split
  // Split desktop list pane: 2 columns inside left column
  const fullBleedCols = width >= BP.md ? 3 : width >= BP.sm ? 2 : 1;
  const splitListCols = isLgUp ? 2 : 2;

  return {
    width,
    isSmUp,
    isMdUp,
    isLgUp,
    cols: isMdUp ? splitListCols : fullBleedCols,
    pad: isMdUp ? 28 : isSmUp ? 20 : 16,
    titleSize: isMdUp ? 28 : 22,
  };
}

function StarRating({ value, count }: { value: number; count: number }) {
  const full = Math.min(5, Math.round(value));
  return (
    <View style={styles.ratingRow}>
      {Array.from({ length: 5 }).map((_, i) => (
        <MaterialCommunityIcons
          key={i}
          name={i < full ? "star" : "star-outline"}
          size={14}
          color="#F59E0B"
        />
      ))}
      <Text style={styles.ratingLabel}>
        {value.toFixed(1)}
        {count > 0 ? ` (${count})` : ""}
      </Text>
    </View>
  );
}

function ProviderCard({
  item,
  onBook,
}: {
  item: NearbyProvider;
  onBook: (p: NearbyProvider) => void;
}) {
  const isDoctor = item.provider_type === "doctor";
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={{ flex: 1 }}
    >
      <Surface
        style={[styles.card, hovered && Platform.OS === "web" && styles.cardHover]}
        elevation={hovered ? 4 : 1}
      >
        <View style={styles.cardTop}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(item.initials || item.name.slice(0, 2)).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.nameRow}>
              <Text variant="titleMedium" style={styles.name} numberOfLines={1}>
                {item.name}
              </Text>
              <Chip
                compact
                style={[styles.roleChip, isDoctor ? styles.badgeDoctor : styles.badgeNurse]}
                textStyle={styles.roleChipText}
              >
                {isDoctor ? "Doctor" : "Nurse"}
              </Chip>
            </View>
            <Text variant="bodySmall" style={styles.titleLine} numberOfLines={1}>
              {item.qualification || item.title}
            </Text>
            {!!item.clinic && (
              <Text variant="bodySmall" style={styles.muted} numberOfLines={1}>
                {item.clinic}
                {item.location_label ? ` · ${item.location_label}` : ""}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaPill}>
            <MaterialCommunityIcons name="map-marker-distance" size={14} color={colors.primary} />
            <Text style={styles.metaText}>{item.distance_km.toFixed(1)} km</Text>
          </View>
          <StarRating value={item.rating} count={item.review_count} />
          <View style={[styles.metaPill, styles.availPill]}>
            <Text style={styles.availText}>{item.availability}</Text>
          </View>
        </View>

        <Button
          mode="contained"
          onPress={() => onBook(item)}
          style={styles.bookBtn}
          contentStyle={styles.bookBtnContent}
          labelStyle={styles.bookBtnLabel}
        >
          {isDoctor ? "Book Appointment" : "Book Care"}
        </Button>
      </Surface>
    </Pressable>
  );
}

function MapSummaryPanel({
  providers,
  pointLabel,
  radiusKm,
  onSelect,
}: {
  providers: NearbyProvider[];
  pointLabel: string;
  radiusKm: number;
  onSelect: (p: NearbyProvider) => void;
}) {
  const doctors = providers.filter((p) => p.provider_type === "doctor").length;
  const nurses = providers.filter((p) => p.provider_type === "nurse").length;

  return (
    <Surface style={styles.sidePanel} elevation={1}>
      <View style={styles.sideHero}>
        <MaterialCommunityIcons name="map-marker-radius" size={28} color={colors.primary} />
        <Text variant="titleMedium" style={styles.sideTitle}>
          Near {pointLabel}
        </Text>
        <Text style={styles.muted}>
          {providers.length} providers within {radiusKm} km · {doctors} doctors · {nurses} nurses
        </Text>
      </View>

      <Text variant="labelLarge" style={styles.sideSectionLabel}>
        Closest first
      </Text>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        {providers.map((item) => (
          <Pressable
            key={`${item.provider_type}-${item.id}`}
            style={styles.mapPinRow}
            onPress={() => onSelect(item)}
          >
            <View
              style={[
                styles.mapDot,
                item.provider_type === "doctor" ? styles.badgeDoctor : styles.badgeNurse,
              ]}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.muted} numberOfLines={1}>
                {item.distance_km.toFixed(1)} km · {item.title}
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color={colors.gray} />
          </Pressable>
        ))}
      </ScrollView>
    </Surface>
  );
}

const NearbyProvidersScreen = () => {
  const navigation = useNavigation<Nav>();
  const tabNav = navigation.getParent<TabNav>();
  const layout = useLayout();

  const [phase, setPhase] = useState<"locating" | "manual" | "results" | "checking-service">("locating");
  const [point, setPoint] = useState<GeoPoint | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(30);
  const [filter, setFilter] = useState<NearbyProviderFilter>("all");
  const [providers, setProviders] = useState<NearbyProvider[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [placeQuery, setPlaceQuery] = useState("");
  const [showMapMobile, setShowMapMobile] = useState(false);
  const [serviceabilityError, setServiceabilityError] = useState("");

  const placeOptions = useMemo(() => filterLocationPresets(placeQuery), [placeQuery]);
  const cols = layout.cols;

  const verifyLocationAndLoadProviders = useCallback(
    async (origin: GeoPoint, radius: number, type: NearbyProviderFilter) => {
      setPhase("checking-service");
      setServiceabilityError("");
      try {
        const serviceCheck = await checkServiceability({
          lat: origin.lat,
          lng: origin.lng,
        });
        if (!serviceCheck.serviceable) {
          setServiceabilityError("We currently don't serve this location. We're expanding our services soon.");
          setPhase("manual");
          return;
        }
        setLoading(true);
        setError("");
        try {
          const res = await fetchNearbyProviders({
            lat: origin.lat,
            lng: origin.lng,
            radiusKm: radius,
            providerType: type,
          });
          setProviders(res.providers);
        } catch (e: any) {
          setError(e?.message ?? "Could not load nearby providers");
          setProviders([]);
        }
        setPhase("results");
      } catch (e: any) {
        setError(e?.message ?? "Could not verify location");
        setProviders([]);
        setPhase("results");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const loadProviders = useCallback(
    async (origin: GeoPoint, radius: number, type: NearbyProviderFilter) => {
      setLoading(true);
      setError("");
      try {
        const res = await fetchNearbyProviders({
          lat: origin.lat,
          lng: origin.lng,
          radiusKm: radius,
          providerType: type,
        });
        setProviders(res.providers);
        setPhase("results");
      } catch (e: any) {
        setError(e?.message ?? "Could not load nearby providers");
        setProviders([]);
        setPhase("results");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const startWithLocation = useCallback(async () => {
    setPhase("locating");
    setError("");
    setServiceabilityError("");
    const result = await requestCurrentLocation();
    if (!result.ok) {
      setError(result.message);
      setPhase("manual");
      return;
    }
    setPoint(result.point);
    await verifyLocationAndLoadProviders(result.point, radiusKm, filter);
  }, [filter, verifyLocationAndLoadProviders, radiusKm]);

  useEffect(() => {
    startWithLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSelectPlace = async (place: GeoPoint) => {
    setPoint(place);
    await verifyLocationAndLoadProviders(place, radiusKm, filter);
  };

  const onChangeRadius = async (next: number) => {
    setRadiusKm(next);
    if (point) await loadProviders(point, next, filter);
  };

  const onChangeFilter = async (next: NearbyProviderFilter) => {
    setFilter(next);
    if (point) await loadProviders(point, radiusKm, next);
  };

  const bookProvider = (p: NearbyProvider) => {
    if (p.provider_type === "doctor") {
      tabNav?.navigate("Doctor", {
        screen: "AvailabilityDetails",
        params: {
          doctorId: p.id,
          location: point
            ? {
                lat: point.lat,
                lng: point.lng,
                label: point.label,
              }
            : undefined,
        },
      });
      return;
    }
    tabNav?.navigate("Care", {
      screen: "NurseAvailability",
      params: { nurseId: p.id },
    });
  };

  const filtersBar = (
    <View style={styles.filters}>
      {FILTERS.map((f) => (
        <Chip
          key={f.key}
          selected={filter === f.key}
          onPress={() => onChangeFilter(f.key)}
          style={styles.filterChip}
          selectedColor={colors.primary}
          compact={!layout.isSmUp}
        >
          {f.label}
        </Chip>
      ))}
      {!layout.isMdUp && (
        <Pressable
          onPress={() => setShowMapMobile((v) => !v)}
          style={styles.mapToggle}
          hitSlop={8}
        >
          <MaterialCommunityIcons
            name={showMapMobile ? "format-list-bulleted" : "map-outline"}
            size={18}
            color={colors.primary}
          />
          <Text style={styles.changeLocText}>{showMapMobile ? "List" : "Map"}</Text>
        </Pressable>
      )}
    </View>
  );

  const radiusBar = (
    <View style={styles.radiusRow}>
      <Text style={styles.muted}>Within</Text>
      {RADIUS_OPTIONS.map((r) => (
        <Pressable
          key={r}
          onPress={() => onChangeRadius(r)}
          style={[styles.radiusPill, radiusKm === r && styles.radiusPillActive]}
          hitSlop={6}
        >
          <Text style={[styles.radiusText, radiusKm === r && styles.radiusTextActive]}>
            {r} km
          </Text>
        </Pressable>
      ))}
    </View>
  );

  const emptyState = (
    <View style={styles.empty}>
      <MaterialCommunityIcons name="map-search-outline" size={40} color={colors.gray} />
      <Text variant="titleMedium" style={{ marginTop: 12, fontWeight: "700" }}>
        No providers nearby
      </Text>
      <Text style={[styles.muted, { textAlign: "center", marginTop: 6 }]}>
        But you can still browse all doctors and nurses or expand your search radius.
      </Text>
      <View style={styles.emptyActions}>
        {radiusKm < 100 && (
          <Button
            mode="contained"
            onPress={() => onChangeRadius(radiusKm === 30 ? 50 : 100)}
            style={{ borderRadius: 12 }}
          >
            Expand to {radiusKm === 30 ? 50 : 100} km
          </Button>
        )}
        <Button
          mode="contained"
          onPress={() => {
            tabNav?.navigate("Doctor", { screen: "DoctorHome" });
          }}
          style={{ borderRadius: 12 }}
        >
          Browse all doctors
        </Button>
        <Button
          mode="contained"
          onPress={() => {
            tabNav?.navigate("Care", { screen: "NurseHome" });
          }}
          style={{ borderRadius: 12 }}
        >
          Browse all nurses
        </Button>
        <Button mode="outlined" onPress={() => setPhase("manual")} style={{ borderRadius: 12 }}>
          Change location
        </Button>
      </View>
    </View>
  );

  const providerGrid = (
    <FlatList
      data={providers}
      key={`grid-${cols}`}
      keyExtractor={(item) => `${item.provider_type}-${item.id}`}
      numColumns={cols}
      columnWrapperStyle={cols > 1 ? styles.columnWrap : undefined}
      contentContainerStyle={styles.listContent}
      renderItem={({ item }) => (
        <View style={styles.gridCell}>
          <ProviderCard item={item} onBook={bookProvider} />
        </View>
      )}
      ListHeaderComponent={
        layout.isMdUp ? null : (
          <View style={{ marginBottom: 8 }}>
            {filtersBar}
            {radiusBar}
          </View>
        )
      }
    />
  );

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={[styles.page, { maxWidth: CONTAINER_MAX, paddingHorizontal: layout.pad }]}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text
              variant="headlineSmall"
              style={[styles.headerTitle, { fontSize: layout.titleSize }]}
            >
              Nearby care
            </Text>
            <Text variant="bodySmall" style={styles.muted}>
              {point?.label || "Finding providers near you"}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setPhase("manual");
              setError("");
            }}
            style={styles.changeLoc}
            hitSlop={8}
          >
            <MaterialCommunityIcons name="map-marker-radius" size={18} color={colors.primary} />
            <Text style={styles.changeLocText}>Location</Text>
          </Pressable>
        </View>

        {(phase === "locating" || phase === "checking-service") && (
          <View style={styles.centered}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.muted, { marginTop: 12 }]}>
              {phase === "locating" ? "Requesting your location…" : "Checking service availability…"}
            </Text>
            <Button mode="text" onPress={() => setPhase("manual")} style={{ marginTop: 8 }}>
              Enter location manually
            </Button>
          </View>
        )}

        {phase === "manual" && (
          <View style={styles.manualWrap}>
            <Text variant="titleMedium" style={styles.manualTitle}>
              Choose a location
            </Text>
            <Text
              variant="bodySmall"
              style={[
                styles.muted,
                serviceabilityError && { color: colors.danger, fontWeight: "500" },
              ]}
            >
              {serviceabilityError || error || "Search a city, area, or pin code to find nearby doctors and nurses."}
            </Text>
            <Searchbar
              placeholder="City, area, or pin code"
              value={placeQuery}
              onChangeText={setPlaceQuery}
              style={styles.search}
            />
            <Button mode="outlined" onPress={startWithLocation} style={{ marginBottom: 12 }}>
              Use my current location
            </Button>
            <FlatList
              data={placeOptions}
              keyExtractor={(item) => item.label}
              renderItem={({ item }) => (
                <Pressable style={styles.placeRow} onPress={() => onSelectPlace(item)}>
                  <MaterialCommunityIcons name="map-marker" size={18} color={colors.primary} />
                  <Text style={styles.placeLabel}>{item.label}</Text>
                </Pressable>
              )}
            />
          </View>
        )}

        {phase === "results" && (
          <View style={{ flex: 1 }}>
            {layout.isMdUp && (
              <View style={{ marginBottom: 12 }}>
                {filtersBar}
                {radiusBar}
              </View>
            )}

            {loading ? (
              <View style={styles.centered}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : error ? (
              <View style={styles.centered}>
                <Text style={{ color: colors.danger, textAlign: "center" }}>{error}</Text>
                <Button
                  mode="contained"
                  onPress={() => point && loadProviders(point, radiusKm, filter)}
                  style={{ marginTop: 12 }}
                >
                  Retry
                </Button>
              </View>
            ) : providers.length === 0 ? (
              emptyState
            ) : layout.isMdUp ? (
              <View style={styles.splitRow}>
                <View style={styles.splitLeft}>{providerGrid}</View>
                <View style={styles.splitRight}>
                  <MapSummaryPanel
                    providers={providers}
                    pointLabel={point?.label || "you"}
                    radiusKm={radiusKm}
                    onSelect={bookProvider}
                  />
                </View>
              </View>
            ) : showMapMobile ? (
              <MapSummaryPanel
                providers={providers}
                pointLabel={point?.label || "you"}
                radiusKm={radiusKm}
                onSelect={bookProvider}
              />
            ) : (
              providerGrid
            )}
          </View>
        )}
      </View>
    </SafeAreaView>
  );
};

export default NearbyProvidersScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  page: {
    flex: 1,
    width: "100%",
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: 12,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  headerTitle: { fontWeight: "700", letterSpacing: -0.4, color: colors.text },
  changeLoc: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 },
  changeLocText: { color: colors.primary, fontWeight: "600", fontSize: 13 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  muted: { color: colors.textMuted },
  manualWrap: { flex: 1, paddingTop: 8 },
  manualTitle: { fontWeight: "700", marginBottom: 4 },
  search: { marginVertical: 12, borderRadius: radii.md, backgroundColor: colors.white },
  placeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  placeLabel: { color: colors.text, fontSize: 15, flex: 1 },
  filters: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  filterChip: { backgroundColor: colors.white },
  mapToggle: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 4,
  },
  radiusRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  radiusPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "center",
  },
  radiusPillActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  radiusText: { fontSize: 13, color: colors.textMuted, fontWeight: "600" },
  radiusTextActive: { color: colors.primary },
  splitRow: {
    flex: 1,
    flexDirection: "row",
    gap: 20,
    minHeight: 0,
  },
  splitLeft: { flex: 7, minWidth: 0 },
  splitRight: { flex: 5, minWidth: 280, maxWidth: 420 },
  listContent: { paddingBottom: 48 },
  columnWrap: { gap: 0 },
  gridCell: { flex: 1, padding: 7 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 16,
    flex: 1,
    ...(Platform.OS === "web"
      ? ({ transitionDuration: "300ms", transitionProperty: "box-shadow,transform" } as object)
      : {}),
  },
  cardHover: {
    ...(Platform.OS === "web"
      ? ({ transform: [{ translateY: -2 }] } as object)
      : {}),
  },
  cardTop: { flexDirection: "row", gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.primary, fontWeight: "700" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  name: { fontWeight: "700", color: colors.text, flexShrink: 1 },
  roleChip: { height: 26 },
  roleChipText: { fontSize: 11, fontWeight: "700", marginVertical: 0, color: colors.secondary },
  badgeDoctor: { backgroundColor: colors.primarySoft },
  badgeNurse: { backgroundColor: colors.skySoft },
  titleLine: { color: colors.text, marginTop: 2 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12, alignItems: "center" },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.lightGray,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  metaText: { fontSize: 12, color: colors.text, fontWeight: "600" },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  ratingLabel: { fontSize: 12, color: colors.text, fontWeight: "600", marginLeft: 4 },
  availPill: { backgroundColor: colors.successSoft },
  availText: { fontSize: 12, color: colors.successDark, fontWeight: "600" },
  bookBtn: { marginTop: 14, borderRadius: 12 },
  bookBtnContent: { minHeight: 44, paddingVertical: 2 },
  bookBtnLabel: { fontWeight: "700" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  emptyActions: { marginTop: 18, gap: 10, width: "100%", maxWidth: 280, alignSelf: "center" },
  sidePanel: {
    flex: 1,
    borderRadius: radii.lg,
    backgroundColor: colors.white,
    padding: 18,
    ...(Platform.OS === "web"
      ? ({ position: "sticky", top: 16, maxHeight: "calc(100vh - 120px)" } as object)
      : {}),
  },
  sideHero: {
    gap: 6,
    marginBottom: 16,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  sideTitle: { fontWeight: "700", color: colors.text, marginTop: 4 },
  sideSectionLabel: {
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 8,
    fontSize: 11,
  },
  mapPinRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  mapDot: { width: 10, height: 10, borderRadius: 5 },
});
