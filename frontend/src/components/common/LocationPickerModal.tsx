import React, { useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Button, IconButton, Text } from "react-native-paper";
import type { NearbyProviderFilter } from "../../services/nearbyProvidersApi";
import {
  checkLocationServiceability,
  requestCurrentLocation,
  type GeoPoint,
} from "../../utils/location";
import GoogleLocationSearch from "./GoogleLocationSearch";
import { colors, radii } from "../../styles/colors";
import { useResponsive } from "../../styles/responsive";

type Props = {
  visible: boolean;
  onClose: () => void;
  onConfirm: (point: GeoPoint) => void;
  /** Kept for API compatibility; serviceability is location-only and ignores provider type. */
  providerType?: NearbyProviderFilter;
};

export default function LocationPickerModal({ visible, onClose, onConfirm }: Props) {
  const layout = useResponsive();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [searchKey, setSearchKey] = useState(0);
  const requestIdRef = useRef(0);

  const validateAndConfirm = async (point: GeoPoint) => {
    const requestId = ++requestIdRef.current;
    setChecking(true);
    setError("");
    const outcome = await checkLocationServiceability(point);
    if (requestId !== requestIdRef.current) return;
    setChecking(false);
    if (outcome.status !== "serviceable") {
      setError(outcome.message);
      return;
    }
    setSearchKey((k) => k + 1); // reset the search field for next time
    onConfirm(point);
  };

  const onUseCurrentLocation = async () => {
    const requestId = ++requestIdRef.current;
    setChecking(true);
    setError("");
    const result = await requestCurrentLocation();
    if (requestId !== requestIdRef.current) return;
    if (!result.ok) {
      setChecking(false);
      setError(result.message);
      return;
    }
    await validateAndConfirm(result.point);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.overlay, layout.isSmUp && styles.overlayCentered]}
        behavior={Platform.OS === "ios" ? "padding" : Platform.OS === "android" ? "height" : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.card, layout.isSmUp && styles.cardDesktop]}>
          <View style={styles.header}>
            <Text variant="titleMedium" style={styles.title}>
              Set your location
            </Text>
            <IconButton icon="close" size={20} onPress={onClose} accessibilityLabel="Close" />
          </View>
          <Text style={styles.subtitle}>
            We use this to check if Cuure serves your area.
          </Text>

          <ScrollView keyboardShouldPersistTaps="handled" style={styles.body}>
            {!!error && <Text style={styles.errorText}>{error}</Text>}

            <GoogleLocationSearch
              key={searchKey}
              onPick={validateAndConfirm}
              onQueryChange={() => error && setError("")}
              disabled={checking}
              style={styles.search}
              searchStyle={styles.searchBar}
            />
            <Button
              mode="outlined"
              icon="crosshairs-gps"
              onPress={onUseCurrentLocation}
              disabled={checking}
              style={{ marginBottom: 10 }}
            >
              Use my current location
            </Button>

            {checking && (
              <View style={styles.checkingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.checkingText}>Checking if we serve this area…</Text>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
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
  body: { flexGrow: 0 },
  search: { marginBottom: 10 },
  searchBar: { backgroundColor: colors.card },
  checkingRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  checkingText: { color: colors.textMuted, fontSize: 13 },
});
