import React, { useEffect, useMemo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import {
  ActivityIndicator,
  Button,
  Chip,
  Searchbar,
  Surface,
  Text,
} from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import NurseCard from "../components/NurseCard";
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
  const [activeRole, setActiveRole] = useState<(typeof ROLE_FILTERS)[number]>("All");
  const [selected, setSelected] = useState<Nurse | null>(null);

  const navigation = useNavigation<any>();
  const layout = useResponsive();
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

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} />
          <Text variant="bodyMedium" style={styles.muted}>
            Loading care staff…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text variant="bodyMedium" style={{ color: colors.danger, textAlign: "center" }}>
            {error}
          </Text>
          <Button mode="contained" onPress={fetchNurses} style={{ marginTop: 16, borderRadius: 12 }}>
            Retry
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={[styles.pageInner, { maxWidth: layout.maxWidth, paddingHorizontal: layout.pad }]}>
        <Surface style={styles.hero} elevation={0}>
          <View style={styles.heroGlow} />
          <View style={styles.heroIcon}>
            <MaterialCommunityIcons name="hand-heart-outline" size={24} color={colors.primary} />
          </View>
          <Text variant="headlineSmall" style={[styles.heroTitle, { fontSize: layout.titleSize }]}>
            Nurses & caretakers
          </Text>
          <Text variant="bodyMedium" style={styles.heroSubtitle}>
            {nurses.length} trusted caregivers for home and clinic support
          </Text>
        </Surface>

        <Searchbar
          placeholder="Search by name or role"
          value={query}
          onChangeText={setQuery}
          style={styles.search}
          inputStyle={{ minHeight: 0 }}
          iconColor={colors.primary}
          placeholderTextColor={colors.gray}
        />

        <View style={styles.chipRow}>
          {ROLE_FILTERS.map((role) => {
            const selectedRole = activeRole === role;
            return (
              <Chip
                key={role}
                selected={selectedRole}
                showSelectedCheck={false}
                onPress={() => setActiveRole(role)}
                style={{
                  backgroundColor: selectedRole ? colors.secondary : colors.primarySoft,
                }}
                textStyle={{
                  color: selectedRole ? colors.onDark : colors.primary,
                  fontWeight: "700",
                }}
              >
                {role}
              </Chip>
            );
          })}
        </View>

        <Text variant="labelLarge" style={styles.countLabel}>
          {filtered.length} result{filtered.length === 1 ? "" : "s"}
        </Text>

        {filtered.length > 0 ? (
          <FlatList
            data={filtered}
            key={`nurses-${cols}`}
            keyExtractor={(item) => item.id}
            numColumns={cols}
            columnWrapperStyle={cols > 1 ? styles.columnWrap : undefined}
            renderItem={({ item }) => (
              <View style={styles.gridCell}>
                <NurseCard
                  nurse={item}
                  onPress={setSelected}
                  onPressBook={(n) =>
                    navigation.navigate("NurseAvailability", { nurseId: n.id })
                  }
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
              No caregivers match your filters
            </Text>
          </View>
        )}

        <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
          <View style={styles.overlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelected(null)} />
            <Surface style={styles.sheet} elevation={4}>
              {selected && (
                <>
                  <Text variant="titleLarge" style={styles.sheetTitle}>
                    {selected.name}
                  </Text>
                  <Text variant="bodyMedium" style={styles.muted}>
                    {selected.role} · {selected.experience.years} yrs exp.
                  </Text>
                  <Text variant="bodyMedium" style={[styles.muted, { marginTop: 12, lineHeight: 21 }]}>
                    {selected.about?.trim() ||
                      "Experienced caregiver providing reliable home and clinic support."}
                  </Text>
                  <View style={styles.sheetActions}>
                    <Button mode="outlined" onPress={() => setSelected(null)} style={{ flex: 1, borderRadius: 12 }}>
                      Close
                    </Button>
                    <Button
                      mode="contained"
                      buttonColor={colors.secondary}
                      textColor={colors.onDark}
                      style={{ flex: 1.4, borderRadius: 12 }}
                      onPress={() => {
                        const id = selected.id;
                        setSelected(null);
                        navigation.navigate("NurseAvailability", { nurseId: id });
                      }}
                    >
                      Check availability
                    </Button>
                  </View>
                </>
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
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  heroTitle: { color: colors.onDark, fontWeight: "700", letterSpacing: -0.5 },
  heroSubtitle: { color: colors.onDarkMuted, marginTop: 4 },
  search: {
    borderRadius: radii.md,
    backgroundColor: colors.card,
    marginBottom: 12,
    elevation: 0,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  countLabel: { color: colors.textMuted, fontWeight: "700", marginBottom: 10 },
  listContent: { paddingBottom: 28 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 24 },
  muted: { color: colors.textMuted },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    paddingBottom: 28,
  },
  sheetTitle: { fontWeight: "700", color: colors.text },
  sheetActions: { flexDirection: "row", gap: 10, marginTop: 20 },
});
