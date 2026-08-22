import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import * as Google from "expo-auth-session/providers/google";
import { colors, radii } from "../../styles/colors";

WebBrowser.maybeCompleteAuthSession();

type Props = {
  roleLabel: string;
  disabled?: boolean;
  requireDoctorLicense?: boolean;
  hasDoctorLicense?: boolean;
  onSuccess: (payload: { idToken: string; email: string; name: string }) => Promise<void> | void;
  onError: (message: string) => void;
};

export default function GoogleRoleAuthButton({
  roleLabel,
  disabled = false,
  requireDoctorLicense = false,
  hasDoctorLicense = false,
  onSuccess,
  onError,
}: Props) {
  const [loading, setLoading] = useState(false);

  const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || "";
  const googleAndroidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || "";
  const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || "";
  const googleExpoClientId = process.env.EXPO_PUBLIC_GOOGLE_EXPO_CLIENT_ID || "";

  const configuredForPlatform = useMemo(() => {
    if (Platform.OS === "web") return Boolean(googleWebClientId);
    if (Platform.OS === "android") return Boolean(googleAndroidClientId || googleExpoClientId);
    if (Platform.OS === "ios") return Boolean(googleIosClientId || googleExpoClientId);
    return false;
  }, [googleWebClientId, googleAndroidClientId, googleIosClientId, googleExpoClientId]);

  if (!configuredForPlatform) {
    return (
      <Pressable disabled style={[styles.button, styles.disabled]}>
        <MaterialCommunityIcons name="google" size={18} color={colors.textMuted} />
        <Text style={styles.disabledText}>Google sign-in not configured</Text>
      </Pressable>
    );
  }

  return (
    <ConfiguredGoogleButton
      roleLabel={roleLabel}
      disabled={disabled}
      requireDoctorLicense={requireDoctorLicense}
      hasDoctorLicense={hasDoctorLicense}
      onSuccess={onSuccess}
      onError={onError}
      loading={loading}
      setLoading={setLoading}
      clientIds={{
        web: googleWebClientId,
        android: googleAndroidClientId,
        ios: googleIosClientId,
        expo: googleExpoClientId,
      }}
    />
  );
}

function ConfiguredGoogleButton({
  roleLabel,
  disabled,
  requireDoctorLicense,
  hasDoctorLicense,
  onSuccess,
  onError,
  loading,
  setLoading,
  clientIds,
}: {
  roleLabel: string;
  disabled: boolean;
  requireDoctorLicense: boolean;
  hasDoctorLicense: boolean;
  onSuccess: (payload: { idToken: string; email: string; name: string }) => Promise<void> | void;
  onError: (message: string) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
  clientIds: { web: string; android: string; ios: string; expo: string };
}) {
  const [request, response, promptAsync] = Google.useAuthRequest({
    webClientId: clientIds.web || undefined,
    androidClientId: clientIds.android || undefined,
    iosClientId: clientIds.ios || undefined,
    clientId: clientIds.expo || undefined,
    scopes: ["openid", "profile", "email"],
  });

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!response) return;
      if (response.type !== "success") {
        if (!cancelled) setLoading(false);
        return;
      }

      try {
        const idToken =
          response.authentication?.idToken || String((response as any)?.params?.id_token || "");
        if (!idToken) throw new Error("Google sign-in did not return an ID token");

        const token = response.authentication?.accessToken;
        if (!token) throw new Error("Google sign-in did not return an access token");

        const profileRes = await fetch("https://www.googleapis.com/userinfo/v2/me", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const profile = await profileRes.json();

        if (!profileRes.ok) throw new Error("Unable to read Google profile");

        const email = String(profile?.email || "").trim();
        const name = String(profile?.name || "").trim();
        if (!email) throw new Error("Google account has no email");

        await onSuccess({ idToken, email, name });
      } catch (e: any) {
        if (!cancelled) onError(e?.message || "Google authentication failed");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [response, onSuccess, onError, setLoading]);

  const isDisabled = disabled || loading || !request;

  return (
    <Pressable
      disabled={isDisabled}
      style={[styles.button, isDisabled && styles.disabled]}
      onPress={async () => {
        if (requireDoctorLicense && !hasDoctorLicense) {
          onError("License number is required for doctor Google auth");
          return;
        }
        setLoading(true);
        try {
          await promptAsync();
        } catch (e: any) {
          setLoading(false);
          onError(e?.message || "Could not open Google sign-in");
        }
      }}
    >
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <>
          <MaterialCommunityIcons name="google" size={18} color={colors.text} />
          <Text style={styles.text}>Continue with Google as {roleLabel}</Text>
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
  disabledText: {
    color: colors.textMuted,
    fontWeight: "700",
    fontSize: 13,
  },
});
