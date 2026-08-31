import React, { useMemo, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  CARE_LOCATIONS,
  CARE_NEED_OPTIONS,
  CARE_PACKAGES,
  SUGGESTED_BY_LOCATION,
  estimatePackageFee,
  type CareLocation,
  type CarePackage,
} from "../data/careOptions";
import { colors, radii } from "../styles/colors";

type LocationPickerProps = {
  value: CareLocation;
  onChange: (value: CareLocation) => void;
};

export function CareLocationPicker({ value, onChange }: LocationPickerProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>Where do you need care?</Text>
      <View style={styles.locationRow}>
        {CARE_LOCATIONS.map((loc) => {
          const active = value === loc.id;
          return (
            <TouchableOpacity
              key={loc.id}
              activeOpacity={0.85}
              onPress={() => onChange(loc.id)}
              style={[styles.locationCard, active && styles.locationCardActive]}
            >
              <View
                style={[
                  styles.locIcon,
                  { backgroundColor: active ? "rgba(255,255,255,0.18)" : colors.primarySoft },
                ]}
              >
                <MaterialCommunityIcons
                  name={loc.icon as any}
                  size={22}
                  color={active ? colors.onDark : colors.primary}
                />
              </View>
              <Text style={[styles.locTitle, active && styles.locTitleActive]}>
                {loc.label}
              </Text>
              <Text style={[styles.locHint, active && styles.locHintActive]}>
                {loc.hint}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

type PackagePickerProps = {
  value: CarePackage;
  onChange: (value: CarePackage) => void;
  baseFee?: number;
  compact?: boolean;
};

export function CarePackagePicker({
  value,
  onChange,
  baseFee = 0,
  compact = false,
}: PackagePickerProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>Care package</Text>
      <Text style={styles.sectionHint}>
        Single visit, weekly, monthly, or lifetime
      </Text>
      <View style={compact ? styles.packageRow : styles.packageList}>
        {CARE_PACKAGES.map((pkg) => {
          const active = value === pkg.id;
          const total = baseFee ? estimatePackageFee(baseFee, pkg.id) : 0;
          if (compact) {
            return (
              <TouchableOpacity
                key={pkg.id}
                activeOpacity={0.85}
                onPress={() => onChange(pkg.id)}
                style={[styles.packageChip, active && styles.packageChipActive]}
              >
                <MaterialCommunityIcons
                  name={pkg.icon as any}
                  size={16}
                  color={active ? colors.onDark : colors.primary}
                />
                <Text
                  style={[styles.packageChipText, active && styles.packageChipTextActive]}
                  numberOfLines={1}
                >
                  {pkg.id === "Single visit" ? "Single" : pkg.id}
                </Text>
              </TouchableOpacity>
            );
          }
          return (
            <TouchableOpacity
              key={pkg.id}
              activeOpacity={0.85}
              onPress={() => onChange(pkg.id)}
              style={[styles.packageCard, active && styles.packageCardActive]}
            >
              <View
                style={[
                  styles.pkgIcon,
                  { backgroundColor: active ? colors.primary : colors.primarySoft },
                ]}
              >
                <MaterialCommunityIcons
                  name={pkg.icon as any}
                  size={20}
                  color={active ? colors.onDark : colors.primary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.pkgTitleRow}>
                  <Text style={[styles.pkgTitle, active && { color: colors.primary }]}>
                    {pkg.label}
                  </Text>
                  {!!pkg.badge && (
                    <View style={[styles.badge, active && styles.badgeActive]}>
                      <Text
                        style={{
                          color: active ? colors.onDark : colors.primary,
                          fontWeight: "700",
                          fontSize: 10,
                        }}
                      >
                        {pkg.badge}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={styles.locHint}>{pkg.hint}</Text>
              </View>
              <View style={styles.pkgPriceCol}>
                <Text
                  style={{
                    fontWeight: "700",
                    fontSize: 14,
                    color: active ? colors.primary : colors.text,
                  }}
                >
                  {total ? `₹${total}` : "—"}
                </Text>
                {pkg.feeMultiplier > 1 && (
                  <Text style={styles.locHint}>est.</Text>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

type NeedsPickerProps = {
  location: CareLocation;
  selected: string[];
  onChange: (ids: string[]) => void;
  onSelect?: () => void;
  onExpand?: () => void;
};

const NEEDS_COLLAPSED_COUNT = 4;

export function CareNeedsPicker({
  location,
  selected,
  onChange,
  onSelect,
  onExpand,
}: NeedsPickerProps) {
  const [showAll, setShowAll] = useState(false);

  // Suggested needs for the chosen place of care come first, then everything else.
  const ordered = useMemo(() => {
    const suggestedIds = SUGGESTED_BY_LOCATION[location];
    const suggested = CARE_NEED_OPTIONS.filter((o) => suggestedIds.includes(o.id));
    const rest = CARE_NEED_OPTIONS.filter((o) => !suggestedIds.includes(o.id));
    return [...suggested, ...rest];
  }, [location]);

  const visible = showAll
    ? ordered
    : ordered.filter(
        (opt, index) => index < NEEDS_COLLAPSED_COUNT || selected.includes(opt.id)
      );
  const hiddenCount = ordered.length - visible.length;

  const toggle = (id: string) => {
    if (selected.includes(id)) onChange(selected.filter((x) => x !== id));
    else {
      onChange([...selected, id]);
      onSelect?.();
    }
  };

  const renderChip = (opt: (typeof CARE_NEED_OPTIONS)[number]) => {
    const active = selected.includes(opt.id);
    return (
      <Pressable
        key={opt.id}
        onPress={() => toggle(opt.id)}
        style={[styles.needChip, active && styles.needChipActive]}
      >
        <MaterialCommunityIcons
          name={opt.icon as any}
          size={16}
          color={active ? colors.onDark : colors.primary}
        />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text
            style={{
              color: active ? colors.onDark : colors.text,
              fontWeight: "700",
              fontSize: 14,
            }}
          >
            {opt.label}
          </Text>
          <Text
            style={{
              color: active ? "rgba(255,255,255,0.75)" : colors.textMuted,
              fontSize: 12,
              marginTop: 2,
            }}
          >
            {opt.hint}
          </Text>
        </View>
        {active && <MaterialCommunityIcons name="check" size={16} color={colors.onDark} />}
      </Pressable>
    );
  };

  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>What type of care is required?</Text>
      <Text style={styles.sectionHint}>
        Suggested for {location.toLowerCase()} — tap to select one or more
      </Text>

      <View style={styles.needList}>{visible.map(renderChip)}</View>

      {(showAll || hiddenCount > 0) && (
        <TouchableOpacity
          activeOpacity={0.85}
          accessibilityRole="button"
          onPress={() => {
            setShowAll((prev) => !prev);
            if (!showAll) onExpand?.();
          }}
          style={styles.moreBtn}
        >
          <MaterialCommunityIcons
            name={showAll ? "chevron-up" : "plus"}
            size={16}
            color={colors.primary}
          />
          <Text style={styles.moreBtnText}>
            {showAll ? "Show less" : `More care types (${hiddenCount})`}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginHorizontal: 16,
    marginTop: 12,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginBottom: 8,
    marginLeft: 2,
    fontSize: 12,
  },
  sectionHint: {
    color: colors.textMuted,
    marginBottom: 10,
    marginLeft: 2,
    fontSize: 13,
  },
  locationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  locationCard: {
    width: "48%",
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    minHeight: 118,
  },
  locationCardActive: {
    borderColor: colors.secondary,
    backgroundColor: colors.secondary,
  },
  locIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  locTitle: {
    fontWeight: "700",
    color: colors.text,
    fontSize: 15,
  },
  locTitleActive: {
    color: colors.onDark,
  },
  locHint: {
    color: colors.textMuted,
    marginTop: 4,
    fontSize: 12,
  },
  locHintActive: {
    color: colors.onDarkMuted,
  },
  needList: {
    marginBottom: 4,
  },
  moreBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
    marginTop: 2,
  },
  moreBtnText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 13,
  },
  needChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radii.md,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginBottom: 8,
  },
  needChipActive: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  packageList: {
    marginBottom: 4,
  },
  packageRow: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  packageChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginBottom: 8,
    marginRight: 8,
    width: "47%",
  },
  packageChipActive: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  packageChipText: {
    marginLeft: 6,
    fontWeight: "700",
    color: colors.text,
    fontSize: 13,
  },
  packageChipTextActive: {
    color: colors.onDark,
  },
  packageCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginBottom: 8,
  },
  packageCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  pkgIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  pkgTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
  },
  pkgTitle: {
    fontWeight: "700",
    color: colors.text,
    fontSize: 14,
    marginRight: 6,
  },
  badge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeActive: {
    backgroundColor: colors.primary,
  },
  pkgPriceCol: {
    alignItems: "flex-end",
    minWidth: 56,
    marginLeft: 8,
  },
});
