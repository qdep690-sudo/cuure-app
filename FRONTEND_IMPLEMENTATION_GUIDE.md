# Frontend Service Areas Implementation Guide

## Overview
Replace radius-based provider search with service-area-based matching. Backend endpoints are ready:
- `GET /api/providers/service-areas` - list all areas
- `GET /api/providers/by-area?location=...&lat=...&lng=...&provider_type=all|doctor|nurse` - find providers by area

## 1. Update API Services (`frontend/src/services/nearbyProvidersApi.ts`)

Add these functions:

```typescript
export type ServiceArea = {
  id: string;
  label: string;
  lat: number;
  lng: number;
};

export type ProvidersByAreaResponse = {
  area_recognized: boolean;
  matched_area: string | null;
  matched_area_label: string | null;
  providers: NearbyProvider[];
  count: number;
};

export async function fetchServiceAreas(): Promise<ServiceArea[]> {
  const url = `${API_BASE_URL}/providers/service-areas`;
  logger.info("nearby", `→ GET service areas`);
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : "Failed to fetch service areas";
    throw new Error(detail);
  }
  return (body.service_areas as ServiceArea[]) || [];
}

export async function fetchProvidersByArea(params: {
  location?: string;
  lat?: number;
  lng?: number;
  providerType?: NearbyProviderFilter;
}): Promise<ProvidersByAreaResponse> {
  const qs = new URLSearchParams();
  if (params.location) qs.append("location", params.location);
  if (params.lat !== undefined) qs.append("lat", String(params.lat));
  if (params.lng !== undefined) qs.append("lng", String(params.lng));
  if (params.providerType) qs.append("provider_type", params.providerType);
  
  const url = `${API_BASE_URL}/providers/by-area?${qs.toString()}`;
  logger.info("nearby", `→ GET ${url}`);
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : "Failed to find providers by area";
    throw new Error(detail);
  }
  return body as ProvidersByAreaResponse;
}
```

Keep `checkServiceability` and `fetchNearbyProviders` exported but unused.

## 2. Create ServiceAreaMultiSelect Component

Create `frontend/src/components/common/ServiceAreaMultiSelect.tsx`:

```typescript
import React, { useEffect, useState } from "react";
import { View, Pressable, StyleSheet, FlatList } from "react-native";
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

export default function ServiceAreaMultiSelect({
  selected,
  onSelect,
  disabled = false,
}: ServiceAreaMultiSelectProps) {
  const [areas, setAreas] = useState<ServiceArea[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAreas();
  }, []);

  const loadAreas = async () => {
    try {
      const fetched = await fetchServiceAreas();
      setAreas(fetched);
    } catch (e) {
      logger.error("ServiceAreaMultiSelect", `Failed to load areas: ${e}`);
      // Fallback to hardcoded list
      setAreas([
        { id: "mysuru-city-center", label: "Mysuru City Center", lat: 12.2958, lng: 76.6394 },
        { id: "vijayanagar", label: "Vijayanagar", lat: 12.3016, lng: 76.6421 },
        { id: "dattagalli", label: "Dattagalli", lat: 12.2900, lng: 76.6300 },
        { id: "bogadi", label: "Bogadi", lat: 12.2600, lng: 76.6100 },
        // Add remaining 11 areas from frontend/src/utils/location.ts LOCATION_PRESETS
      ]);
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
    return <Text>Loading service areas...</Text>;
  }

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
            <View style={[styles.checkbox, selected.includes(item.id) && styles.checkedBox]}>
              {selected.includes(item.id) && (
                <MaterialCommunityIcons name="check" size={16} color={colors.white} />
              )}
            </View>
            <Text style={styles.label}>{item.label}</Text>
          </Pressable>
        )}
      />
      {selected.length > 0 && (
        <Text style={styles.summary}>
          Selected: {selected.map((id) => areas.find((a) => a.id === id)?.label || id).join(", ")}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 8 },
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
  label: { color: colors.text, flex: 1 },
  summary: { marginTop: 12, color: colors.textMuted, fontSize: 12, fontStyle: "italic" },
});
```

## 3. Update DoctorVerificationScreen

In `frontend/src/screens/DoctorVerificationScreen.tsx`:

- Import `ServiceAreaMultiSelect` and `JSON`
- Add state: `const [selectedAreas, setSelectedAreas] = useState<string[]>(profile?.service_areas || [])`
- Add the component before the submit button:
  ```jsx
  <Text style={styles.fieldLabel}>Select Service Areas</Text>
  <ServiceAreaMultiSelect selected={selectedAreas} onSelect={setSelectedAreas} />
  {selectedAreas.length === 0 && submitted && <Text style={styles.error}>Please select at least one service area.</Text>}
  ```
