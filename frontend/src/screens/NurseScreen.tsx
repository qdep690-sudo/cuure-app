import React, { useEffect, useMemo, useState } from "react";
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Button, Searchbar, Surface, Text } from "react-native-paper";
import NurseCard from "../components/NurseCard";
import FilterChips from "../components/common/FilterChips";
import PageHero from "../components/common/PageHero";
import ProviderAvatar from "../components/common/ProviderAvatar";
import StateMessage from "../components/common/StateMessage";
import { nurseApi, type Nurse } from "../services/nurseApi";
import { logger } from "../utils/logger";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";

const ROLE_FILTERS = ["All", "Nurse", "Caretaker"] as const;

const NurseScreen = () => {
  const [nurses, setNurses] = useState<Nurse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [activeRole, setActiveRole] = useState<string>("All");
  const [selected, setSelected] = useState<Nurse | null>(null);

  const navigation = useNavigation<any>();
  const layout = useResponsive();
  const insets = useSafeAreaInsets();
  const cols = layout.cardColumns;

  const fetchNurses = async () => {
    logger.info("NurseScreen", "Fetching nurses…");
    setLoading(true);
    setError(null);
    try {
      const data = await nurseApi.getAll();
      setNurses(data);
      logger.info("NurseScreen", `Loaded ${data.length} nurses/caretakers`);
    } catch (err: any) {
      setError(err.message ?? "Failed to fetch care staff");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNurses();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nurses.filter((n) => {
      const roleOk = activeRole === "All" || n.role === activeRole;
      if (!roleOk) return false;
      if (!q) return true;
      return n.name.toLowerCase().includes(q) || n.role.toLowerCase().includes(q);
    });
  }, [nurses, query, activeRole]);

  const openAvailability = (nurseId: string) =>
    navigation.navigate("NurseAvailability", { nurseId });

  const resetFilters = () => {
    setQuery("");
    setActiveRole("All");
  };

  const subtitle = loading
    ? "Finding caregivers for you…"
    : error
      ? "Trusted caregivers for home and clinic support"
      : `${nurses.length} trusted caregiver${nurses.length === 1 ? "" : "s"} for home and clinic support`;

  return (
    <SafeAreaView style={[styles.container, { paddingBottom: layout.tabBarSpace }]} edges={["top"]}>
      <View style={[styles.pageInner, { maxWidth: layout.maxWidth, paddingHorizontal: layout.pad }]}>
        <PageHero
          icon="hand-heart-outline"
          title="Nurses & caretakers"
          subtitle={subtitle}
          titleSize={layout.titleSize}
        />

        <Searchbar
          placeholder="Search by name or role"
          value={query}
          onChangeText={setQuery}
          style={styles.search}
          inputStyle={styles.searchInput}
          iconColor={colors.primary}
          placeholderTextColor={colors.gray}
          editable={!loading && !error}
        />

        <FilterChips
          bleed={layout.pad}
          selectedId={activeRole}
          onSelect={setActiveRole}
          options={ROLE_FILTERS.map((r) => ({ id: r, label: r }))}
        />

        {loading ? (
          <StateMessage kind="loading" message="Loading care staff…" />
        ) : error ? (
          <StateMessage kind="error" message={error} onRetry={fetchNurses} retryLabel="Retry" />
        ) : filtered.length > 0 ? (
          <>
            <Text variant="labelLarge" style={styles.countLabel}>
              {filtered.length} result{filtered.length === 1 ? "" : "s"}
            </Text>
            <FlatList
              data={filtered}
              key={`nurses-${cols}`}
              keyExtractor={(item) => item.id}
              numColumns={cols}
              columnWrapperStyle={cols > 1 ? styles.columnWrap : undefined}
              renderItem={({ item }) => (
                <View style={[styles.gridCell, cols > 1 && styles.gridCellMulti, cols > 1 && { maxWidth: `${100 / cols}%` }]}>
                  <NurseCard
                    nurse={item}
                    onPress={setSelected}
                    onPressBook={(n) => openAvailability(n.id)}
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
            message={nurses.length === 0 ? "No caregivers are available right now" : "No caregivers match your filters"}
            onRetry={nurses.length === 0 ? fetchNurses : resetFilters}
            retryLabel={nurses.length === 0 ? "Refresh" : "Clear filters"}
          />
        )}

        <Modal
          visible={!!selected}
          transparent
          animationType={layout.isSmUp ? "fade" : "slide"}
          onRequestClose={() => setSelected(null)}
        >
          <View style={[styles.overlay, layout.isSmUp && styles.overlayCentered]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelected(null)} />
            <Surface
              style={[
                styles.sheet,
                layout.isSmUp ? styles.sheetDesktop : { paddingBottom: Math.max(insets.bottom, 20) + 8 },
              ]}
              elevation={4}
            >
              {selected && (
                <ScrollView showsVerticalScrollIndicator={false}>
                  <View style={styles.sheetHead}>
                    <ProviderAvatar name={selected.name} photo={selected.photo} size={64} radius={18} />
                    <View style={{ flex: 1 }}>
                      <Text variant="titleLarge" style={styles.sheetTitle}>
                        {selected.name}
                      </Text>
                      <Text variant="bodyMedium" style={styles.muted}>
                        {selected.role} · {selected.experience?.years ?? 0} yrs exp.
                      </Text>
                    </View>
                  </View>
                  <Text variant="bodyMedium" style={[styles.muted, { marginTop: 14, lineHeight: 21 }]}>
                    {selected.about?.trim() ||
                      "Experienced caregiver providing reliable home and clinic support."}
                  </Text>
                  <View style={styles.sheetActions}>
                    <Button
                      mode="outlined"
                      onPress={() => setSelected(null)}
                      textColor={colors.text}
                      style={styles.closeBtn}
                    >
                      Close
                    </Button>
                    <Button
                      mode="contained"
                      icon="calendar-check"
                      buttonColor={colors.secondary}
                      textColor={colors.onDark}
                      style={styles.primaryBtn}
                      onPress={() => {
                        const id = selected.id;
                        setSelected(null);
                        openAvailability(id);
                      }}
                    >
                      {layout.width < 380 ? "Availability" : "Check availability"}
                    </Button>
                  </View>
                </ScrollView>
              )}
            </Surface>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
};

export default NurseScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingBottom: 100 },
  pageInner: { flex: 1, width: "100%", alignSelf: "center" },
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
  countLabel: { color: colors.textMuted, fontWeight: "700", marginBottom: 10 },
  listBleed: { marginHorizontal: -6 },
  listContent: { paddingBottom: 28 },
  muted: { color: colors.textMuted },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  overlayCentered: { justifyContent: "center", alignItems: "center", padding: 24 },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    maxHeight: "88%",
  },
  sheetDesktop: {
    width: "100%",
    maxWidth: 520,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 14 },
  sheetTitle: { fontWeight: "700", color: colors.text },
  sheetActions: { flexDirection: "row", gap: 10, marginTop: 20 },
  closeBtn: { flex: 1, borderRadius: radii.md, borderColor: colors.border },
  primaryBtn: { flex: 1.5, borderRadius: radii.md },
});
