import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Button } from "react-native-paper";
import CustomTimeSlotPicker from "../CustomTimeSlotPicker";
import { colors, radii } from "../../styles/colors";
import { validateTimeRange } from "../../utils/timeRange";

type Props = {
  /** Fixed preset range — shown read-only with a single "Add" action. */
  preset?: { label: string; from: string; to: string };
  /** Custom range — shows From/To pickers instead. Ignored when `preset` is set. */
  custom?: boolean;
  busy?: boolean;
  onAdd: (from: string, to: string) => void;
};

export default function RangeConfigCard({ preset, custom, busy, onAdd }: Props) {
  const [from, setFrom] = useState<string | null>(preset?.from ?? null);
  const [to, setTo] = useState<string | null>(preset?.to ?? null);
  const [error, setError] = useState("");

  useEffect(() => {
    setFrom(preset?.from ?? null);
    setTo(preset?.to ?? null);
    setError("");
  }, [preset?.from, preset?.to]);

  const canAdd = !!from && !!to && validateTimeRange(from, to).ok;

  const handleAdd = () => {
    if (!from || !to) {
      setError("Pick both a start and end time.");
      return;
    }
    const check = validateTimeRange(from, to);
    if (!check.ok) {
      setError(check.message ?? "Invalid range.");
      return;
    }
    setError("");
    onAdd(from, to);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{preset ? preset.label : "Custom Time Range"}</Text>

      {custom && !preset ? (
        <>
          <Text style={styles.fieldLabel}>From</Text>
          <CustomTimeSlotPicker onApply={setFrom} disabled={busy} />
          <Text style={styles.fieldLabel}>To</Text>
          <CustomTimeSlotPicker onApply={setTo} disabled={busy} />
        </>
      ) : null}

      {from && to ? (
        <Text style={styles.rangeText}>
          {from} → {to}
        </Text>
      ) : null}

      {!!error && <Text style={styles.errorText}>{error}</Text>}

      <Button
        mode="contained"
        buttonColor={colors.secondary}
        textColor={colors.onDark}
        style={styles.addBtn}
        disabled={!canAdd || busy}
        onPress={handleAdd}
      >
        {busy ? <ActivityIndicator size="small" color={colors.onDark} /> : "Add"}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 10,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 6,
  },
  title: { fontSize: 14, fontWeight: "700", color: colors.text },
  fieldLabel: { fontSize: 12, fontWeight: "700", color: colors.textMuted, marginTop: 6 },
  rangeText: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 4 },
  errorText: { color: colors.danger, fontSize: 12, fontWeight: "600" },
  addBtn: { marginTop: 10, borderRadius: radii.md },
});
