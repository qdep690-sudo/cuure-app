import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Svg, { Path } from "react-native-svg";
import * as WebBrowser from "expo-web-browser";
import * as AuthSession from "expo-auth-session";
import * as Google from "expo-auth-session/providers/google";
import { colors, radii } from "../../styles/colors";

WebBrowser.maybeCompleteAuthSession();

type Props = {
  roleLabel: string;
  useMulticolorLogo?: boolean;
  disabled?: boolean;
  requireDoctorLicense?: boolean;
  hasDoctorLicense?: boolean;
  onSuccess: (payload: {
    code: string;
    codeVerifier: string;
    platform: "web" | "android" | "ios";
  }) => Promise<void> | void;
  onError: (message: string) => void;
};

export default function GoogleRoleAuthButton({
  roleLabel,
  useMulticolorLogo = false,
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
  const configuredForPlatform = useMemo(() => {
    if (Platform.OS === "web") return Boolean(googleWebClientId);
    if (Platform.OS === "android") return Boolean(googleAndroidClientId);
    if (Platform.OS === "ios") return Boolean(googleIosClientId);
    return false;
  }, [googleWebClientId, googleAndroidClientId, googleIosClientId]);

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
      useMulticolorLogo={useMulticolorLogo}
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
      }}
    />
  );
}

function ConfiguredGoogleButton({
  roleLabel,
  useMulticolorLogo,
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
  useMulticolorLogo: boolean;
  disabled: boolean;
  requireDoctorLicense: boolean;
  hasDoctorLicense: boolean;
  onSuccess: (payload: {
    code: string;
    codeVerifier: string;
    platform: "web" | "android" | "ios";
  }) => Promise<void> | void;
  onError: (message: string) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
  clientIds: { web: string; android: string; ios: string };
}) {
  const exchangedCodeRef = useRef<string | null>(null);
  const redirectUri = AuthSession.makeRedirectUri({
    scheme: "cuureapp",
    path: "oauthredirect",
  });
  const [request, response, promptAsync] = Google.useAuthRequest({
    webClientId: clientIds.web || undefined,
    androidClientId: clientIds.android || undefined,
    iosClientId: clientIds.ios || undefined,
    redirectUri,
    responseType: AuthSession.ResponseType.Code,
    scopes: ["openid", "profile", "email"],
    shouldAutoExchangeCode: false,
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
        const code = response.params.code;
        const codeVerifier = request?.codeVerifier;
        const platform = Platform.OS;
        if (!code) throw new Error("Google sign-in did not return an authorization code");
        if (!codeVerifier) throw new Error("Google sign-in did not create a PKCE verifier");
        if (platform !== "web" && platform !== "android" && platform !== "ios") {
          throw new Error("Google sign-in is not supported on this platform");
        }
        if (exchangedCodeRef.current === code) return;

        exchangedCodeRef.current = code;

        await onSuccess({ code, codeVerifier, platform });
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
          {useMulticolorLogo ? (
            <GoogleLogo />
          ) : (
            <MaterialCommunityIcons name="google" size={18} color={colors.text} />
          )}
          <Text style={styles.text}>Continue with Google as {roleLabel}</Text>
        </>
      )}
    </Pressable>
  );
}

function GoogleLogo() {
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18" accessibilityLabel="Google">
      <Path
        fill="#4285F4"
        d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.482h4.844a4.14 4.14 0 0 1-1.796 2.716v2.258h2.909c1.702-1.567 2.683-3.875 2.683-6.615Z"
      />
      <Path
        fill="#34A853"
        d="M9 18c2.43 0 4.468-.806 5.957-2.18l-2.909-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.037-3.71H.956v2.332A9 9 0 0 0 9 18Z"
      />
      <Path
        fill="#FBBC05"
        d="M3.963 10.712A5.41 5.41 0 0 1 3.68 9c0-.594.102-1.172.283-1.712V4.956H.956A9 9 0 0 0 0 9c0 1.452.348 2.826.956 4.044l3.007-2.332Z"
      />
      <Path
        fill="#EA4335"
        d="M9 3.58c1.322 0 2.51.455 3.445 1.348l2.585-2.585C13.464.884 11.426 0 9 0A9 9 0 0 0 .956 4.956l3.007 2.332C4.672 5.164 6.656 3.58 9 3.58Z"
      />
    </Svg>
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
