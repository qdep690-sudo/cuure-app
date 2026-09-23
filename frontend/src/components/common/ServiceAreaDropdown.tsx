import React, { useEffect, useState } from "react";
import { View, Pressable, StyleSheet, ActivityIndicator, ScrollView } from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fetchServiceAreas, type ServiceArea } from "../../services/nearbyProvidersApi";
import { colors, radii } from "../../styles/colors";
import { logger } from "../../utils/logger";

interface ServiceAreaDropdownProps {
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

export default function ServiceAreaDropdown({
  selected,
  onSelect,
  disabled = false,
}: ServiceAreaDropdownProps) {
  const [areas, setAreas] = useState<ServiceArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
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
      logger.warn("ServiceAreaDropdown", `Failed to load areas: ${e}`);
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

  const displayText = selectedLabels.length > 0
    ? selectedLabels.length === 1
      ? selectedLabels[0]
      : `${selectedLabels.length} areas selected`
    : "Select service areas";

  return (
    <View style={styles.container}>
      <Pressable
        style={[styles.dropdownButton, disabled && styles.disabled, isOpen && styles.dropdownOpen]}
        onPress={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
      >
        <View style={styles.dropdownContent}>
          <Text style={styles.dropdownText}>{displayText}</Text>
          <MaterialCommunityIcons
            name={isOpen ? "chevron-up" : "chevron-down"}
            size={20}
            color={colors.textMuted}
          />
        </View>
      </Pressable>

      {isOpen && (
        <View style={styles.dropdownMenu}>
          <ScrollView scrollEnabled={areas.length > 8} style={styles.scrollView}>
            {areas.map((item) => (
              <Pressable
                key={item.id}
                style={[
                  styles.menuItem,
                  selected.includes(item.id) && styles.menuItemSelected,
                ]}
                onPress={() => toggleArea(item.id)}
              >
                <View style={styles.checkboxWrapper}>
                  <View
                    style={[
                      styles.checkbox,
                      selected.includes(item.id) && styles.checkedBox,
                    ]}
                  >
                    {selected.includes(item.id) && (
                      <MaterialCommunityIcons
                        name="check"
                        size={14}
                        color={colors.white}
                      />
                    )}
                  </View>
                </View>
                <Text style={styles.menuItemLabel}>{item.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {selectedLabels.length > 0 && (
        <View style={styles.tagsContainer}>
          {selectedLabels.map((label, idx) => (
            <View key={idx} style={styles.tag}>
              <Text style={styles.tagText}>{label}</Text>
              <Pressable onPress={() => toggleArea(selected[idx])} disabled={disabled}>
                <MaterialCommunityIcons
                  name="close"
                  size={14}
                  color={colors.white}
                  style={styles.tagClose}
                />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  loadingContainer: {
    alignItems: "center",
    paddingVertical: 16,
  },
  loadingText: {
    marginTop: 8,
    color: colors.textMuted,
    fontSize: 12,
  },
  dropdownButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    justifyContent: "center",
  },
  dropdownOpen: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderBottomColor: colors.primary,
  },
  disabled: {
    opacity: 0.5,
  },
  dropdownContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dropdownText: {
    color: colors.text,
    fontSize: 15,
    flex: 1,
  },
  dropdownMenu: {
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: colors.primary,
    borderBottomLeftRadius: radii.md,
    borderBottomRightRadius: radii.md,
    backgroundColor: colors.card,
    maxHeight: 300,
    zIndex: 10,
  },
  scrollView: {
    maxHeight: 300,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  menuItemSelected: {
    backgroundColor: `${colors.primary}15`,
  },
  checkboxWrapper: {
    marginRight: 10,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  checkedBox: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  menuItemLabel: {
    color: colors.text,
    fontSize: 14,
    flex: 1,
  },
  tagsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  tagText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: "600",
  },
  tagClose: {
    marginLeft: 4,
  },
  errorText: {
    color: colors.danger,
    fontSize: 12,
    marginTop: 8,
  },
});
