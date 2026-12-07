import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { privacyApi } from "../services/api";
import { useSession } from "../context/SessionContext";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";

type NoticePurpose = {
  id: string;
  required: boolean;
  description: string;
};

type Notice = {
  version: string;
  purposes: NoticePurpose[];
  retention: string;
  privacy_contact: string;
};

const ESSENTIAL_PURPOSES = ["account", "healthcare", "provider_sharing"];

/**
 * DPDP privacy onboarding shown when the backend flags the patient account as
 * requiring consent setup (login still succeeds; patient services stay gated
 * server-side until the essential consents below are granted).
 */
const PrivacyOnboardingScreen = () => {
  const { session, completePrivacyOnboarding, switchAccount } = useSession();
  const layout = useResponsive();

  const [notice, setNotice] = useState<Notice | null>(null);
  const [granted, setGranted] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState("");

  const accessToken = session?.role === "patient" ? session.accessToken : "";
  const patientName = session?.role === "patient" ? session.name : "";

  useEffect(() => {
    let cancelled = false;

    privacyApi
      .notice()
      .then((body: Notice) => {
        if (cancelled) return;
        setNotice(body);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const purposes = useMemo(() => notice?.purposes ?? [], [notice]);

  const essentialsGranted = ESSENTIAL_PURPOSES.every((id) => granted[id]);

  const toggle = (id: string) => {
    setError("");
    setGranted((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const onSubmit = async () => {
    setError("");

    if (!notice) {
      setError("The privacy notice could not be loaded. Please try again.");
      return;
    }
    if (!essentialsGranted) {
      setError(
        "Account, healthcare, and provider-sharing consents are required to use Cuure Health services."
      );
      return;
    }

    setLoading(true);
    try {
      const selected = purposes.filter((purpose) => granted[purpose.id]);
      for (const purpose of selected) {
        await privacyApi.updateConsent(
          accessToken,
          purpose.id,
          notice.version,
          true
        );
      }
      completePrivacyOnboarding();
    } catch (e: any) {
      setError(e?.message ?? "Could not save your consent choices");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { maxWidth: layout.formMaxWidth, paddingHorizontal: layout.pad },
          ]}
        >
          <View style={styles.hero}>
            <View style={styles.heroGlow} />
            <Text style={styles.brand}>Cuure</Text>
            <Text style={styles.heroTitle}>Privacy & consent setup</Text>
            <Text style={styles.heroSub}>
              {patientName ? `Welcome, ${patientName}. ` : ""}
              One quick step before you start booking — review how Cuure Health
              uses your information under the Digital Personal Data Protection Act.
            </Text>
          </View>

          {loadFailed && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Privacy notice unavailable</Text>
              <Text style={styles.body}>
                We could not load the privacy notice. Check your connection and
                try again. Your account is safe — you can also sign out and
                return later.
              </Text>
              <Pressable
                style={styles.secondaryBtn}
                onPress={() => {
                  setLoadFailed(false);
                  privacyApi
                    .notice()
                    .then(setNotice)
                    .catch(() => setLoadFailed(true));
                }}
              >
                <Text style={styles.secondaryBtnText}>Retry</Text>
              </Pressable>
            </View>
          )}

          {!loadFailed && !notice && (
            <View style={styles.loadingRow}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.loadingText}>Loading privacy notice…</Text>
            </View>
          )}

          {!loadFailed && notice && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Privacy notice — version {notice.version}
              </Text>
              <Text style={styles.body}>{notice.retention}</Text>

              {purposes.map((purpose) => {
                const checked = granted[purpose.id] === true;
                return (
                  <Pressable
                    key={purpose.id}
                    style={styles.consentRow}
                    onPress={() => toggle(purpose.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                  >
                    <MaterialCommunityIcons
                      name={checked ? "checkbox-marked" : "checkbox-blank-outline"}
                      size={22}
                      color={checked ? colors.primary : colors.gray}
                    />
                    <View style={styles.consentTextBlock}>
                      <Text style={styles.consentTitle}>
                        {purposeLabel(purpose.id)}
                        {purpose.required ? " (required)" : " (optional)"}
                      </Text>
                      <Text style={styles.consentDescription}>
                        {purpose.description}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}

              {!!error && <Text style={styles.error}>{error}</Text>}

              <Pressable
                disabled={loading}
                style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
                onPress={onSubmit}
              >
                {loading ? (
                  <ActivityIndicator color={colors.onDark} />
                ) : (
                  <Text style={styles.submitText}>
                    {essentialsGranted ? "Agree & continue" : "Agree to required consents"}
                  </Text>
                )}
              </Pressable>

              <Pressable style={styles.signOutRow} onPress={switchAccount}>
                <Text style={styles.signOutText}>Sign out</Text>
              </Pressable>

              <Text style={styles.contactText}>
                Privacy questions? Contact {notice.privacy_contact}
              </Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const purposeLabel = (id: string) => {
  switch (id) {
    case "account":
      return "Account management";
    case "healthcare":
      return "Healthcare services";
    case "provider_sharing":
      return "Sharing with assigned providers";
    case "marketing":
      return "Marketing updates";
    case "promotional_notifications":
      return "Promotional notifications";
    default:
      return id;
  }
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scrollContent: {
    width: "100%",
    alignSelf: "center",
    paddingBottom: 48,
    flexGrow: 1,
  },
  hero: {
    marginTop: 12,
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 24,
    overflow: "hidden",
  },
  heroGlow: {
    position: "absolute",
    right: -40,
    top: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.glow,
  },
  brand: {
    color: colors.primaryMuted,
    fontWeight: "800",
    letterSpacing: 1,
    fontSize: 13,
    marginBottom: 10,
  },
  heroTitle: {
    color: colors.onDark,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  heroSub: {
    color: colors.onDarkMuted,
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
  },
  card: {
    marginTop: 12,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 8,
  },
  body: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 19,
    marginBottom: 12,
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  consentTextBlock: { flex: 1 },
  consentTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  consentDescription: {
    marginTop: 2,
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 17,
  },
  error: { color: colors.danger, marginTop: 10, fontSize: 13 },
  submitBtn: {
    marginTop: 16,
    borderRadius: radii.md,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    paddingVertical: 13,
  },
  submitBtnDisabled: { opacity: 0.45 },
  submitText: {
    color: colors.onDark,
    fontWeight: "800",
    fontSize: 14,
  },
  signOutRow: {
    marginTop: 12,
    alignItems: "center",
    minHeight: 44,
    justifyContent: "center",
  },
  signOutText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 13,
  },
  contactText: {
    marginTop: 10,
    color: colors.gray,
    fontSize: 11,
    textAlign: "center",
  },
  loadingRow: {
    marginTop: 24,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: { color: colors.textMuted, fontSize: 13 },
  secondaryBtn: {
    marginTop: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
  },
  secondaryBtnText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 13,
  },
});

export default PrivacyOnboardingScreen;
