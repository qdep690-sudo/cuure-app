/**
 * Doctorsearchmodal.tsx
 *
 * Full-screen doctor search. Opened from the Home top bar and from HealthStoryBot
 * (which passes `initialSpecialization` so the modal opens pre-filtered).
 *
 * - Browse by specialization, or type a doctor's name / specialty
 * - Tapping a doctor opens their availability (booking flow)
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { Bot } from "lucide-react-native";
import { doctorApi, type Doctor } from "../services/api";
import { formatDoctorName } from "../utils/doctorName";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";
import ProviderAvatar from "../components/common/ProviderAvatar";
import StateMessage from "../components/common/StateMessage";

interface Props {
  visible: boolean;
  onClose: () => void;
  /** When set (e.g. by HealthStoryBot), the modal opens pre-filtered to this specialization */
  initialSpecialization?: string;
}

const getSpecializations = (doctors: Doctor[]): string[] =>
  [...new Set(doctors.map((d) => d.specialization).filter(Boolean))].sort();

const getScore = (text: string, query: string): number => {
  const t = text.toLowerCase();
  const q = query.toLowerCase();
  if (t.startsWith(q)) return 80;
  if (t.includes(q)) return 60;
  if (q.length >= 4 && t.includes(q.slice(0, 4))) return 40;
  return 0;
};

type ListItem =
  | { type: "botBanner" }
  | { type: "sectionLabel"; label: string }
  | { type: "chip"; spec: string }
  | { type: "activeFilter" }
  | { type: "emptyHint" }
  | { type: "noResults" }
  | { type: "doctor"; doctor: Doctor };

