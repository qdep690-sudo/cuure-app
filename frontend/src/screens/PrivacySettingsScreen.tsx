import React, { useCallback, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { Button, Card, Checkbox, Divider, Text, TextInput } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import { useSession } from "../context/SessionContext";
import { privacyApi, type Consent, type PrivacyRequest } from "../services/api";
import { colors } from "../styles/colors";

const PURPOSE_LABELS: Record<string, string> = {
  marketing: "Marketing communications",
  promotional_notifications: "Promotional notifications",
};

export default function PrivacySettingsScreen() {
  const { session } = useSession();
  const token = session?.role === "patient" ? session.accessToken : "";
  const [consents, setConsents] = useState<Consent[]>([]);
  const [requests, setRequests] = useState<PrivacyRequest[]>([]);
  const [correction, setCorrection] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    const [consentRows, requestRows] = await Promise.all([
      privacyApi.consents(token),
      privacyApi.requests(token),
    ]);
    setConsents(consentRows);
    setRequests(requestRows);
  }, [token]);

  useFocusEffect(useCallback(() => {
    load().catch(() => undefined);
  }, [load]));

  const latest = (purpose: string) => consents.find((row) => row.purpose === purpose);
  const updateOptional = async (purpose: string, granted: boolean) => {
    try {
      const notice = await privacyApi.notice();
      await privacyApi.updateConsent(token, purpose, notice.version, granted);
      await load();
    } catch (error) {
      Alert.alert("Could not update consent", error instanceof Error ? error.message : "Please try again.");
    }
  };
  const request = async (type: PrivacyRequest["request_type"], description = "", requestedChanges = "") => {
    try {
      await privacyApi.createRequest(token, type, description, requestedChanges);
      await load();
      Alert.alert("Request submitted", "You can track its status in this screen.");
    } catch (error) {
      Alert.alert("Could not submit request", error instanceof Error ? error.message : "Please try again.");
    }
  };

  if (!token) return <View style={styles.center}><Text>Please sign in to manage privacy settings.</Text></View>;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text variant="headlineSmall" style={styles.title}>Privacy & Data Settings</Text>
      <Text style={styles.subtitle}>Manage your information, choices, and privacy rights.</Text>

      <Card style={styles.card}>
        <Card.Title title="Privacy notice" subtitle="Version 2026-01" />
        <Card.Content>
          <Text>We use your information to provide healthcare services, coordinate assigned care, keep records safe, and meet legal obligations. Optional marketing is separate and never required for care.</Text>
          <Button onPress={() => privacyApi.notice().then((notice) => Alert.alert("Privacy policy", `${notice.retention}\n\nContact: ${notice.privacy_contact}`))}>View privacy policy</Button>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Title title="Consent preferences" />
        <Card.Content>
          {(["marketing", "promotional_notifications"] as const).map((purpose) => {
            const granted = latest(purpose)?.granted ?? false;
            return (
              <Checkbox.Item
                key={purpose}
                label={PURPOSE_LABELS[purpose]}
                status={granted ? "checked" : "unchecked"}
                onPress={() => updateOptional(purpose, !granted)}
                position="leading"
              />
            );
          })}
          <Text variant="bodySmall" style={styles.muted}>Essential healthcare processing is handled separately and cannot be withdrawn without affecting service delivery.</Text>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Title title="Your privacy rights" />
        <Card.Content>
          <Button mode="outlined" onPress={() => request("access", "Please provide my personal data and processing information.")}>Request my personal data</Button>
          <TextInput label="Correction details (optional)" value={correction} onChangeText={setCorrection} mode="outlined" style={styles.input} />
          <Button mode="outlined" onPress={() => request("correction", "Please correct my personal information.", correction)}>Request data correction</Button>
          <Button textColor={colors.danger} onPress={() => request("deletion", "I request deletion of eligible personal data after retention review.")}>Request account deletion</Button>
          <Button onPress={() => Alert.alert("Privacy support", "Contact privacy@cuurehealth.com for privacy questions.")}>Contact privacy support</Button>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Title title="Request history" />
        <Card.Content>
          {requests.length === 0 ? <Text style={styles.muted}>No privacy requests yet.</Text> : requests.map((item) => (
            <View key={item.id} style={styles.request}>
              <Text variant="titleSmall">{item.request_type.toUpperCase()} · {item.status}</Text>
              <Text variant="bodySmall">{new Date(item.created_at).toLocaleString()}</Text>
              {item.retention_summary ? <Text variant="bodySmall">{item.retention_summary}</Text> : null}
              <Divider style={styles.divider} />
            </View>
          ))}
        </Card.Content>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 18, paddingBottom: 120, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  title: { color: colors.text, fontWeight: "700" },
  subtitle: { color: colors.textMuted, marginTop: 6, marginBottom: 14 },
  card: { marginBottom: 14, backgroundColor: colors.white },
  input: { marginVertical: 10 },
  muted: { color: colors.textMuted },
  request: { gap: 4, paddingVertical: 8 },
  divider: { marginTop: 8 },
});
