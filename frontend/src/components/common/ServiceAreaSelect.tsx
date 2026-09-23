import React, { useEffect, useState } from "react";
import { View, Pressable, Platform, StyleSheet, ActivityIndicator, Modal, FlatList } from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchServiceAreas, type ServiceArea } from "../../services/nearbyProvidersApi";
import { colors, radii } from "../../styles/colors";
import { useResponsive } from "../../styles/responsive";
import { logger } from "../../utils/logger";

interface ServiceAreaSelectProps {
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

export default function ServiceAreaSelect({
  selected,
  onSelect,
  disabled = false,
}: ServiceAreaSelectProps) {
  const layout = useResponsive();
  const isDesktopLike = layout.isMdUp;
  const [areas, setAreas] = useState<ServiceArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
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
      logger.warn("ServiceAreaSelect", `Failed to load areas: ${e}`);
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
      <Pressable
        style={[styles.selectButton, disabled && styles.disabled]}
        onPress={() => !disabled && setModalVisible(true)}
        disabled={disabled}
      >
        <View style={styles.selectContent}>
          <Text style={styles.selectText} numberOfLines={1}>
            {selected.length === 0
              ? "Select service areas"
              : selected.length === 1
              ? selectedLabels[0]
              : `${selected.length} areas selected`}
          </Text>
          <MaterialCommunityIcons
            name="chevron-down"
            size={20}
            color={colors.textMuted}
          />
        </View>
      </Pressable>

      <Modal
        visible={modalVisible}
        transparent={true}
        animationType={isDesktopLike ? "fade" : "slide"}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={[styles.overlay, isDesktopLike && styles.overlayCentered]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModalVisible(false)} />
          <SafeAreaView
            style={isDesktopLike ? styles.modalContainerDesktop : styles.modalContainer}
            edges={isDesktopLike ? [] : ["bottom"]}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Service Areas</Text>
              <Pressable onPress={() => setModalVisible(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={24}
                  color={colors.text}
                />
              </Pressable>
            </View>

            <FlatList
              data={areas}
              keyExtractor={(item) => item.id}
              style={isDesktopLike ? styles.listDesktop : undefined}
              renderItem={({ item }) => (
                <Pressable
                  style={[
                    styles.option,
                    selected.includes(item.id) && styles.optionSelected,
                  ]}
                  onPress={() => toggleArea(item.id)}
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
                  <Text
                    style={[
                      styles.optionLabel,
                      selected.includes(item.id) && styles.optionLabelSelected,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              )}
            />

            <View style={styles.modalFooter}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.doneButton}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.doneText}>Done</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </View>
      </Modal>

      {selectedLabels.length > 0 && (
        <View style={styles.selectedContainer}>
          <Text style={styles.selectedLabel}>Selected:</Text>
          <Text style={styles.selectedText}>{selectedLabels.join(", ")}</Text>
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
  selectButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.5,
  },
  selectContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  selectText: {
    color: colors.text,
    fontSize: 15,
    flex: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "flex-end",
  },
  overlayCentered: {
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  modalContainerDesktop: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "80%",
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    overflow: "hidden",
    ...(Platform.OS === "web" ? ({ boxShadow: "0 24px 60px rgba(15,23,42,0.25)" } as object) : {}),
  },
  listDesktop: {
    maxHeight: 360,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  optionSelected: {
    backgroundColor: `${colors.primary}10`,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  checkedBox: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  optionLabel: {
    color: colors.text,
    fontSize: 15,
    flex: 1,
  },
  optionLabelSelected: {
    fontWeight: "600",
  },
  selectedContainer: {
    marginTop: 12,
  },
  selectedLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 4,
  },
  selectedText: {
    color: colors.text,
    fontSize: 13,
    fontStyle: "italic",
    lineHeight: 18,
  },
  modalFooter: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cancelButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: 12,
    alignItems: "center",
  },
  cancelText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  doneButton: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 12,
    alignItems: "center",
  },
  doneText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "600",
  },
  errorText: {
    color: colors.danger,
    fontSize: 12,
    marginTop: 8,
  },
});
