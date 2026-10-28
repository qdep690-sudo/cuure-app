import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Searchbar, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  autocompletePlaces,
  getPlaceDetails,
  GooglePlacesError,
  newPlacesSessionToken,
  type PlaceSuggestion,
} from "../../services/googlePlacesApi";
import { geoPointFromPlace, type GeoPoint } from "../../utils/location";
import { colors, radii } from "../../styles/colors";
import { logger } from "../../utils/logger";

const DEBOUNCE_MS = 300;

type Props = {
  /** Called with the resolved place (address + coordinates). Serviceability is the caller's job. */
  onPick: (point: GeoPoint) => void;
  /** Called whenever the user edits the query, e.g. to clear a previous error. */
  onQueryChange?: () => void;
  disabled?: boolean;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
  searchStyle?: StyleProp<ViewStyle>;
};

/** Google Places (New) autocomplete field with a compact suggestions card below it. */
export default function GoogleLocationSearch({
  onPick,
  onQueryChange,
  disabled,
  placeholder = "Search area, landmark, address or pincode",
  style,
  searchStyle,
}: Props) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searched, setSearched] = useState(false);

  const sessionRef = useRef(newPlacesSessionToken());
  const requestIdRef = useRef(0);
  const skipNextSearchRef = useRef(false);

  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    const text = query.trim();
    if (text.length < 2) {
      setSuggestions([]);
      setSearchError("");
      setSearched(false);
      setSearching(false);
      return;
    }
    const id = ++requestIdRef.current;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const results = await autocompletePlaces(text, sessionRef.current);
        if (id !== requestIdRef.current) return;
        setSuggestions(results);
        setSearchError("");
      } catch (e: any) {
        if (id !== requestIdRef.current) return;
        setSuggestions([]);
        setSearchError(
          e instanceof GooglePlacesError ? e.message : "Location search is unavailable right now."
        );
      } finally {
        if (id === requestIdRef.current) {
          setSearching(false);
          setSearched(true);
        }
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const selectSuggestion = async (s: PlaceSuggestion) => {
    requestIdRef.current++; // drop any in-flight autocomplete
    setResolving(true);
    setSearchError("");
    try {
      const place = await getPlaceDetails(s.placeId, sessionRef.current);
      const point = geoPointFromPlace(place, "google");
      skipNextSearchRef.current = true;
      setQuery(point.formattedAddress || point.label);
      setSuggestions([]);
      setSearched(false);
      onPick(point);
    } catch (e: any) {
      logger.error("GOOGLE_PLACES", `Place details failed: ${e?.message ?? e}`);
      setSearchError(
        e instanceof GooglePlacesError ? e.message : "Could not load this place. Please try again."
      );
    } finally {
      // A details call ends the billing session; start a fresh one for the next search.
      sessionRef.current = newPlacesSessionToken();
      setResolving(false);
    }
  };

  const onChangeText = (text: string) => {
    setQuery(text);
    onQueryChange?.();
  };

  const onSubmit = () => {
    if (suggestions.length > 0) {
      void selectSuggestion(suggestions[0]);
    } else if (query.trim().length >= 2 && !searching) {
      // Typed text alone has no coordinates; never guess — ask for a real result.
      setSearchError("We couldn't find that address. Pick a result from the list or use your current location.");
    }
  };

  const trimmed = query.trim();
  const showCard =
    trimmed.length >= 2 && (searching || resolving || !!searchError || suggestions.length > 0 || searched);

  return (
    <View style={style}>
      <Searchbar
        placeholder={placeholder}
        value={query}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        editable={!disabled && !resolving}
        loading={searching || resolving}
        style={[styles.search, searchStyle]}
        inputStyle={styles.searchInput}
        autoCorrect={false}
      />

      {showCard && (
        <View style={styles.dropdown}>
          {resolving ? (
            <View style={styles.stateRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.stateText}>Getting location details…</Text>
            </View>
          ) : searchError ? (
            <View style={styles.stateRow}>
              <MaterialCommunityIcons name="alert-circle-outline" size={18} color={colors.danger} />
              <Text style={[styles.stateText, { color: colors.danger }]}>{searchError}</Text>
            </View>
          ) : suggestions.length > 0 ? (
            <ScrollView
              style={styles.list}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
            >
              {suggestions.map((s, i) => (
                <Pressable
                  key={s.placeId}
                  onPress={() => selectSuggestion(s)}
                  disabled={disabled}
                  style={({ pressed, hovered }: any) => [
                    styles.row,
                    i === suggestions.length - 1 && styles.rowLast,
                    (pressed || hovered) && styles.rowActive,
                  ]}
                >
                  <MaterialCommunityIcons name="map-marker-outline" size={18} color={colors.primary} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.mainText} numberOfLines={1}>
                      {s.mainText}
                    </Text>
                    {!!s.secondaryText && (
                      <Text style={styles.secondaryText} numberOfLines={1}>
                        {s.secondaryText}
                      </Text>
                    )}
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          ) : searching ? (
            <View style={styles.stateRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.stateText}>Searching…</Text>
            </View>
          ) : (
            <View style={styles.stateRow}>
              <MaterialCommunityIcons name="map-search-outline" size={18} color={colors.gray} />
              <Text style={styles.stateText}>
                No matching places. Try a nearby landmark, area or pincode.
              </Text>
            </View>
          )}
          <Text style={styles.attribution}>Powered by Google</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { borderRadius: radii.md, backgroundColor: colors.white },
  searchInput: { fontSize: 15 },
  dropdown: {
    marginTop: 6,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? ({ boxShadow: "0 8px 24px rgba(15,23,42,0.08)" } as object)
      : { elevation: 3 }),
  },
  list: { maxHeight: 264 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowLast: { borderBottomWidth: 0 },
  rowActive: { backgroundColor: colors.primarySoft },
  mainText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  secondaryText: { color: colors.textMuted, fontSize: 12, marginTop: 1 },
  stateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  stateText: { color: colors.textMuted, fontSize: 13, flex: 1 },
  attribution: {
    fontSize: 10,
    color: colors.gray,
    textAlign: "right",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
