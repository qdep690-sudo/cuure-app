import React, { useCallback, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Searchbar, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";

import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";
import {
  HOME_CARE_HIGHLIGHTS,
  POPULAR_SERVICES,
  SERVICE_CATEGORIES,
  SUB_SERVICE_INDEX,
  WHY_CUURE,
  type ServiceCategory,
  type SubService,
} from "../data/servicesData";
import ServiceCategoryModal from "../components/services/ServiceCategoryModal";

type MainTabs = {
  Home: undefined;
  Doctor: undefined;
  Care: undefined;
  Services: undefined;
  Profile: undefined;
};

type BookingTarget = "doctor" | "care";

export default function ServicesScreen() {
  const layout = useResponsive();
  const tabNav = useNavigation<BottomTabNavigationProp<MainTabs>>();
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<ServiceCategory | null>(null);

  /** Opens the existing booking flow for a service type */
  const openBooking = useCallback(
    (target: BookingTarget) => {
      tabNav.navigate(target === "doctor" ? "Doctor" : "Care");
    },
    [tabNav]
  );

  const openCategory = useCallback(
    (categoryId: string) => {
      setActiveCategory(SERVICE_CATEGORIES.find((c) => c.id === categoryId) ?? null);
    },
    []
  );

  const contentWidth = Math.min(1200, layout.width) - layout.pad * 2;

  const categoryCols = layout.isLgUp ? 4 : layout.isSmUp ? 3 : 2;
  const categoryTileWidth =
    (contentWidth - 12 * (categoryCols - 1)) / categoryCols;

  const popularCols = layout.isLgUp ? 3 : layout.isSmUp ? 2 : 1;
  const popularCardWidth = (contentWidth - 12 * (popularCols - 1)) / popularCols;

  const whyCols = layout.isMdUp ? 3 : 2;
  const whyItemWidth = (contentWidth - 36 - 12 * (whyCols - 1)) / whyCols;

  const homeCareCardWidth = layout.isSmUp ? 320 : layout.width - layout.pad * 2 - 48;

  const isSearching = query.trim().length > 0;

  const { matchingCategories, matchingServices } = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return { matchingCategories: [], matchingServices: [] };
    return {
      matchingCategories: SERVICE_CATEGORIES.filter((category) =>
        category.title.toLowerCase().includes(normalized)
      ),
      matchingServices: SUB_SERVICE_INDEX.filter(({ item, category }) =>
        `${item.label} ${item.description} ${category.title}`
          .toLowerCase()
          .includes(normalized)
      ),
    };
  }, [query]);

  const selectSubService = useCallback(
    (item: SubService) => {
      setActiveCategory(null);
      openBooking(item.ctaTarget);
    },
    [openBooking]
  );

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingHorizontal: layout.pad, paddingBottom: layout.tabBarSpace + 28 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          {/* ── Page header ─────────────────────────────── */}
          <View style={styles.header}>
            <Text style={[styles.pageTitle, { fontSize: layout.isMdUp ? 28 : 23 }]}>
              Healthcare at Your Doorstep
            </Text>
            <Text style={styles.pageSubtitle}>
              Trusted doctors, professional nursing and diagnostic services, all at your
              convenience.
            </Text>
          </View>

          {/* ── Search ──────────────────────────────────── */}
          <Searchbar
            placeholder="Search for doctors, nursing, diagnostics..."
            value={query}
            onChangeText={setQuery}
            style={styles.search}
            inputStyle={styles.searchInput}
            iconColor={colors.primary}
            placeholderTextColor={colors.gray}
            elevation={0}
          />

          {isSearching ? (
            <SearchResults
              query={query}
              categories={matchingCategories}
              services={matchingServices}
              onOpenCategory={setActiveCategory}
              onSelectService={selectSubService}
              onClear={() => setQuery("")}
            />
          ) : (
            <>
              {/* ── Category grid ───────────────────────── */}
              <View style={[styles.grid, { gap: 12 }]}>
                {SERVICE_CATEGORIES.map((category) => (
                  <CategoryTile
                    key={category.id}
                    category={category}
                    width={categoryTileWidth}
                    onPress={() => openCategory(category.id)}
                  />
                ))}
              </View>

              {/* ── Popular services ────────────────────── */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Popular Services</Text>
                <View style={[styles.grid, { gap: 12 }]}>
                  {POPULAR_SERVICES.map((service) => (
                    <PopularCard
                      key={service.id}
                      service={service}
                      width={popularCardWidth}
                      onBook={() => openBooking(service.ctaTarget)}
                    />
                  ))}
                </View>
              </View>

              {/* ── Healthcare at home ──────────────────── */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Healthcare at Home</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginHorizontal: -layout.pad }}
                  contentContainerStyle={[styles.homeCareRow, { paddingHorizontal: layout.pad }]}
                >
                  {HOME_CARE_HIGHLIGHTS.map((highlight) => (
                    <HomeCareCard
                      key={highlight.id}
                      highlight={highlight}
                      width={homeCareCardWidth}
                      onPress={() => openCategory(highlight.categoryId)}
                    />
                  ))}
                </ScrollView>
              </View>

              {/* ── Why Cuure Health? ───────────────────── */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Why Cuure Health?</Text>
                <View style={styles.whyCard}>
                  {WHY_CUURE.map((entry) => (
                    <View key={entry.id} style={[styles.whyItem, { width: whyItemWidth }]}>
                      <View style={styles.whyIcon}>
                        <MaterialCommunityIcons name={entry.icon} size={15} color={colors.primary} />
                      </View>
                      <Text style={styles.whyText}>{entry.label}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <ServiceCategoryModal
        category={activeCategory}
        onClose={() => setActiveCategory(null)}
        onSelectItem={selectSubService}
      />
    </SafeAreaView>
  );
}

/* ─── Category tile ─────────────────────────────────────── */
function CategoryTile({
  category,
  width,
  onPress,
}: {
  category: ServiceCategory;
  width: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Explore ${category.title} services`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.categoryTile,
        { width },
        pressed && styles.categoryTilePressed,
      ]}
    >
      <Image source={{ uri: category.image }} style={styles.categoryImage} resizeMode="cover" />
      <View style={styles.categoryBody}>
        <Text style={styles.categoryName} numberOfLines={1}>
          {category.title}
        </Text>
        <Text style={styles.categoryMeta}>{category.items.length} services</Text>
      </View>
    </Pressable>
  );
}

/* ─── Popular service card ──────────────────────────────── */
function PopularCard({
  service,
  width,
  onBook,
}: {
  service: (typeof POPULAR_SERVICES)[number];
  width: number;
  onBook: () => void;
}) {
  return (
    <View style={[styles.popularCard, { width }]}>
      <Image source={{ uri: service.image }} style={styles.popularImage} resizeMode="cover" />
      <View style={styles.popularBody}>
        <Text style={styles.popularTitle} numberOfLines={1}>
          {service.title}
        </Text>
        <Text style={styles.popularDescription} numberOfLines={2}>
          {service.description}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Book ${service.title}`}
          onPress={onBook}
          style={({ pressed }) => [styles.bookNow, pressed && styles.pressedSoft]}
        >
          <Text style={styles.bookNowText}>Book Now</Text>
          <MaterialCommunityIcons name="arrow-right" size={14} color={colors.white} />
        </Pressable>
      </View>
    </View>
  );
}

/* ─── Healthcare at home card ───────────────────────────── */
function HomeCareCard({
  highlight,
  width,
  onPress,
}: {
  highlight: (typeof HOME_CARE_HIGHLIGHTS)[number];
  width: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Explore ${highlight.title}`}
      onPress={onPress}
      style={({ pressed }) => [styles.homeCareCard, { width }, pressed && styles.pressedSoft]}
    >
      <Image source={{ uri: highlight.image }} style={styles.homeCareImage} resizeMode="cover" />
      <View style={styles.homeCareBody}>
        <Text style={styles.homeCareTitle} numberOfLines={1}>
          {highlight.title}
        </Text>
        <Text style={styles.homeCareDescription} numberOfLines={2}>
          {highlight.description}
        </Text>
        <View style={styles.homeCareLink}>
          <Text style={styles.homeCareLinkText}>Explore services</Text>
          <MaterialCommunityIcons name="arrow-right" size={15} color={colors.primary} />
        </View>
      </View>
    </Pressable>
  );
}

/* ─── Search results ────────────────────────────────────── */
function SearchResults({
  query,
  categories,
  services,
  onOpenCategory,
  onSelectService,
  onClear,
}: {
  query: string;
  categories: ServiceCategory[];
  services: { item: SubService; category: ServiceCategory }[];
  onOpenCategory: (category: ServiceCategory) => void;
  onSelectService: (item: SubService) => void;
  onClear: () => void;
}) {
  if (categories.length === 0 && services.length === 0) {
    return (
      <View style={styles.emptyState}>
        <MaterialCommunityIcons name="magnify-close" size={30} color={colors.primary} />
        <Text style={styles.emptyTitle}>No services found</Text>
        <Text style={styles.emptyDescription}>
          {`We couldn't find anything for "${query.trim()}". Try "nursing", "ECG" or "physiotherapy".`}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={onClear}
          style={({ pressed }) => [styles.clearButton, pressed && styles.pressedSoft]}
        >
          <Text style={styles.clearButtonText}>Clear search</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      {categories.length > 0 ? (
        <>
          <Text style={styles.resultLabel}>Categories</Text>
          <View style={styles.resultList}>
            {categories.map((category) => (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                accessibilityLabel={`Explore ${category.title}`}
                onPress={() => onOpenCategory(category)}
                style={({ pressed }) => [styles.resultRow, pressed && styles.pressedSoft]}
              >
                <Image
                  source={{ uri: category.image }}
                  style={styles.resultThumb}
                  resizeMode="cover"
                />
                <View style={styles.resultCopy}>
                  <Text style={styles.resultTitle}>{category.title}</Text>
                  <Text style={styles.resultMeta}>{category.items.length} services</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={19} color={colors.gray} />
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      {services.length > 0 ? (
        <>
          <Text style={styles.resultLabel}>Services</Text>
          <View style={styles.resultList}>
            {services.map(({ item, category }) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`Book ${item.label}`}
                onPress={() => onSelectService(item)}
                style={({ pressed }) => [styles.resultRow, pressed && styles.pressedSoft]}
              >
                <View style={styles.resultIcon}>
                  <MaterialCommunityIcons name={item.icon} size={18} color={colors.primary} />
                </View>
                <View style={styles.resultCopy}>
                  <Text style={styles.resultTitle} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <Text style={styles.resultMeta} numberOfLines={1}>
                    {category.title}
                  </Text>
                </View>
                <Text style={styles.resultAction}>Book</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

/* ─── Styles ────────────────────────────────────────────── */
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingTop: 18 },
  content: { width: "100%", maxWidth: 1200, alignSelf: "center" },

  header: { marginBottom: 16 },
  pageTitle: {
    color: colors.secondary,
    fontWeight: "800",
    letterSpacing: -0.6,
    lineHeight: 34,
  },
  pageSubtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginTop: 6 },

  search: {
    borderRadius: radii.md,
    backgroundColor: colors.white,
    marginBottom: 20,
    elevation: 0,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: "transparent",
  },
  searchInput: { minHeight: 0, fontSize: 15 },

  grid: { flexDirection: "row", flexWrap: "wrap" },

  categoryTile: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    marginBottom: 12,
  },
  categoryTilePressed: {
    transform: [{ scale: 0.98 }],
    borderColor: colors.primaryMuted,
  },
  categoryImage: { width: "100%", aspectRatio: 1.35 },
  categoryBody: { paddingHorizontal: 12, paddingVertical: 11 },
  categoryName: { color: colors.text, fontSize: 14, fontWeight: "700" },
  categoryMeta: { color: colors.textMuted, fontSize: 11.5, marginTop: 2 },

  section: { marginTop: 28 },
  sectionTitle: {
    color: colors.secondary,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.3,
    marginBottom: 14,
  },

  popularCard: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 12,
  },
  popularImage: { width: 84, height: 84, borderRadius: radii.md },
  popularBody: { flex: 1, justifyContent: "space-between", minHeight: 84 },
  popularTitle: { color: colors.text, fontSize: 14.5, fontWeight: "700" },
  popularDescription: { color: colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 3 },
  bookNow: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
    marginTop: 8,
  },
  bookNowText: { color: colors.white, fontSize: 12, fontWeight: "700" },

  homeCareRow: { gap: 12 },
  homeCareCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  homeCareImage: { width: "100%", aspectRatio: 16 / 9 },
  homeCareBody: { padding: 14 },
  homeCareTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  homeCareDescription: {
    color: colors.textMuted,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  homeCareLink: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 10 },
  homeCareLinkText: { color: colors.primary, fontSize: 13, fontWeight: "700" },

  whyCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  whyItem: { flexDirection: "row", alignItems: "center", gap: 9 },
  whyIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  whyText: { color: colors.text, fontSize: 12.5, fontWeight: "600", flex: 1 },

  resultLabel: {
    color: colors.textMuted,
    fontSize: 11.5,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 10,
    marginTop: 4,
  },
  resultList: { gap: 8, marginBottom: 20 },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  resultThumb: { width: 44, height: 44, borderRadius: radii.sm },
  resultIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  resultCopy: { flex: 1 },
  resultTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  resultMeta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  resultAction: { color: colors.primary, fontSize: 13, fontWeight: "700" },

  emptyState: { alignItems: "center", paddingVertical: 48, paddingHorizontal: 24 },
  emptyTitle: { color: colors.secondary, fontSize: 17, fontWeight: "700", marginTop: 12 },
  emptyDescription: { color: colors.textMuted, textAlign: "center", marginTop: 6, lineHeight: 20 },
  clearButton: {
    backgroundColor: colors.primarySoft,
    borderRadius: radii.md,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 18,
  },
  clearButtonText: { color: colors.primary, fontWeight: "700" },

  pressedSoft: { opacity: 0.82 },
});
