import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSession } from "../context/SessionContext";
import { colors, radii } from "../styles/colors";

const ProviderProfileScreen = () => {
  const { session, switchAccount } = useSession();

  if (!session || session.role === "patient") {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.muted}>No provider session</Text>
      </SafeAreaView>
    );
  }

  const initials = session.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.hero}>
        <View style={styles.heroGlow} />
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <Text style={styles.name}>{session.name}</Text>
        <Text style={styles.meta}>
          {session.title} · {session.id}
        </Text>
        {!!session.email && <Text style={styles.email}>{session.email}</Text>}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Account type</Text>
        <Text style={styles.cardValue}>
          {session.role === "doctor" ? "Doctor" : "Nurse / Caretaker"}
        </Text>
      </View>

      <Pressable style={styles.switchBtn} onPress={switchAccount}>
        <MaterialCommunityIcons name="account-switch-outline" size={20} color={colors.onDark} />
        <Text style={styles.switchText}>Switch account</Text>
      </Pressable>
      <Text style={styles.hint}>
        Return to Continue as to open patient, doctor, or care home.
      </Text>
    </SafeAreaView>
  );
};

export default ProviderProfileScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 16 },
  muted: { color: colors.textMuted, marginTop: 40, textAlign: "center" },
  hero: {
    marginTop: 12,
    backgroundColor: colors.secondary,
    borderRadius: radii.xl,
    padding: 24,
    alignItems: "center",
    overflow: "hidden",
  },
  heroGlow: {
    position: "absolute",
    right: -40,
    top: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.glow,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  avatarText: { color: colors.primary, fontWeight: "800", fontSize: 22 },
  name: { color: colors.onDark, fontSize: 22, fontWeight: "800" },
  meta: { color: colors.onDarkMuted, marginTop: 4 },
  email: { color: colors.onDarkFaint, marginTop: 4, fontSize: 13 },
  card: {
    marginTop: 16,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardLabel: { color: colors.textMuted, fontSize: 12, fontWeight: "700" },
  cardValue: { color: colors.text, fontSize: 16, fontWeight: "700", marginTop: 4 },
  switchBtn: {
    marginTop: 20,
    backgroundColor: colors.secondary,
    borderRadius: radii.md,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  switchText: { color: colors.onDark, fontWeight: "700", fontSize: 15 },
  hint: {
    marginTop: 12,
    color: colors.textMuted,
    textAlign: "center",
    fontSize: 13,
    lineHeight: 18,
  },
});
