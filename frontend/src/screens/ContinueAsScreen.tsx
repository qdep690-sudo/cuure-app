import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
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
  DoctorPasswordUnsupportedError,
  type ProviderRole,
} from "../services/providerApi";
import { colors, radii } from "../styles/colors";
import GoogleRoleAuthButton from "../components/auth/GoogleRoleAuthButton";

type AuthMode = "login" | "signup";
type RoleChoice = "patient" | "doctor" | "care";
type AuthProviderType = "password" | "google";

type LocalAuthAccount = {
  role: RoleChoice;
  name: string;
  email: string;
  phone: string;
  password: string;
  licenseNumber?: string;
  providerLookup?: string;
  authProvider?: AuthProviderType;
};

const STORAGE_KEY = "cuure_auth_accounts_v1";

const readStoredAccounts = (): LocalAuthAccount[] => {
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // Ignore malformed local data
  }
  return [];
};

const writeStoredAccounts = (accounts: LocalAuthAccount[]) => {
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
    }
  } catch {
    // Ignore storage write failures
  }
};

const normalizeEmail = (value: string) => value.trim().toLowerCase();
const isValidEmail = (value: string) =>
  !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const isValidPhone = (value: string) => /^[0-9]{10}$/.test(value.trim());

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

  const [mode, setMode] = useState<AuthMode>("login");
  const [role, setRole] = useState<RoleChoice>("patient");
  const [accounts, setAccounts] = useState<LocalAuthAccount[]>(() => readStoredAccounts());

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [specialization, setSpecialization] = useState(""); // For doctors: specialization
  const [providerLookup, setProviderLookup] = useState(""); // For login: doctor/nurse id or email

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const canSubmit = useMemo(() => {
    if (!password.trim()) return false;

    if (mode === "signup") {
      if (!name.trim()) return false;
      if (password.length < 6) return false;
      if (password !== confirmPassword) return false;

      if (role === "patient" && !phone.trim()) return false;
      if (role === "doctor" && !specialization.trim()) return false; // Doctors must enter specialization
      // For signup, no lookup required - they're creating a new profile
    }

    if (mode === "login" && role === "care" && !providerLookup.trim()) {
      // Care staff still log in with their nurse id or email
      return false;
    }

    if (role === "patient" && !isValidPhone(phone)) return false;
    if (!isValidEmail(email)) return false;

    return true;
  }, [
    email,
    password,
    mode,
    name,
    confirmPassword,
    role,
    phone,
    specialization,
    providerLookup,
  ]);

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
    if (!isValidEmail(email)) return "Enter a valid email address or leave it blank.";
    if (!password.trim()) return "Password is required.";
    if (password.length < 6) return "Password must be at least 6 characters.";
    if (mode === "signup" && !confirmPassword.trim()) return "Confirm password is required.";
    if (mode === "signup" && password !== confirmPassword) return "Passwords do not match.";
    if (mode === "login" && role === "care" && !providerLookup.trim()) {
      return "Enter your nurse ID or email.";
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
      enterAsPatient({ name: account.name, phone: account.phone });
      return;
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
          const account: LocalAuthAccount = {
            role,
            name: name.trim(),
            email: emailKey,
            phone: phone.trim(),
            password,
            authProvider: "password",
          };
          persistAccounts([...accounts, account]);
          enterAsPatient({ name: account.name, phone: account.phone });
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
            specialization: specialization.trim(),
          });
        } else {
          registeredProvider = await registerNurse({
            name: name.trim(),
            email: emailKey,
          });
        }

        const account: LocalAuthAccount = {
          role,
          name: name.trim(),
          email: emailKey,
          phone: phone.trim(),
          password,
          providerLookup: registeredProvider.id,
          authProvider: "password",
        };
        persistAccounts([...accounts, account]);
        enterAsProvider(registeredProvider);
        return;
      }

      const account = findExisting(role, emailKey, phone);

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
              password,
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

      if (!account) throw new Error("No account found. Please sign up first.");
      if (account.password !== password) throw new Error("Incorrect password");

      if (role !== "patient") {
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

  const onGoogleSuccess = async (googleEmail: string, googleName: string) => {
    const emailKey = normalizeEmail(googleEmail);
    const existing = findExisting(role, emailKey);

    if (mode === "signup" && existing) {
      throw new Error("An account with this email already exists for this role");
    }

    if (existing) {
      await continueAsRole(existing);
      return;
    }

    if (role === "patient") {
      const next: LocalAuthAccount = {
        role,
        name: googleName.trim() || "Cuure Member",
        email: emailKey,
        phone: phone.trim(),
        password: "google-oauth",
        authProvider: "google",
      };
      persistAccounts([...accounts, next]);
      enterAsPatient({ name: next.name, phone: next.phone });
      return;
    }

    // For doctor/nurse signup with Google
    if (mode === "signup") {
      const providerRole = roleToProviderRole(role);
      if (!providerRole) throw new Error("Invalid provider role");

      let registeredProvider;
      if (role === "doctor") {
        if (!specialization.trim()) {
          throw new Error("Please enter your specialization");
        }
        registeredProvider = await registerDoctor({
          name: googleName.trim(),
          email: emailKey,
          password: `google-oauth-${emailKey}`,
          specialization: specialization.trim(),
        });
      } else {
        registeredProvider = await registerNurse({
          name: googleName.trim(),
          email: emailKey,
        });
      }

      const next: LocalAuthAccount = {
        role,
        name: googleName.trim(),
        email: emailKey,
        phone: phone.trim(),
        password: "google-oauth",
        providerLookup: registeredProvider.id,
        authProvider: "google",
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
      name: googleName.trim() || match.name,
      email: emailKey,
      phone: phone.trim(),
      password: "google-oauth",
      providerLookup: providerLookup.trim(),
      authProvider: "google",
    };
    persistAccounts([...accounts, next]);
    enterAsProvider(match);
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.hero}>
        <View style={styles.heroGlow} />
        <Text style={styles.brand}>Cuure</Text>
        <Text style={styles.heroTitle}>{mode === "login" ? "Login" : "Sign up"}</Text>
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

        {mode === "signup" && role === "doctor" && (
          <>
            <Text style={styles.fieldLabel}>Specialization</Text>
            <TextInput
              value={specialization}
              onChangeText={(v) => {
                setSpecialization(v);
                clearAuthError();
              }}
              placeholder="e.g. Cardiologist, General Physician"
              placeholderTextColor={colors.gray}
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
          disabled={loading}
          onError={(msg) => setError(msg)}
          onSuccess={async ({ email: gEmail, name: gName }) => {
            setError("");
            try {
              await onGoogleSuccess(gEmail, gName);
            } catch (e: any) {
              setError(e?.message ?? "Google authentication failed");
            }
          }}
        />

        <Text style={styles.helperText}>
          {mode === "signup" && role !== "patient"
            ? `New ${role === "doctor" ? "doctors" : "nurses/caretakers"} can register here. You'll get a unique provider ID.`
            : "Doctor and Nurse/Caretaker roles require provider ID or email for login."}
        </Text>
        <Text style={styles.helperTextMuted}>
          Add Google client ids in frontend .env to enable Google auth on each platform.
        </Text>
      </View>
    </SafeAreaView>
  );
};

export default ContinueAsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  hero: {
    marginHorizontal: 16,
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
    marginHorizontal: 16,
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
    marginHorizontal: 16,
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
    paddingHorizontal: 16,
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
    color: colors.text,
  },
  submitBtn: {
    marginTop: 16,
    borderRadius: radii.md,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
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
});
