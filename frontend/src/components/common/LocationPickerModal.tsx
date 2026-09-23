import React, { useState } from "react";
import { ActivityIndicator, FlatList, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { Button, IconButton, Searchbar, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fetchProvidersByArea, type NearbyProviderFilter } from "../../services/nearbyProvidersApi";
import { filterLocationPresets, requestCurrentLocation, type GeoPoint } from "../../utils/location";
import { colors, radii } from "../../styles/colors";
import { useResponsive } from "../../styles/responsive";
import { logger } from "../../utils/logger";

const NOT_SERVING_MESSAGE =
  "We are not serving in this area. Please select a nearby serviceable location.";

type Props = {
  visible: boolean;
  onClose: () => void;
  onConfirm: (point: GeoPoint) => void;
  /** Used only to validate serviceability against the right provider pool. */
  providerType?: NearbyProviderFilter;
};

export default function LocationPickerModal({ visible, onClose, onConfirm, providerType = "doctor" }: Props) {
  const layout = useResponsive();
  const [query, setQuery] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  const placeOptions = filterLocationPresets(query);

  const validateAndConfirm = async (point: GeoPoint) => {
    setChecking(true);
    setError("");
    logger.info("booking", `Doctor-profile location check: ${point.label}`, {
      lat: point.lat,
      lng: point.lng,
    });
    try {
      const res = await fetchProvidersByArea({
        location: point.label,
        lat: point.lat,
        lng: point.lng,
        providerType,
      });
      if (!res.area_recognized) {
        logger.warn("booking", `Location not serviceable: ${point.label}`);
        setError(NOT_SERVING_MESSAGE);
        return;
      }
      onConfirm(point);
      setQuery("");
    } catch (e: any) {
      logger.error("booking", `Serviceability check failed: ${e?.message ?? e}`);
      setError("Unable to verify this location right now. Please try again.");
    } finally {
      setChecking(false);
    }
  };

  const onUseCurrentLocation = async () => {
    setChecking(true);
    setError("");
    const result = await requestCurrentLocation();
    if (!result.ok) {
      setChecking(false);
      setError(result.message);
      return;
    }
    await validateAndConfirm(result.point);
  };

  const onSubmitQuery = async () => {
    const text = query.trim();
    if (!text) return;
    await validateAndConfirm({ label: text });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, layout.isMdUp && styles.overlayCentered]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.card, layout.isMdUp && styles.cardDesktop]}>
          <View style={styles.header}>
            <Text variant="titleMedium" style={styles.title}>
              Set your location
            </Text>
            <IconButton icon="close" size={20} onPress={onClose} accessibilityLabel="Close" />
          </View>
          <Text style={styles.subtitle}>
            We use this to check if this doctor serves your area.
          </Text>

          {!!error && <Text style={styles.errorText}>{error}</Text>}

          <Searchbar
            placeholder="City, area, or pin code"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={onSubmitQuery}
            style={styles.search}
          />
          {query.trim().length > 0 && (
            <Button mode="contained" onPress={onSubmitQuery} loading={checking} disabled={checking} style={{ marginBottom: 10 }}>
              Use this location
            </Button>
          )}
          <Button mode="outlined" onPress={onUseCurrentLocation} disabled={checking} style={{ marginBottom: 10 }}>
            Use my current location
          </Button>

          {checking && (
            <View style={styles.checkingRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.checkingText}>Checking availability…</Text>
            </View>
          )}

          <FlatList
            data={placeOptions}
            keyExtractor={(item) => item.label}
            style={styles.list}
            renderItem={({ item }) => (
              <Pressable style={styles.placeRow} onPress={() => validateAndConfirm(item)}>
                <MaterialCommunityIcons name="map-marker" size={18} color={colors.primary} />
                <Text style={styles.placeLabel}>{item.label}</Text>
              </Pressable>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  card: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "80%",
    padding: 16,
  },
  cardDesktop: {
    width: "100%",
    maxWidth: 440,
    maxHeight: "80%",
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 24px 60px rgba(15,23,42,0.25)" } as object) : {}),
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontWeight: "700", color: colors.text },
  subtitle: { color: colors.textMuted, marginBottom: 10, fontSize: 13 },
  errorText: { color: colors.danger, fontWeight: "500", marginBottom: 8, fontSize: 13 },
  search: { marginBottom: 10, borderRadius: radii.md, backgroundColor: colors.card },
  checkingRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  checkingText: { color: colors.textMuted, fontSize: 13 },
  list: { flexGrow: 0 },
  placeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  placeLabel: { color: colors.text, fontSize: 14, flex: 1 },
});
