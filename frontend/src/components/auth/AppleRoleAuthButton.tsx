import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as AppleAuthentication from "expo-apple-authentication";
import { colors, radii } from "../../styles/colors";

type Props = {
  roleLabel: string;
  disabled?: boolean;
  onSuccess: (payload: { email: string; name: string; userId: string }) => Promise<void> | void;
  onError: (message: string) => void;
};

export default function AppleRoleAuthButton({
  roleLabel,
  disabled = false,
  onSuccess,
  onError,
}: Props) {
  const [available, setAvailable] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (Platform.OS !== "ios") {
      setAvailable(false);
      return;
    }
    AppleAuthentication.isAvailableAsync()
      .then((result) => {
        if (!cancelled) setAvailable(result);
      })
      .catch(() => {
        if (!cancelled) setAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (Platform.OS !== "ios" || !available) {
    return null;
  }

  return (
    <Pressable
      disabled={disabled || loading}
      style={[styles.button, (disabled || loading) && styles.disabled]}
      onPress={async () => {
        setLoading(true);
        try {
          const credential = await AppleAuthentication.signInAsync({
            requestedScopes: [
              AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
              AppleAuthentication.AppleAuthenticationScope.EMAIL,
            ],
          });

          const email = String(credential.email || "").trim();
          const fullName = [
            credential.fullName?.givenName,
            credential.fullName?.familyName,
          ]
            .filter(Boolean)
            .join(" ")
            .trim();

          await onSuccess({
            email,
            name: fullName || "Apple User",
            userId: credential.user,
          });
        } catch (e: any) {
          if (e?.code !== "ERR_REQUEST_CANCELED") {
            onError(e?.message || "Apple sign-in failed");
          }
        } finally {
          setLoading(false);
        }
      }}
    >
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <>
          <MaterialCommunityIcons name="apple" size={18} color={colors.text} />
          <Text style={styles.text}>Continue with Apple as {roleLabel}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    marginTop: 12,
    borderRadius: radii.md,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    gap: 8,
  },
  disabled: {
    opacity: 0.45,
  },
  text: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 13,
  },
});