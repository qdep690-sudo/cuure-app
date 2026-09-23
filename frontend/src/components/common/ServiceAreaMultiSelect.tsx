import React, { useEffect, useState } from "react";
import { View, Pressable, StyleSheet, FlatList, ActivityIndicator } from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fetchServiceAreas, type ServiceArea } from "../../services/nearbyProvidersApi";
import { colors, radii } from "../../styles/colors";
import { logger } from "../../utils/logger";

interface ServiceAreaMultiSelectProps {
  selected: string[];
  onSelect: (ids: string[]) => void;
  disabled?: boolean;
}

const FALLBACK_AREAS: ServiceArea[] = [
  { id: "mysuru-city-center", label: "Mysuru City Center", lat: 12.2958, lng: 76.6394 },
  { id: "mandi-mohalla", label: "Mandi Mohalla", lat: 12.2954, lng: 76.6340 },
  { id: "vijayanagar", label: "Vijayanagar", lat: 12.3016, lng: 76.6421 },
  { id: "vidyaranyapuram", label: "Vidyaranyapuram", lat: 12.3050, lng: 76.6450 },
  { id: "jp-nagar", label: "JP Nagar", lat: 12.3100, lng: 76.6500 },
  { id: "dattagalli", label: "Dattagalli", lat: 12.2900, lng: 76.6300 },
  { id: "kuvempu-nagar", label: "Kuvempu Nagar", lat: 12.2850, lng: 76.6250 },
  { id: "siddhartha-layout", label: "Siddhartha Layout", lat: 12.3150, lng: 76.6550 },
  { id: "jayalakshmipuram", label: "Jayalakshmipuram", lat: 12.2800, lng: 76.6200 },
  { id: "saraswathipuram", label: "Saraswathipuram", lat: 12.2750, lng: 76.6150 },
  { id: "hebbal", label: "Hebbal", lat: 12.3200, lng: 76.6600 },
  { id: "bannur-road", label: "Bannur Road", lat: 12.2650, lng: 76.6000 },
  { id: "bogadi", label: "Bogadi", lat: 12.2600, lng: 76.6100 },
  { id: "hootagalli", label: "Hootagalli", lat: 12.2700, lng: 76.6350 },
  { id: "hebbal-industrial-area", label: "Hebbal Industrial Area", lat: 12.3250, lng: 76.6700 },
];

export default function ServiceAreaMultiSelect({
  selected,
  onSelect,
  disabled = false,
}: ServiceAreaMultiSelectProps) {
  const [areas, setAreas] = useState<ServiceArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadAreas();
  }, []);

  const loadAreas = async () => {
    try {
      const fetched = await fetchServiceAreas();
      setAreas(fetched.length > 0 ? fetched : FALLBACK_AREAS);
      setError("");
    } catch (e) {
      logger.warn("ServiceAreaMultiSelect", `Failed to load areas: ${e}`);
      setAreas(FALLBACK_AREAS);
    } finally {
      setLoading(false);
    }
  };

  const toggleArea = (areaId: string) => {
    const newSelected = selected.includes(areaId)
      ? selected.filter((id) => id !== areaId)
      : [...selected, areaId];
    onSelect(newSelected);
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator color={colors.primary} size="small" />
        <Text style={styles.loadingText}>Loading service areas...</Text>
      </View>
    );
  }

  const selectedLabels = selected
    .map((id) => areas.find((a) => a.id === id)?.label || id)
    .filter(Boolean);

  return (
    <View style={styles.container}>
      <FlatList
        data={areas}
        keyExtractor={(item) => item.id}
        scrollEnabled={false}
        renderItem={({ item }) => (
          <Pressable
            style={[styles.row, disabled && styles.disabled]}
            onPress={() => !disabled && toggleArea(item.id)}
            disabled={disabled}
          >
            <View
              style={[
                styles.checkbox,
                selected.includes(item.id) && styles.checkedBox,
              ]}
            >
              {selected.includes(item.id) && (
                <MaterialCommunityIcons
                  name="check"
                  size={16}
                  color={colors.white}
                />
              )}
            </View>
            <Text style={styles.label}>{item.label}</Text>
          </Pressable>
        )}
      />
      {selectedLabels.length > 0 && (
        <View style={styles.summaryContainer}>
          <Text style={styles.summaryLabel}>Selected:</Text>
          <Text style={styles.summaryText}>{selectedLabels.join(", ")}</Text>
        </View>
      )}
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginVertical: 8 },
  loadingContainer: { alignItems: "center", paddingVertical: 16 },
  loadingText: { marginTop: 8, color: colors.textMuted, fontSize: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  disabled: { opacity: 0.5 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  checkedBox: { backgroundColor: colors.primary, borderColor: colors.primary },
  label: { color: colors.text, flex: 1, fontSize: 15 },
  summaryContainer: { marginTop: 12, paddingHorizontal: 8 },
  summaryLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 4,
  },
  summaryText: {
    color: colors.text,
    fontSize: 13,
    fontStyle: "italic",
    lineHeight: 18,
  },
  errorText: { color: colors.danger, fontSize: 12, marginTop: 8 },
});