- In `onSubmit`, validate and pass to API:
  ```typescript
  if (selectedAreas.length === 0) {
    setError("Please select at least one service area.");
    return;
  }
  applyProfile(
    await submitDoctorVerification(accessToken, {
      name: name.trim(),
      email: email.trim(),
      licenseNumber: licenseNumber.trim(),
      file,
      service_areas: selectedAreas,  // NEW
    })
  );
  ```
- Update `submitDoctorVerification` in `providerApi.ts` to include service areas:
  ```typescript
  form.append("service_areas", JSON.stringify(data.service_areas));
  ```
- Update `DoctorVerificationProfile` type to include `service_areas: string[]`

## 4. Update NurseVerificationScreen

In `frontend/src/screens/NurseVerificationScreen.tsx`:

- After role selection, add:
  ```jsx
  <Text style={styles.sectionTitle}>Service Areas</Text>
  <ServiceAreaMultiSelect selected={selectedAreas} onSelect={setSelectedAreas} />
  ```
- In `onSubmit`, call the profile update instead of a mock:
  ```typescript
  if (!showSuccessMessage) {
    await updateCareProfile(session.id, { 
      specialization: careRole, 
      service_areas: selectedAreas 
    }, accessToken);
  }
  ```

## 5. Update ProviderProfileScreen

In `frontend/src/screens/ProviderProfileScreen.tsx`:

- Add service area editing for both doctor and nurse edit modals
- Import and use `ServiceAreaMultiSelect`
- Pass to `updateDoctorProfile` or `updateCareProfile`

## 6. Update NearbyProvidersScreen

Key changes in `frontend/src/screens/NearbyProvidersScreen.tsx`:

```typescript
// Remove radius-based logic
- Remove RADIUS_OPTIONS, radiusKm state, radiusBar, onChangeRadius, "checking-service" phase
- Update phase to just: "locating" | "manual" | "results"

// Update location matching
const verifyLocationAndLoadProviders = useCallback(
  async (origin: GeoPoint, type: NearbyProviderFilter) => {
    setPhase("results");
    setError("");
    try {
      const res = await fetchProvidersByArea({
        location: origin.label,
        lat: origin.lat,
        lng: origin.lng,
        providerType: type,
      });
      
      if (!res.area_recognized) {
        setServiceabilityError("We couldn't match that to a supported Mysuru area. Choose one below or try a different search.");
        setPhase("manual");
        return;
      }
      
      setProviders(res.providers);
      setMatchedArea(res.matched_area_label);
    } catch (e: any) {
      setError(e?.message ?? "Could not load nearby providers");
      setProviders([]);
    } finally {
      setLoading(false);
    }
  },
  []
);

// Update empty state
const emptyState = (
  <View style={styles.empty}>
    <MaterialCommunityIcons name="map-search-outline" size={40} color={colors.gray} />
    <Text variant="titleMedium" style={{ marginTop: 12, fontWeight: "700" }}>
      {!point ? "Select a location" : "No providers in this area"}
    </Text>
    <Text style={[styles.muted, { textAlign: "center", marginTop: 6 }]}>
      {!point
        ? "Browse all doctors and nurses or try a different location."
        : "No providers are currently available in this area. Browse all or try another location."}
    </Text>
    {/* Remove "Expand radius" button */}
  </View>
);

// Update provider card display
// Replace distance-km-driven messaging with area label
// Show distance only when available (for sorting)
```

## 7. Update ConsultBanner

In `frontend/src/components/home/ConsultBanner.tsx`:

```typescript
// Change from:
// "Find doctors and nurses within 30 km of your location"
// To:
// "Find doctors and nurses serving your area"
```

## 8. Update providerApi.ts types

Add to `frontend/src/services/providerApi.ts`:

```typescript
export type DoctorVerificationProfile = {
  // ... existing fields ...
  service_areas: string[];
};

export type ProviderProfile = {
  // ... existing fields ...
  serviceAreas: string[];
};
```

## Testing Checklist

- [ ] Doctor verification: submit 0 areas (400), submit 1/many areas (success), edit areas later
- [ ] Nurse verification: select areas, verify persisted
- [ ] Patient: "Dattagalli" → providers serving that area
- [ ] Patient: "Vijaya Nagar" → normalizes to Vijayanagar
- [ ] Patient: unsupported city → "not supported" message
- [ ] Patient: area with no providers → "No providers in this area"
- [ ] Check backend logs for `[LOCATION]` / `[SERVICEABILITY]` / `[PROVIDERS]` markers
- [ ] No patient PII in logs
