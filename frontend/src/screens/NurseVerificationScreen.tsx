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
  getCareVerification,
  submitCareVerification,
  type CareVerificationProfile,
  type ProviderIdentity,
} from "../services/providerApi";
import ServiceAreaSelect from "../components/common/ServiceAreaSelect";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";

const LICENSE_MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"]);
const PENDING_MESSAGE =
  "Your verification is under review. You can access the care application after your credentials are approved.";

type CareRole = "nurse" | "caretaker";
type PickedFile = { uri: string; name: string; type: string; size?: number };
const pickCertificateFile = async (): Promise<PickedFile | null> => {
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
      name: asset.name || "certificate",
      type: asset.mimeType || "application/octet-stream",
      size: asset.size,
    };
  } catch {
    throw new Error("Document picker is not available on this device. Please upload from the web app.");
  }
};

export default function NurseVerificationScreen() {
  const { session, enterAsProvider, switchAccount } = useSession();
  const layout = useResponsive();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState<CareVerificationProfile | null>(null);

  // Form fields
  const [name, setName] = useState(session && session.role === "care" ? session.name : "");
  const [email, setEmail] = useState(session && session.role === "care" ? session.email : "");
  const [careRole, setCareRole] = useState<CareRole>("nurse");
  const [qualification, setQualification] = useState("");
  const [experience, setExperience] = useState("");
  const [trainingDetails, setTrainingDetails] = useState("");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [showSuccessMessage, setShowSuccessMessage] = useState(false);
  const [showRoleSelector, setShowRoleSelector] = useState(!profile);

  const accessToken = session && session.role === "care" ? session.accessToken : "";

  const loadStatus = async () => {
  if (!accessToken) {
    setLoading(false);
    return;
  }

  setLoading(true);
  setError("");

  try {
    const result = await getCareVerification(accessToken);
    applyProfile(result);
  } catch (e: any) {
    setError(e?.message ?? "Could not load verification status");
  } finally {
    setLoading(false);
  }
};

  const applyProfile = (next: CareVerificationProfile) => {
    setProfile(next);
    setCareRole(
  next.role?.toLowerCase() === "caretaker" ? "caretaker" : "nurse"
);
    setName(next.name || name);
    setEmail(next.email || email);
    setQualification(next.qualification || "");
    setExperience(next.experience || "");
    setSelectedAreas(next.service_areas || []);
    if (session && session.role === "care") {
      const identity: ProviderIdentity = {
        role: "care",
        id: session.id,
        name: next.name || session.name,
        email: next.email || session.email,
        title: next.role || session.title,
        access_token: session.accessToken,
        verification_status: next.verification_status,
        verification_rejection_reason: next.verification_rejection_reason,
      };
      enterAsProvider(identity);
    }
  };

  useEffect(() => {
    void loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const onPickFile = async () => {
    setError("");
    try {
      const picked = await pickCertificateFile();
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
      setError("Please upload a qualification/training certificate.");
      return;
    }
    if (!qualification.trim()) {
      setError("Please enter your qualification.");
      return;
    }
    if (!experience.trim()) {
      setError("Please enter your experience.");
      return;
    }
    if (selectedAreas.length === 0) {
      setError("Please select at least one service area.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      applyProfile(await submitCareVerification(accessToken, {
        name: name.trim(),
        email: email.trim(),
        role: careRole === "caretaker" ? "Caretaker" : "Nurse",
        qualification: qualification.trim(),
        experience: `${experience.trim()}${trainingDetails.trim() ? `\n${trainingDetails.trim()}` : ""}`,
        service_areas: selectedAreas,
        file,
      }));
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
  const isNurse = careRole === "nurse";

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
            <Text style={styles.heroTitle}>Care Staff Verification</Text>
            <Text style={styles.heroSub}>
              Login confirms your identity. Professional credentials must be reviewed before you can use the care app.
            </Text>
          </View>

          {loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
          ) : showSuccessMessage ? (
            <View style={styles.statusCard}>
              <MaterialCommunityIcons name="check-circle-outline" size={48} color={colors.primary} />
              <Text style={styles.statusTitle}>Verification submitted</Text>
              <Text style={styles.statusBody}>
                Your verification has been submitted successfully. Please wait while our team reviews your credentials. You will be notified by SMS or email once your verification is approved or rejected.
              </Text>
              <Pressable style={styles.statusButton} onPress={() => switchAccount()}>
                <Text style={styles.statusButtonText}>Return to Login</Text>
              </Pressable>
            </View>
          ) : status === "pending" ? (
  <View style={styles.statusCard}>
    <MaterialCommunityIcons
      name="clock-outline"
      size={48}
      color={colors.primary}
    />

    <Text style={styles.statusTitle}>Verification Pending</Text>

    <Text style={styles.statusBody}>
      {PENDING_MESSAGE}
    </Text>

    <Pressable
      style={styles.statusButton}
      onPress={loadStatus}
      disabled={loading}
    >
      {loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text style={styles.statusButtonText}>Check Status</Text>
      )}
    </Pressable>

    <Pressable
      style={[styles.statusButton, { backgroundColor: colors.gray }]}
      onPress={() => switchAccount()}
    >
      <Text style={styles.statusButtonText}>Return to Login</Text>
    </Pressable>

    {error ? <Text style={styles.error}>{error}</Text> : null}
  </View>
) : showForm ? (
            <View style={styles.formContainer}>
              {status === "rejected" && (
  <View style={[styles.statusCard, { backgroundColor: "#FEF2F2" }]}>
    <MaterialCommunityIcons
      name="alert-circle-outline"
      size={48}
      color="#B91C1C"
    />

    <Text style={[styles.statusTitle, { color: "#B91C1C" }]}>
      Verification Rejected
    </Text>

    <Text style={styles.statusBody}>
      {profile?.verification_rejection_reason?.trim() ||
        "Your verification was not approved. Please review and correct your details."}
    </Text>

    <Text style={styles.statusSubtitle}>
      Please correct the issues mentioned above and upload the required documents again.
    </Text>
  </View>
)}
              {showRoleSelector && !profile ? (
                <>
                  <Text style={styles.sectionTitle}>Select Your Role</Text>
                  <Text style={styles.sectionHint}>This determines the documents you need to upload</Text>

                  <View style={styles.roleButtons}>
                    <Pressable
                      style={[styles.roleButton, careRole === "nurse" && styles.roleButtonActive]}
                      onPress={() => {
                        setCareRole("nurse");
                        setShowRoleSelector(false);
                      }}
                    >
                      <MaterialCommunityIcons
                        name="stethoscope"
                        size={32}
                        color={careRole === "nurse" ? colors.primary : colors.gray}
                      />
                      <Text
                        style={[styles.roleButtonText, careRole === "nurse" && styles.roleButtonTextActive]}
                      >
                        Nurse
                      </Text>
                      <Text style={styles.roleButtonHint}>Healthcare professional with nursing qualification</Text>
                    </Pressable>

                    <Pressable
                      style={[styles.roleButton, careRole === "caretaker" && styles.roleButtonActive]}
                      onPress={() => {
                        setCareRole("caretaker");
                        setShowRoleSelector(false);
                      }}
                    >
                      <MaterialCommunityIcons
                        name="hand-heart"
                        size={32}
                        color={careRole === "caretaker" ? colors.primary : colors.gray}
                      />
                      <Text
                        style={[styles.roleButtonText, careRole === "caretaker" && styles.roleButtonTextActive]}
                      >
                        Caretaker
                      </Text>
                      <Text style={styles.roleButtonHint}>Care professional with caregiving experience</Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.sectionTitle}>Personal Information</Text>
                  <Text style={styles.fieldLabel}>Full Name</Text>
                  <TextInput
                    style={styles.input}
                    value={name}
                    onChangeText={setName}
                    placeholder="Your full name"
                    placeholderTextColor={colors.gray}
                  />

                  <Text style={styles.fieldLabel}>Email</Text>
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="your.email@example.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    placeholderTextColor={colors.gray}
                  />

                  <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Professional Details</Text>

                  <Text style={styles.fieldLabel}>
                    {isNurse ? "Nursing Qualification" : "Highest Qualification"}
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={qualification}
                    onChangeText={setQualification}
                    placeholder={
                      isNurse
                        ? "e.g., Bachelor of Science in Nursing"
                        : "e.g., High School Diploma"
                    }
                    placeholderTextColor={colors.gray}
                  />

                  <Text style={styles.fieldLabel}>
                    {isNurse ? "Experience" : "Caregiving / Training Details"}
                  </Text>
                  <TextInput
                    style={[styles.input, styles.textarea]}
                    value={experience}
                    onChangeText={setExperience}
                    placeholder={
                      isNurse
                        ? "Describe your nursing experience"
                        : "Describe your caregiving experience and any training"
                    }
                    placeholderTextColor={colors.gray}
                    multiline
                    numberOfLines={4}
                  />

                  <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Service Areas</Text>
                  <Text style={styles.sectionHint}>Select every locality where you provide care.</Text>
                  <ServiceAreaSelect selected={selectedAreas} onSelect={setSelectedAreas} />

                  {!isNurse && (
                    <>
                      <Text style={styles.fieldLabel}>Relevant Experience</Text>
                      <TextInput
                        style={[styles.input, styles.textarea]}
                        value={trainingDetails}
                        onChangeText={setTrainingDetails}
                        placeholder="Any relevant training or certifications"
                        placeholderTextColor={colors.gray}
                        multiline
                        numberOfLines={3}
                      />
                    </>
                  )}

                  <Text style={[styles.sectionTitle, { marginTop: 20 }]}>
                    Qualification Certificate (Required)
                  </Text>
                  <Text style={styles.sectionHint}>
                    Upload a document proving your {isNurse ? "nursing" : "relevant"} qualification
                  </Text>

                  {file ? (
                    <View style={styles.fileSelected}>
                      <MaterialCommunityIcons name="file-check" size={24} color={colors.success} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fileSelectedName}>{file.name}</Text>
                        <Text style={styles.fileSelectedSize}>
                          {file.size ? `${(file.size / 1024 / 1024).toFixed(1)}MB` : ""}
                        </Text>
                      </View>
                      <Pressable onPress={() => setFile(null)}>
                        <MaterialCommunityIcons name="close-circle" size={24} color={colors.gray} />
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable style={styles.uploadButton} onPress={onPickFile}>
                      <MaterialCommunityIcons name="cloud-upload-outline" size={32} color={colors.primary} />
                      <Text style={styles.uploadButtonText}>Upload Certificate</Text>
                      <Text style={styles.uploadButtonHint}>JPG, PNG, WEBP or PDF (max 8MB)</Text>
                    </Pressable>
                  )}

                  {error && <Text style={styles.error}>{error}</Text>}

                  <Pressable
                    style={[styles.submitButton, submitting && { opacity: 0.6 }]}
                    onPress={onSubmit}
                    disabled={submitting}
                  >
                    {submitting ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.submitButtonText}>Submit Verification</Text>
                    )}
                  </Pressable>
                </>
              )}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    paddingBottom: 40,
    paddingTop: 24,
    alignSelf: "center",
  },
  hero: {
    marginBottom: 32,
    alignItems: "center",
  },
  brand: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.primary,
    letterSpacing: 1,
    marginBottom: 8,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.4,
    marginBottom: 8,
  },
  heroSub: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
    textAlign: "center",
  },
  statusCard: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 24,
    alignItems: "center",
    marginBottom: 24,
  },
  statusTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.text,
    marginTop: 16,
    marginBottom: 8,
  },
  statusBody: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
    textAlign: "center",
    marginBottom: 16,
  },
  statusSubtitle: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 8,
  },
  statusButton: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingHorizontal: 24,
    paddingVertical: 12,
    marginTop: 12,
  },
  statusButtonText: {
    color: colors.onDark,
    fontWeight: "700",
    fontSize: 14,
  },
  formContainer: {
    marginBottom: 24,
  },
  formTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 4,
  },
  sectionHint: {
    fontSize: 13,
    color: colors.textMuted,
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.text,
  },
  textarea: {
    minHeight: 100,
    paddingTop: 12,
    paddingBottom: 12,
    textAlignVertical: "top",
  },
  roleButtons: {
    gap: 12,
    marginBottom: 24,
  },
  roleButton: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 2,
    borderColor: colors.border,
    padding: 16,
    alignItems: "center",
  },
  roleButtonActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  roleButtonText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
    marginTop: 8,
  },
  roleButtonTextActive: {
    color: colors.primary,
  },
  roleButtonHint: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 4,
    textAlign: "center",
  },
  fileSelected: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.successSoft,
    borderRadius: radii.md,
    padding: 12,
    marginTop: 12,
    gap: 12,
  },
  fileSelectedName: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },
  fileSelectedSize: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  uploadButton: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.primary,
    borderStyle: "dashed",
    paddingVertical: 32,
    paddingHorizontal: 16,
    alignItems: "center",
    marginTop: 12,
  },
  uploadButtonText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.primary,
    marginTop: 8,
  },
  uploadButtonHint: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 4,
  },
  submitButton: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 24,
  },
  submitButtonText: {
    color: colors.onDark,
    fontWeight: "700",
    fontSize: 16,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    marginTop: 12,
    fontWeight: "500",
  },
});