const DoctorSearchModal: React.FC<Props> = ({ visible, onClose, initialSpecialization }) => {
  const navigation = useNavigation<any>();
  const layout = useResponsive();
  const [query, setQuery] = useState("");
  const [activeChip, setActiveChip] = useState<string | null>(null);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);

    doctorApi
      .getAll()
      .then((data) => {
        setDoctors(data);

        // ── Auto-filter when opened from HealthStoryBot ──
        if (initialSpecialization) {
          const match = data.find(
            (d) => d.specialization.toLowerCase() === initialSpecialization.toLowerCase()
          );
          if (match) {
            setActiveChip(match.specialization);
            setQuery("");
          } else {
            setQuery(initialSpecialization);
            setActiveChip(null);
          }
        } else {
          setActiveChip(null);
          setQuery("");
        }
      })
      .catch((err: any) => setError(err.message ?? "Failed to load doctors"))
      .finally(() => setLoading(false));
  }, [initialSpecialization]);

  useEffect(() => {
    if (visible) load();
  }, [visible, load]);

  const handleClose = () => {
    setQuery("");
    setActiveChip(null);
    onClose();
  };

  const handleChip = (spec: string) => {
    setActiveChip((prev) => (prev === spec ? null : spec));
    setQuery("");
  };

  const openDoctor = (doc: Doctor) => {
    handleClose();
    const tabs = navigation.getParent?.() ?? navigation;
    tabs.navigate("Doctor", {
      screen: "AvailabilityDetails",
      params: { doctorId: doc.id },
    });
  };

  const specializations = useMemo(() => getSpecializations(doctors), [doctors]);
  const isSearching = query.trim() !== "" || activeChip !== null;

  const results: Doctor[] = useMemo(() => {
    if (activeChip) {
      return doctors.filter((d) => d.specialization === activeChip);
    }
    if (query.trim() === "") return [];
    return doctors
      .map((doc) => ({
        doc,
        score: getScore(doc.specialization, query) * 2 + getScore(doc.name, query),
      }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((r) => r.doc);
  }, [doctors, activeChip, query]);

  const listData: ListItem[] = [];
  if (!loading && !error) {
    if (initialSpecialization && activeChip) {
      listData.push({ type: "botBanner" });
    }

    if (!isSearching) {
      listData.push({ type: "sectionLabel", label: "Browse by specialization" });
      specializations.forEach((spec) => listData.push({ type: "chip", spec }));
      listData.push({ type: "emptyHint" });
    } else {
      listData.push({ type: "sectionLabel", label: "Results" });
      if (activeChip) listData.push({ type: "activeFilter" });
      if (results.length === 0) {
        listData.push({ type: "noResults" });
      } else {
        results.forEach((doc) => listData.push({ type: "doctor", doctor: doc }));
      }
    }
  }

  const renderItem = ({ item }: { item: ListItem }) => {
    switch (item.type) {
      case "botBanner":
        return (
          <View style={styles.botBanner}>
            <Bot size={18} color={colors.primary} />
            <Text style={styles.botBannerText}>
              Showing doctors recommended by the Health Bot
            </Text>
            <TouchableOpacity
              onPress={() => setActiveChip(null)}
              accessibilityRole="button"
              accessibilityLabel="Clear recommendation filter"
            >
              <Ionicons name="close" size={16} color={colors.primary} />
            </TouchableOpacity>
          </View>
        );

      case "sectionLabel":
        return <Text style={styles.sectionLabel}>{item.label}</Text>;

      case "chip": {
        const isActive = activeChip === item.spec;
        return (
          <TouchableOpacity
            style={[styles.chip, isActive && styles.chipActive]}
            onPress={() => handleChip(item.spec)}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <View style={styles.chipLeft}>
              <View style={[styles.chipDot, isActive && styles.chipDotActive]} />
              <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                {item.spec}
              </Text>
            </View>
            <View style={styles.chipRight}>
              <Text style={[styles.chipCount, isActive && styles.chipCountActive]}>
                {doctors.filter((d) => d.specialization === item.spec).length}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={14}
                color={isActive ? colors.white : colors.gray}
              />
            </View>
          </TouchableOpacity>
        );
      }

      case "activeFilter":
        return (
          <View style={styles.activeFilterRow}>
            <Text style={styles.activeFilterLabel}>Filtering by:</Text>
            <TouchableOpacity
              style={styles.activeChip}
              onPress={() => {
                setActiveChip(null);
                setQuery("");
              }}
              accessibilityRole="button"
            >
              <Text style={styles.activeChipText}>{activeChip}</Text>
              <Ionicons name="close" size={13} color={colors.white} />
            </TouchableOpacity>
          </View>
        );

      case "emptyHint":
        return (
          <View style={styles.emptyHint}>
            <Ionicons name="search-outline" size={44} color={colors.border} />
            <Text style={styles.hint}>
              Tap a specialization above{"\n"}or type a doctor's name
            </Text>
          </View>
        );

      case "noResults":
        return (
          <View style={styles.noResults}>
            <Text style={styles.hint}>
              {query ? `No doctors found for "${query}"` : "No doctors found"}
            </Text>
          </View>
        );

      case "doctor": {
        const doc = item.doctor;
        const years = doc.experience?.years ?? 0;
        return (
          <TouchableOpacity
            style={styles.card}
            onPress={() => openDoctor(doc)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`Book ${formatDoctorName(doc.name)}`}
          >
            <ProviderAvatar name={doc.name} photo={doc.photo} size={46} radius={23} />
            <View style={styles.cardInfo}>
              <Text style={styles.cardName}>{formatDoctorName(doc.name)}</Text>
              <View style={styles.specRow}>
                <Ionicons name="medical-outline" size={12} color={colors.primary} />
                <Text style={styles.cardSpec}>{doc.specialization}</Text>
              </View>
              <Text style={styles.cardExp}>
                {years} {years === 1 ? "year" : "years"} experience
              </Text>
            </View>
            <View style={styles.bookPill}>
              <Text style={styles.bookPillText}>Book</Text>
            </View>
          </TouchableOpacity>
        );
      }

      default:
        return null;
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <SafeAreaView style={styles.container}>
        <View style={[styles.column, { maxWidth: layout.isMdUp ? 720 : undefined }]}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={20} color={colors.primary} />
            <TextInput
              placeholder="Search doctors by name or specialization..."
              placeholderTextColor={colors.gray}
              value={query}
              onChangeText={(t) => {
                setQuery(t);
                setActiveChip(null);
              }}
              style={[styles.input, styles.inputReset]}
              editable={!loading && !error}
              autoFocus={!initialSpecialization}
              returnKeyType="search"
              accessibilityLabel="Search doctors"
            />
            {query.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  setQuery("");
                  setActiveChip(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={20} color={colors.gray} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close search"
            >
              <Ionicons name="close" size={20} color={colors.text} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <StateMessage kind="loading" message="Loading doctors..." />
          ) : error ? (
            <StateMessage kind="error" message={error} onRetry={load} retryLabel="Retry" />
          ) : (
            <FlatList
              data={listData}
              keyExtractor={(_, i) => i.toString()}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContent}
              renderItem={renderItem}
            />
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

export default DoctorSearchModal;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  column: { flex: 1, width: "100%", alignSelf: "center" },
  listContent: { paddingBottom: 32 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    margin: 16,
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.primary,
    gap: 10,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  input: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 6 },
  // react-native-web draws a default focus outline on inputs; the bar itself already shows focus.
  inputReset: { outlineStyle: "none" } as object,
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.lightGray,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textMuted,
    marginHorizontal: 16,
    marginBottom: 10,
    marginTop: 4,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  botBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.primarySoft,
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primaryMuted,
  },
  botBannerText: { flex: 1, fontSize: 13, color: colors.primary, fontWeight: "600" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.white,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  chipDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primaryMuted },
  chipDotActive: { backgroundColor: colors.white },
  chipText: { fontSize: 14, fontWeight: "600", color: colors.text },
  chipTextActive: { color: colors.white, fontWeight: "700" },
  chipRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  chipCount: { fontSize: 13, color: colors.textMuted, fontWeight: "600" },
  chipCountActive: { color: colors.white },
  activeFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginBottom: 12,
    gap: 8,
  },
  activeFilterLabel: { fontSize: 13, color: colors.textMuted },
  activeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
  },
  activeChipText: { fontSize: 13, color: colors.white, fontWeight: "600" },
  emptyHint: {
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingTop: 40,
  },
  noResults: { alignItems: "center", paddingTop: 40 },
  hint: { color: colors.textMuted, fontSize: 13, textAlign: "center", lineHeight: 20 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
  },
  cardInfo: { flex: 1, gap: 3 },
  cardName: { fontSize: 15, fontWeight: "700", color: colors.text },
  specRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  cardSpec: { fontSize: 12, color: colors.primary, fontWeight: "600" },
  cardExp: { fontSize: 11, color: colors.textMuted },
  bookPill: {
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  bookPillText: { color: colors.onDark, fontWeight: "700", fontSize: 12 },
});
