import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSession } from "../context/SessionContext";
import {
  getDoctorVerification,
  submitDoctorVerification,
  type DoctorVerificationProfile,
  type ProviderIdentity,
} from "../services/providerApi";
import ServiceAreaSelect from "../components/common/ServiceAreaSelect";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";

const LICENSE_MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"]);
const PENDING_MESSAGE =
  "Your verification is under review. You can access the doctor application after your credentials are approved.";

type PickedFile = { uri: string; name: string; type: string; size?: number };

const pickLicenseFile = async (): Promise<PickedFile | null> => {
  if (Platform.OS === "web" && typeof document !== "undefined") {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/jpeg,image/png,image/webp,application/pdf,.pdf,.jpg,.jpeg,.png,.webp";
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        resolve({
          uri: URL.createObjectURL(file),
          name: file.name,
          type: file.type || "application/octet-stream",
          size: file.size,
        });
      };
      input.click();
    });
  }

  try {
    const DocumentPicker = await import("expo-document-picker");
    const result = await DocumentPicker.getDocumentAsync({
      type: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.[0]) return null;
    const asset = result.assets[0];
    return {
      uri: asset.uri,
      name: asset.name || "license",
      type: asset.mimeType || "application/octet-stream",
      size: asset.size,
    };
  } catch {
    throw new Error("Document picker is not available on this device. Please upload from the web app.");
  }
};

