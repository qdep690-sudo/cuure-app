import React, { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useSession } from "../context/SessionContext";
import ContinueAsScreen from "../screens/ContinueAsScreen";
import DoctorVerificationScreen from "../screens/DoctorVerificationScreen";
import MainNavigation from "./MainNavigation";
import ProviderNavigation from "./ProviderNavigation";
import { colors } from "../styles/colors";
import { getDoctorVerification, type ProviderIdentity } from "../services/providerApi";

function BootSpinner() {
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.background,
      }}
    >
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

/**
 * Routes by session role:
 * - none → Continue as (patient / doctor / care)
 * - patient → patient tabs
 * - doctor (not approved) → verification gate
 * - doctor | care → provider app
 */
export default function RootNavigator() {
  const { session, ready, enterAsProvider } = useSession();
  const [checkedDoctorId, setCheckedDoctorId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!session || session.role !== "doctor") {
      setCheckedDoctorId(null);
      return;
    }

    const doctorId = session.id;
    getDoctorVerification(session.accessToken)
      .then((profile) => {
        if (cancelled) return;
        const identity: ProviderIdentity = {
          role: "doctor",
          id: session.id,
          name: profile.name || session.name,
          email: profile.email || session.email,
          title: session.title,
          access_token: session.accessToken,
          verification_status: profile.verification_status,
          license_number: profile.license_number,
          verification_rejection_reason: profile.verification_rejection_reason,
        };
        enterAsProvider(identity);
        setCheckedDoctorId(doctorId);
      })
      .catch(() => {
        if (cancelled) return;
        setCheckedDoctorId(doctorId);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.id, session?.role, session?.accessToken]);

  if (!ready) return <BootSpinner />;
  if (!session) return <ContinueAsScreen key="continue" />;
  if (session.role === "patient") return <MainNavigation key="patient" />;
  if (session.role === "doctor") {
    if (checkedDoctorId !== session.id) return <BootSpinner />;
    if (session.verificationStatus !== "approved") {
      return <DoctorVerificationScreen key={`verify-${session.id}`} />;
    }
  }
  return <ProviderNavigation key={`provider-${session.id}`} />;
}
