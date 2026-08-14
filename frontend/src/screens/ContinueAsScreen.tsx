import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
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
  type ProviderIdentity,
} from "../services/providerApi";
import { colors, radii } from "../styles/colors";

type Step = "role" | "pick-doctor" | "pick-care";

const ContinueAsScreen = () => {
  const { enterAsPatient, enterAsProvider } = useSession();
  const [step, setStep] = useState<Step>("role");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [doctors, setDoctors] = useState<ProviderIdentity[]>([]);
  const [careStaff, setCareStaff] = useState<ProviderIdentity[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (step === "role") return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await resolveIdentity();
        if (cancelled) return;
        setDoctors(data.doctors);
        setCareStaff(data.careStaff);
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? "Failed to load accounts");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [step]);

  const onSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setError("");
    try {
      const data = await resolveIdentity(query.trim());
      if (data.match) {
        enterAsProvider(data.match);
        return;
      }
      setError("No matching provider found");
    } catch (e: any) {
      setError(e?.message ?? "Lookup failed");
    } finally {
      setLoading(false);
    }
  };

  const list = step === "pick-doctor" ? doctors : careStaff;

  if (step === "role") {
    return (
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        <View style={styles.hero}>
          <View style={styles.heroGlow} />
          <Text style={styles.brand}>Cuure</Text>
          <Text style={styles.heroTitle}>Continue as</Text>
          <Text style={styles.heroSub}>
            Same app for patients, doctors, and care staff — we open the right
            home for your account.
          </Text>
        </View>

        <View style={styles.cards}>
          <Pressable
            style={styles.roleCard}
            onPress={() => enterAsPatient()}
          >
            <View style={[styles.roleIcon, { backgroundColor: colors.primarySoft }]}>
              <MaterialCommunityIcons name="account-heart" size={26} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.roleTitle}>Patient</Text>
              <Text style={styles.roleHint}>Book doctors & care, manage visits</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gray} />
          </Pressable>

          <Pressable
            style={styles.roleCard}
            onPress={() => setStep("pick-doctor")}
          >
            <View style={[styles.roleIcon, { backgroundColor: "#EEF8FF" }]}>
              <MaterialCommunityIcons name="stethoscope" size={26} color={colors.sky} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.roleTitle}>Doctor</Text>
              <Text style={styles.roleHint}>See appointments & patient symptoms</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gray} />
          </Pressable>

          <Pressable
            style={styles.roleCard}
            onPress={() => setStep("pick-care")}
          >
            <View style={[styles.roleIcon, { backgroundColor: colors.successSoft }]}>
              <MaterialCommunityIcons name="hand-heart" size={26} color={colors.successDark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.roleTitle}>Nurse / Caretaker</Text>
              <Text style={styles.roleHint}>See appointments, schedule, and patient needs</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gray} />
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.topRow}>
        <Pressable onPress={() => setStep("role")} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.pickTitle}>
            {step === "pick-doctor" ? "Select doctor account" : "Select care account"}
          </Text>
          <Text style={styles.pickSub}>Tap your profile, or look up by id / email</Text>
        </View>
      </View>

      <View style={styles.searchRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={step === "pick-doctor" ? "doc-1 or email" : "nurse id or email"}
          placeholderTextColor={colors.gray}
          autoCapitalize="none"
          style={styles.searchInput}
          onSubmitEditing={onSearch}
        />
        <Pressable style={styles.searchBtn} onPress={onSearch}>
          <MaterialCommunityIcons name="magnify" size={20} color={colors.onDark} />
        </Pressable>
      </View>

      {!!error && <Text style={styles.error}>{error}</Text>}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {list.map((item) => (
            <Pressable
              key={item.id}
              style={styles.accountCard}
              onPress={() => enterAsProvider(item)}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {item.name
                    .split(" ")
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]!.toUpperCase())
                    .join("")}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.accountName}>{item.name}</Text>
                <Text style={styles.accountMeta}>
                  {item.title} · {item.id}
                </Text>
                {!!item.email && (
                  <Text style={styles.accountEmail}>{item.email}</Text>
                )}
              </View>
              <MaterialCommunityIcons name="login" size={20} color={colors.primary} />
            </Pressable>
          ))}
          {!list.length && (
            <Text style={styles.empty}>No accounts found. Seed the backend and retry.</Text>
          )}
        </ScrollView>
      )}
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
  cards: { padding: 16, gap: 10 },
  roleCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  roleIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  roleTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  roleHint: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  pickTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
  pickSub: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  searchRow: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 14,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
  },
  searchBtn: {
    width: 48,
    borderRadius: radii.md,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { color: colors.danger, marginHorizontal: 20, marginTop: 10 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { padding: 16, paddingBottom: 40 },
  accountCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  avatarText: { color: colors.primary, fontWeight: "800" },
  accountName: { fontWeight: "700", color: colors.text, fontSize: 15 },
  accountMeta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  accountEmail: { color: colors.gray, fontSize: 12, marginTop: 2 },
  empty: { textAlign: "center", color: colors.textMuted, marginTop: 40 },
});
