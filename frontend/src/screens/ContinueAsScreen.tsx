import React, { useState } from "react";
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
  resolveIdentity,
  registerDoctor,
  registerNurse,
  loginDoctor,
  loginNurse,
  loginPatient,
  registerPatient,
  googleCallback,
  googleNativeSignIn,
  DoctorPasswordUnsupportedError,
  CarePasswordUnsupportedError,
  type ProviderRole,
} from "../services/providerApi";
import {
  readStoredAccounts,
  writeStoredAccounts,
  type AuthProviderType,
  type LocalAuthAccount,
  type RoleChoice,
} from "../services/localAuthStorage";
import { colors, radii } from "../styles/colors";
import { useResponsive } from "../styles/responsive";
import GoogleRoleAuthButton, {
  type GoogleAuthPayload,
} from "../components/auth/GoogleRoleAuthButton";
import AppleRoleAuthButton from "../components/auth/AppleRoleAuthButton";

type AuthMode = "login" | "signup";

const normalizeEmail = (value: string) => value.trim().toLowerCase();
const isValidEmail = (value: string) =>
  !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const isValidPhone = (value: string) => /^[0-9]{10}$/.test(value.trim());

const hashLocalPassword = async (raw: string): Promise<string> => {
  const input = raw.trim();
  if (!input) return "";
  if (Platform.OS === "web" && typeof globalThis.crypto?.subtle !== "undefined") {
    const bytes = new TextEncoder().encode(input);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return input;
};

const roleToProviderRole = (role: RoleChoice): ProviderRole | null => {
  if (role === "doctor") return "doctor";
  if (role === "care") return "care";
  return null;
};

const roleLabel = (role: RoleChoice) => {
  if (role === "patient") return "Patient";
  if (role === "doctor") return "Doctor";
  return "Nurse / Caretaker";
};

const ContinueAsScreen = () => {
  const { enterAsPatient, enterAsProvider } = useSession();
  const layout = useResponsive();

  const [mode, setMode] = useState<AuthMode>("login");
  const [role, setRole] = useState<RoleChoice>("patient");
  const [accounts, setAccounts] = useState<LocalAuthAccount[]>(() => readStoredAccounts());

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [providerLookup, setProviderLookup] = useState(""); // For login: doctor/nurse id or email

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const clearAuthError = () => {
    if (error) setError("");
  };

  const persistAccounts = (next: LocalAuthAccount[]) => {
    setAccounts(next);
    writeStoredAccounts(next);
  };

  const findExisting = (targetRole: RoleChoice, targetEmail: string, targetPhone = "") => {
    const emailKey = normalizeEmail(targetEmail);
    const phoneKey = targetPhone.trim();
    return accounts.find(
      (a) =>
        a.role === targetRole &&
        ((emailKey && normalizeEmail(a.email) === emailKey) ||
          (phoneKey && a.phone.trim() === phoneKey))
    );
  };

  const findByAppleUserId = (targetRole: RoleChoice, appleUserId: string) => {
    const key = appleUserId.trim();
    if (!key) return undefined;
    return accounts.find((a) => a.role === targetRole && a.appleUserId === key);
  };

  const validateForm = () => {
    if (mode === "signup" && !name.trim()) return "Name is required.";
    if (role === "patient" && !isValidPhone(phone)) {
      return "Phone number must contain exactly 10 digits.";
    }
    if (role !== "patient" && mode === "signup" && !email.trim()) {
      return "Email is required for provider registration.";
    }
    if (role === "doctor" && mode === "login" && !email.trim()) {
      return "Email is required for doctor login.";
    }
    if (role === "care" && mode === "login" && !email.trim()) {
      return "Email is required for care login.";
    }
    if (!isValidEmail(email)) return "Enter a valid email address or leave it blank.";
    if (!password.trim()) return "Password is required.";
    if (password.length < 6) return "Password must be at least 6 characters.";
    if (mode === "signup" && !confirmPassword.trim()) return "Confirm password is required.";
    if (mode === "signup" && password !== confirmPassword) return "Passwords do not match.";
    if (mode === "signup" && role === "patient" && !privacyAccepted) {
      return "Please review and accept the privacy notice to create your account.";
    }
    if (mode === "login" && role === "care" && !email.trim() && !providerLookup.trim()) {
      return "Enter your care email (or nurse ID).";
    }
    return "";
  };

  const resolveProviderMatch = async (targetRole: ProviderRole, lookup: string) => {
    const result = await resolveIdentity(lookup.trim());
    if (!result.match || result.match.role !== targetRole) {
      throw new Error(
        `No ${targetRole === "doctor" ? "doctor" : "care"} account found for that id/email`
      );
    }
    return result.match;
  };

  const continueAsRole = async (account: LocalAuthAccount) => {
    if (account.role === "patient") {
      throw new Error("Please log in with your email/phone and password to continue.");
    }

    const providerRole = roleToProviderRole(account.role);
    if (!providerRole) throw new Error("Invalid provider role");

    const lookup = account.providerLookup || account.email;
    const match = await resolveProviderMatch(providerRole, lookup);
    enterAsProvider(match);
  };

  const onSubmit = async () => {
    clearAuthError();

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    const emailKey = normalizeEmail(email);
    setLoading(true);
    try {
      if (mode === "signup") {
        if (findExisting(role, emailKey, phone)) {
          throw new Error("An account with this email already exists for this role");
        }

        if (password.length < 6) throw new Error("Password must be at least 6 characters");
        if (password !== confirmPassword) throw new Error("Passwords do not match");

        if (role === "patient") {
          const identity = await registerPatient({
            name: name.trim(),
            email: emailKey,
            phone: phone.trim(),
            password,
            privacy_notice_version: "2026-01",
            accept_privacy_notice: privacyAccepted,
            marketing_consent: marketingConsent,
          });
          enterAsPatient({
            id: identity.id,
            name: identity.name,
            email: identity.email,
            phone: identity.phone,
            accessToken: identity.access_token,
          });
          return;
        }

        // For doctors/nurses signup: register them on the backend
        const providerRole = roleToProviderRole(role);
        if (!providerRole) throw new Error("Invalid provider role");

        let registeredProvider;
        if (role === "doctor") {
          registeredProvider = await registerDoctor({
            name: name.trim(),
            email: emailKey,
            password,
          });
        } else {
          registeredProvider = await registerNurse({
            name: name.trim(),
            email: emailKey,
            password,
            role: "Nurse",
          });
        }

        const account: LocalAuthAccount = {
          role,
          name: name.trim(),
          email: emailKey,
          phone: phone.trim(),
          providerLookup: registeredProvider.id,
          authProvider: "password",
        };
        persistAccounts([...accounts, account]);
        enterAsProvider(registeredProvider);
        return;
      }

      const account = findExisting(role, emailKey, phone);

      if (role === "patient") {
        let identity;
        try {
          identity = await loginPatient({
            email: emailKey,
            phone: phone.trim(),
            password,
          });
        } catch (error: any) {
          const message = String(error?.message ?? "");
          if (!message.includes("No patient account found") && !message.includes("password setup")) {
            throw error;
          }
          // Migrate accounts created by the former local-only patient auth flow.
          identity = await registerPatient({
            name: account?.name || name.trim() || "Cuure Member",
            email: emailKey,
            phone: phone.trim(),
            password,
          });
        }
        enterAsPatient({
          id: identity.id,
          name: identity.name,
          email: identity.email,
          phone: identity.phone,
          accessToken: identity.access_token,
        });
        return;
      }

      if (role === "doctor") {
        // Doctors registered on this platform authenticate against the backend.
        try {
          const match = await loginDoctor(emailKey, password);
          persistAccounts([
            ...accounts.filter((a) => !(a.role === role && normalizeEmail(a.email) === emailKey)),
            {
              role,
              name: match.name,
              email: emailKey,
              phone: account?.phone ?? phone.trim(),
              providerLookup: match.id,
              authProvider: "password",
            },
          ]);
          enterAsProvider(match);
          return;
        } catch (e) {
          if (!(e instanceof DoctorPasswordUnsupportedError)) throw e;
          // Fall through to the legacy id/email lookup for pre-existing doctors.
        }
      }

      if (role === "care") {
        try {
          const match = await loginNurse(emailKey, password);
          persistAccounts([
            ...accounts.filter((a) => !(a.role === role && normalizeEmail(a.email) === emailKey)),
            {
              role,
              name: match.name,
              email: emailKey,
              phone: account?.phone ?? phone.trim(),
              providerLookup: match.id,
              authProvider: "password",
            },
          ]);
          enterAsProvider(match);
          return;
        } catch (e) {
          if (!(e instanceof CarePasswordUnsupportedError)) throw e;
        }
      }

      if (!account) throw new Error("No account found. Please sign up first.");
      if (account.authProvider === "google") {
        throw new Error("Use Continue with Google for this account");
      }

      const submittedHash = await hashLocalPassword(password);
      if (!account.passwordHash || account.passwordHash !== submittedHash) {
        throw new Error("Incorrect password");
      }

      if (role === "doctor" || role === "care") {
        // For login as doctor/nurse: look them up by provided ID/email
        const providerRole = roleToProviderRole(role);
        if (!providerRole) throw new Error("Invalid provider role");
        const lookup = providerLookup.trim() || account.providerLookup || account.email;
        await continueAsRole({ ...account, providerLookup: lookup });
      } else {
        await continueAsRole(account);
      }
    } catch (e: any) {
      setError(e?.message ?? "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const onSocialSuccess = async (
    authProvider: AuthProviderType,
    socialEmail: string,
    socialName: string,
    appleUserId?: string
  ) => {
    const emailKey = normalizeEmail(socialEmail);
    const canMatchByEmail = emailKey.length > 0;
    const existing = (authProvider === "apple" && appleUserId
      ? findByAppleUserId(role, appleUserId)
      : undefined) || (canMatchByEmail ? findExisting(role, emailKey) : undefined);

    if (mode === "signup" && existing) {
      throw new Error("An account with this email already exists for this role");
    }

    if (existing) {
      await continueAsRole(existing);
      return;
    }

    if (!emailKey) {
      throw new Error("Apple did not provide an email for this account. Use the same Apple account that created it first, or sign up again with email sharing enabled.");
    }

    if (role === "patient") {
      throw new Error("Use Continue with Google or email/password login for patient access.");
    }

    // For doctor/nurse signup with Google
    if (mode === "signup") {
      const providerRole = roleToProviderRole(role);
      if (!providerRole) throw new Error("Invalid provider role");

      let registeredProvider;
      if (role === "doctor") {
        registeredProvider = await registerDoctor({
          name: socialName.trim(),
          email: emailKey,
          password: `${authProvider}-oauth-${emailKey}`,
        });
      } else {
       registeredProvider = await registerNurse({
  name: socialName.trim(),
  email: emailKey,
  password: `${authProvider}-oauth-${emailKey}`,
  role: "Nurse",
});
      }

      const next: LocalAuthAccount = {
        role,
        name: socialName.trim(),
        email: emailKey,
        phone: phone.trim(),
        providerLookup: registeredProvider.id,
        authProvider,
        appleUserId,
      };
      persistAccounts([...accounts, next]);
      enterAsProvider(registeredProvider);
      return;
    }

    // For provider login, must provide lookup
    if (!providerLookup.trim()) {
      throw new Error(
        `Please enter your ${role === "doctor" ? "doctor" : "nurse"} ID or email to login`
      );
    }

    const providerRole = roleToProviderRole(role);
    if (!providerRole) throw new Error("Invalid provider role");
    const match = await resolveProviderMatch(providerRole, providerLookup);
    const next: LocalAuthAccount = {
      role,
      name: socialName.trim() || match.name,
      email: emailKey,
      phone: phone.trim(),
      providerLookup: providerLookup.trim(),
      authProvider,
      appleUserId,
    };
    persistAccounts([...accounts, next]);
    enterAsProvider(match);
  };

const onGoogleSuccess = async (payload: GoogleAuthPayload) => {
  const identity =
    payload.type === "native"
      ? await googleNativeSignIn({
          id_token: payload.idToken,
          role,
          care_role: role === "care" ? "Caretaker" : undefined,
        })
      : await googleCallback({
          code: payload.code,
          codeVerifier: payload.codeVerifier,
          platform: payload.platform,
          redirectUri: payload.redirectUri,
          role,
          careRole: role === "care" ? "Caretaker" : undefined,
        });

  if (identity.role === "patient") {
    enterAsPatient({
      id: identity.id,
      name: identity.name,
      email: identity.email,
      phone: identity.phone || phone.trim(),
      accessToken: identity.access_token,
    });
    return;
  }

  if (identity.role === "doctor" || identity.role === "care") {
    enterAsProvider({
      ...identity,
      role: identity.role as ProviderRole,
    });
    return;
  }

  throw new Error("Unsupported account role returned by Google sign-in");
};

  const onAppleSuccess = async (payload: {
    email: string;
    name: string;
    userId: string;
  }) => {
    await onSocialSuccess("apple", payload.email, payload.name, payload.userId);
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.scrollContent, { maxWidth: layout.formMaxWidth, paddingHorizontal: layout.pad }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
      <View style={styles.page}>
      <View style={styles.hero}>
        <View style={styles.heroGlow} />
        <Text style={[styles.brand, layout.isMdUp && { fontSize: 14 }]}>Cuure</Text>
        <Text style={[styles.heroTitle, { fontSize: layout.isMdUp ? 32 : 28 }]}>
          {mode === "login" ? "Login" : "Sign up"}
        </Text>
        <Text style={styles.heroSub}>
          Choose profile type, then continue as doctor, patient, or nurse/caretaker.
        </Text>
      </View>

      <View style={styles.modeRow}>
        <Pressable
          style={[styles.modeBtn, mode === "login" && styles.modeBtnActive]}
          onPress={() => {
            setMode("login");
            clearAuthError();
          }}
        >
          <Text style={[styles.modeText, mode === "login" && styles.modeTextActive]}>Login</Text>
        </Pressable>
        <Pressable
          style={[styles.modeBtn, mode === "signup" && styles.modeBtnActive]}
          onPress={() => {
            setMode("signup");
            clearAuthError();
          }}
        >
          <Text style={[styles.modeText, mode === "signup" && styles.modeTextActive]}>Sign up</Text>
        </Pressable>
      </View>

      <View style={styles.roleRow}>
        {([
          { key: "patient", icon: "account-heart", color: colors.primary },
          { key: "doctor", icon: "stethoscope", color: colors.sky },
          { key: "care", icon: "hand-heart", color: colors.successDark },
        ] as const).map((item) => {
          const selected = role === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => {
                setRole(item.key);
                clearAuthError();
              }}
              style={[styles.rolePill, selected && styles.rolePillActive]}
            >
              <MaterialCommunityIcons
                name={item.icon}
                size={16}
                color={selected ? colors.onDark : item.color}
              />
              <Text style={[styles.rolePillText, selected && styles.rolePillTextActive]}>
                {roleLabel(item.key)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.formCard}>
        {mode === "signup" && (
          <>
            <Text style={styles.fieldLabel}>Full name</Text>
            <TextInput
              value={name}
              onChangeText={(v) => {
                setName(v);
                clearAuthError();
              }}
              placeholder="Enter full name"
              placeholderTextColor={colors.gray}
              style={styles.input}
            />
          </>
        )}

        {mode === "signup" && role === "patient" && (
          <View style={styles.consentBlock}>
            <Pressable style={styles.consentRow} onPress={() => setPrivacyAccepted((value) => !value)}>
              <MaterialCommunityIcons
                name={privacyAccepted ? "checkbox-marked" : "checkbox-blank-outline"}
                size={22}
                color={privacyAccepted ? colors.primary : colors.gray}
              />
              <Text style={styles.consentText}>
                I have reviewed the Cuure Health privacy notice and agree to essential account, healthcare, and assigned-provider processing.
              </Text>
            </Pressable>
            <Pressable style={styles.consentRow} onPress={() => setMarketingConsent((value) => !value)}>
              <MaterialCommunityIcons
                name={marketingConsent ? "checkbox-marked" : "checkbox-blank-outline"}
                size={22}
                color={marketingConsent ? colors.primary : colors.gray}
              />
              <Text style={styles.consentText}>Send me optional marketing and promotional updates (optional).</Text>
            </Pressable>
          </View>
        )}

        <Text style={styles.fieldLabel}>
          Email {role === "patient" ? "(optional)" : "(required)"}
        </Text>
        <TextInput
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            clearAuthError();
          }}
          placeholder="Enter email"
          placeholderTextColor={colors.gray}
          autoCapitalize="none"
          keyboardType="email-address"
          style={styles.input}
        />

        {role === "patient" && (
          <>
            <Text style={styles.fieldLabel}>Phone</Text>
            <TextInput
              value={phone}
              onChangeText={(v) => {
                setPhone(v.replace(/\D/g, "").slice(0, 10));
                clearAuthError();
              }}
              placeholder="Enter phone number"
              placeholderTextColor={colors.gray}
              keyboardType="phone-pad"
              style={styles.input}
            />
          </>
        )}

        {mode === "login" && role !== "patient" && (
          <>
            <Text style={styles.fieldLabel}>
              {role === "doctor" ? "Doctor ID (optional)" : "Nurse ID or email"}
            </Text>
            <TextInput
              value={providerLookup}
              onChangeText={(v) => {
                setProviderLookup(v);
                clearAuthError();
              }}
              placeholder={
                role === "doctor"
                  ? "doc-1 or doctor@email.com"
                  : "nurse-1 or nurse@email.com"
              }
              placeholderTextColor={colors.gray}
              autoCapitalize="none"
              style={styles.input}
            />
          </>
        )}

        <Text style={styles.fieldLabel}>Password</Text>
        <TextInput
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            clearAuthError();
          }}
          placeholder="Enter password"
          placeholderTextColor={colors.gray}
          secureTextEntry
          style={styles.input}
        />

        {mode === "signup" && (
          <>
            <Text style={styles.fieldLabel}>Confirm password</Text>
            <TextInput
              value={confirmPassword}
              onChangeText={(v) => {
                setConfirmPassword(v);
                clearAuthError();
              }}
              placeholder="Confirm password"
              placeholderTextColor={colors.gray}
              secureTextEntry
              style={styles.input}
            />
          </>
        )}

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
              {mode === "login" ? `Login as ${roleLabel(role)}` : `Sign up as ${roleLabel(role)}`}
            </Text>
          )}
        </Pressable>

        <View style={styles.orRow}>
          <View style={styles.orLine} />
          <Text style={styles.orText}>OR</Text>
          <View style={styles.orLine} />
        </View>

        <GoogleRoleAuthButton
          roleLabel={roleLabel(role)}
          useMulticolorLogo={role === "patient"}
          disabled={loading}
          onError={(msg) => setError(msg)}
          onSuccess={async (payload) => {
            setError("");
            try {
              await onGoogleSuccess(payload);
            } catch (e: any) {
              setError(e?.message ?? "Google authentication failed");
            }
          }}
        />

        <AppleRoleAuthButton
          roleLabel={roleLabel(role)}
          disabled={loading}
          onError={(msg) => setError(msg)}
          onSuccess={async (payload) => {
            setError("");
            try {
              await onAppleSuccess(payload);
            } catch (e: any) {
              setError(e?.message ?? "Apple authentication failed");
            }
          }}
        />

        <Text style={styles.helperText}>
          {mode === "signup" && role === "doctor"
            ? "New doctors can register with name, email, and password. You'll complete license verification next."
            : mode === "signup" && role === "care"
            ? "New nurses/caretakers can register here. You'll get a unique provider ID."
            : "Doctor and Nurse/Caretaker roles require provider ID or email for login."}
        </Text>
        <Text style={styles.helperTextMuted}>
          Add Google client ids in frontend .env to enable Google auth. Apple sign-in is available on supported iOS devices.
        </Text>
      </View>
      </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default ContinueAsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scrollContent: {
    width: "100%",
    alignSelf: "center",
    paddingBottom: 48,
    flexGrow: 1,
  },
  page: {
    width: "100%",
    alignSelf: "center",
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
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  heroSub: {
    color: colors.onDarkMuted,
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
  },
  modeRow: {
    flexDirection: "row",
    marginTop: 14,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 12,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  modeBtnActive: {
    backgroundColor: colors.secondary,
  },
  modeText: {
    fontWeight: "700",
    color: colors.textMuted,
  },
  modeTextActive: {
    color: colors.onDark,
  },
  roleRow: {
    marginTop: 10,
    flexDirection: "row",
    gap: 8,
  },
  rolePill: {
    flex: 1,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
  },
  rolePillActive: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  rolePillText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  rolePillTextActive: {
    color: colors.onDark,
  },
  formCard: {
    marginTop: 12,
  },
  fieldLabel: {
    fontSize: 13,
    color: colors.textMuted,
    marginBottom: 6,
    marginTop: 8,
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
  submitBtn: {
    marginTop: 16,
    borderRadius: radii.md,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    paddingVertical: 13,
  },
  submitBtnDisabled: {
    opacity: 0.45,
  },
  submitText: {
    color: colors.onDark,
    fontWeight: "800",
    fontSize: 14,
  },
  orRow: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  orText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  error: { color: colors.danger, marginTop: 10 },
  helperText: {
    marginTop: 12,
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  helperTextMuted: {
    marginTop: 4,
    color: colors.gray,
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 10,
  },
  consentBlock: {
    marginTop: 8,
    gap: 8,
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  consentText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
});
