import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import PrescriptionsReportsTimeline, {
  type TimelineEntry,
} from "../components/prescriptions/PrescriptionsReportsTimeline";
import StateMessage from "../components/common/StateMessage";
import { prescriptionApi, type Prescription } from "../services/api";
import { useSession } from "../context/SessionContext";
import { colors } from "../styles/colors";
import { useResponsive } from "../styles/responsive";

const toTimelineEntry = (p: Prescription): TimelineEntry => ({
  id: p.id.toString(),
  date: p.date,
  title: p.title,
  detail: p.detail,
  doctor: p.doctor_name,
  documents: p.documents ?? [],
});

export default function PrescriptionsReportsScreen() {
  const { session } = useSession();
  const layout = useResponsive();
  const [entries, setEntries] = useState<TimelineEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPrescriptions = async () => {
    setLoading(true);
    setError(null);
    try {
      const patientClaim =
        session?.role === "patient" && session.phone ? { phone: session.phone } : undefined;
      const data = await prescriptionApi.getAll(patientClaim);
      setEntries(data.map(toTimelineEntry));
    } catch (err: any) {
      setError(err.message ?? "Failed to fetch prescriptions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPrescriptions();
  }, [session?.role, session?.role === "patient" ? session.phone : ""]);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: layout.pad,
            maxWidth: layout.maxWidth,
            width: "100%",
            alignSelf: "center",
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, { fontSize: layout.titleSize }]}>Prescriptions & Reports</Text>
        <Text style={styles.subtitle}>Patient treatment timeline</Text>

        {loading ? (
          <StateMessage kind="loading" message="Loading timeline..." style={styles.state} />
        ) : error ? (
          <StateMessage kind="error" message={error} onRetry={fetchPrescriptions} retryLabel="Retry" style={styles.state} />
        ) : entries.length === 0 ? (
          <StateMessage
            kind="empty"
            icon="file-document-outline"
            message="No prescriptions or reports found."
            style={styles.state}
          />
        ) : (
          <PrescriptionsReportsTimeline entries={entries} />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: {
    paddingVertical: 16,
    paddingBottom: 120,
    flexGrow: 1,
  },
  title: { fontSize: 22, fontWeight: "700", color: colors.text, letterSpacing: -0.3 },
  subtitle: { marginTop: 6, fontSize: 14, color: colors.textMuted, marginBottom: 4 },
  state: { flex: 0, paddingTop: 48 },
});