export default function DoctorVerificationScreen() {
  const { session, enterAsProvider, switchAccount } = useSession();
  const layout = useResponsive();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState<DoctorVerificationProfile | null>(null);
  const [name, setName] = useState(session && session.role === "doctor" ? session.name : "");
  const [email, setEmail] = useState(session && session.role === "doctor" ? session.email : "");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [showSuccessMessage, setShowSuccessMessage] = useState(false);

  const accessToken = session && session.role === "doctor" ? session.accessToken : "";

  const applyProfile = (next: DoctorVerificationProfile) => {
    setProfile(next);
    setName(next.name || name);
    setEmail(next.email || email);
    setLicenseNumber(next.license_number || "");
    setSelectedAreas(next.service_areas || []);
    if (session && session.role === "doctor") {
      const identity: ProviderIdentity = {
        role: "doctor",
        id: session.id,
        name: next.name || session.name,
        email: next.email || session.email,
        title: session.title,
        access_token: session.accessToken,
        verification_status: next.verification_status,
        license_number: next.license_number,
        verification_rejection_reason: next.verification_rejection_reason,
      };
      enterAsProvider(identity);
    }
  };

  const loadStatus = async () => {
    if (!accessToken) return;
    setLoading(true);
    setError("");
    try {
      applyProfile(await getDoctorVerification(accessToken));
    } catch (e: any) {
      setError(e?.message ?? "Could not load verification status");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const onPickFile = async () => {
    setError("");
    try {
      const picked = await pickLicenseFile();
      if (!picked) return;
      if (picked.size && picked.size > LICENSE_MAX_BYTES) {
        setError("File too large (max 8MB).");
        return;
      }
      if (picked.type && !ALLOWED_TYPES.has(picked.type.toLowerCase())) {
        setError("Upload a JPG, PNG, WEBP, or PDF.");
        return;
      }
      setFile(picked);
    } catch (e: any) {
      setError(e?.message ?? "Could not open the file picker");
    }
  };

  const onSubmit = async () => {
    if (!file) {
      setError("Please upload a medical license / registration certificate.");
      return;
    }
    if (selectedAreas.length === 0) {
      setError("Please select at least one service area.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      applyProfile(
        await submitDoctorVerification(accessToken, {
          name: name.trim(),
          email: email.trim(),
          licenseNumber: licenseNumber.trim(),
          file,
          service_areas: selectedAreas,
        })
      );
      setFile(null);
      setShowSuccessMessage(true);
    } catch (e: any) {
      setError(e?.message ?? "Failed to submit verification");
    } finally {
      setSubmitting(false);
    }
  };

  const status = profile?.verification_status || "unsubmitted";
  const showForm = status === "unsubmitted" || status === "rejected";

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.scroll, { maxWidth: layout.formMaxWidth, paddingHorizontal: layout.pad }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.hero}>
            <Text style={styles.brand}>Cuure</Text>
            <Text style={styles.heroTitle}>Doctor Verification</Text>
            <Text style={styles.heroSub}>
              Google or email login only confirms your identity. Medical credentials must be reviewed before you can use the doctor app.
            </Text>
          </View>

          {loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
          ) : showSuccessMessage ? (
            <View style={styles.statusCard}>
              <MaterialCommunityIcons name="check-circle-outline" size={48} color={colors.primary} />
              <Text style={styles.statusTitle}>Verification submitted</Text>
              <Text style={styles.statusBody}>
                Your verification has been submitted successfully. Please wait while our team reviews your medical credentials. You will be notified by SMS or email once your verification is approved or rejected.
              </Text>
              <Pressable style={styles.secondaryBtn} onPress={() => setShowSuccessMessage(false)}>
                <Text style={styles.secondaryText}>Got it</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {status === "pending" && (
                <View style={styles.statusCard}>
                  <MaterialCommunityIcons name="clock-outline" size={28} color={colors.sky} />
                  <Text style={styles.statusTitle}>Verification pending</Text>
                  <Text style={styles.statusBody}>{PENDING_MESSAGE}</Text>
                  <Pressable style={styles.secondaryBtn} onPress={loadStatus}>
                    <Text style={styles.secondaryText}>Check status</Text>
                  </Pressable>
                </View>
              )}

              {status === "rejected" && (
                <View style={[styles.statusCard, styles.rejectedCard]}>
                  <MaterialCommunityIcons name="alert-circle-outline" size={28} color={colors.danger} />
                  <Text style={styles.statusTitle}>Verification rejected</Text>
                  <Text style={styles.statusBody}>
                    {profile?.verification_rejection_reason
                      ? profile.verification_rejection_reason
                      : "Your verification was rejected. Please correct the details and re-upload your document."}
                  </Text>
                </View>
              )}

              {showForm && (
  <View style={styles.formCard}>
    {status === "rejected" && (
      <Text style={styles.statusTitle}>
        Resubmit Your Verification
      </Text>
    )}

    <Text style={styles.fieldLabel}>Full Name</Text>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="Full name"
                    placeholderTextColor={colors.gray}
                    style={styles.input}
                  />
                  <Text style={styles.fieldLabel}>Email Address</Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="Email address"
                    placeholderTextColor={colors.gray}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    style={styles.input}
                  />
                  <Text style={styles.fieldLabel}>Medical Registration / KMC Number</Text>
                  <TextInput
                    value={licenseNumber}
                    onChangeText={setLicenseNumber}
                    placeholder="e.g. KMC / State Medical Council Registration Number"
                    placeholderTextColor={colors.gray}
                    style={styles.input}
                  />
                  <Text style={styles.fieldLabel}>Upload Medical License / Registration Certificate</Text>
                  <Text style={styles.helperNote}>
                    Upload a valid government-issued medical registration/license document for verification.
                  </Text>
                  <Pressable style={styles.uploadBtn} onPress={onPickFile}>
                    <MaterialCommunityIcons name="file-upload-outline" size={20} color={colors.primary} />
                    <Text style={styles.uploadText}>
                      {file?.name || profile?.license_document_name || "Choose image or PDF"}
                    </Text>
                  </Pressable>

                  <Text style={styles.fieldLabel}>Select Service Areas</Text>
                  <Text style={styles.helperNote}>
                    Choose the areas of Mysuru where you will provide your services.
                  </Text>
                  <ServiceAreaSelect selected={selectedAreas} onSelect={setSelectedAreas} />

                  {!!error && <Text style={styles.error}>{error}</Text>}
                  <Pressable
                    disabled={submitting}
                    style={[styles.submitBtn, submitting && styles.disabled]}
                    onPress={onSubmit}
                  >
                    {submitting ? (
                      <ActivityIndicator color={colors.onDark} />
                    ) : (
                      <Text style={styles.submitText}>{status === "rejected"
  ? "Resubmit Verification"
  : "Submit for Verification"}</Text>
                    )}
                  </Pressable>
                </View>
              )}

              {!!error && !showForm && <Text style={styles.error}>{error}</Text>}
            </>
          )}

          <Pressable style={styles.switchBtn} onPress={switchAccount}>
            <Text style={styles.switchText}>Use a different account</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: {
    width: "100%",
    alignSelf: "center",
    paddingBottom: 48,
  },
  hero: {
    marginTop: 12,
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 24,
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
    fontSize: 28,
    fontWeight: "800",
  },
  heroSub: {
    color: colors.onDarkMuted,
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
  },
  formCard: { marginTop: 16 },
  fieldLabel: {
    fontSize: 13,
    color: colors.textMuted,
    marginBottom: 6,
    marginTop: 10,
  },
  helperNote: {
    fontSize: 12,
    color: colors.textMuted,
    marginBottom: 8,
    lineHeight: 18,
  },
  input: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    color: colors.text,
  },
  uploadBtn: {
    minHeight: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  uploadText: { color: colors.text, fontWeight: "600", flex: 1 },
  submitBtn: {
    marginTop: 16,
    borderRadius: radii.md,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
  },
  submitText: { color: colors.onDark, fontWeight: "800", fontSize: 14 },
  disabled: { opacity: 0.45 },
  error: { color: colors.danger, marginTop: 10 },
  statusCard: {
    marginTop: 16,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 8,
  },
  rejectedCard: { borderColor: "#FECACA" },
  statusTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  statusBody: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  secondaryBtn: {
    marginTop: 8,
    alignSelf: "flex-start",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.primarySoft,
  },
  secondaryText: { color: colors.primary, fontWeight: "700" },
  switchBtn: { marginTop: 20, alignItems: "center", minHeight: 44, justifyContent: "center" },
  switchText: { color: colors.textMuted, fontWeight: "700" },
});
