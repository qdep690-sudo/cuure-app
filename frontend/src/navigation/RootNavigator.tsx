
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  View,
  Text,
  Pressable,
} from "react-native";

import { useSession } from "../context/SessionContext";
import ContinueAsScreen from "../screens/ContinueAsScreen";
import DoctorVerificationScreen from "../screens/DoctorVerificationScreen";
import NurseVerificationScreen from "../screens/NurseVerificationScreen";
import PrivacyOnboardingScreen from "../screens/PrivacyOnboardingScreen";
import MainNavigation from "./MainNavigation";
import ProviderNavigation from "./ProviderNavigation";
import { colors } from "../styles/colors";

import {
  getCareVerification,
  getDoctorVerification,
} from "../services/providerApi";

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

function ApprovalWelcomeScreen({
  onContinue,
}: {
  onContinue: () => void;
}) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#F8FAFC",
        justifyContent: "center",
        alignItems: "center",
        padding: 28,
      }}
    >
      <View
        style={{
          width: 100,
          height: 100,
          borderRadius: 50,
          backgroundColor: "#DCFCE7",
          justifyContent: "center",
          alignItems: "center",
          marginBottom: 24,
        }}
      >
        <Text style={{ fontSize: 52, color: "#15803D" }}>✓</Text>
      </View>

      <Text
        style={{
          fontSize: 27,
          fontWeight: "bold",
          color: "#123B65",
          textAlign: "center",
          marginBottom: 12,
        }}
      >
        Congratulations!
      </Text>

      <Text
        style={{
          fontSize: 17,
          fontWeight: "600",
          color: "#334155",
          textAlign: "center",
          marginBottom: 10,
        }}
      >
        Your verification has been approved.
      </Text>

      <Text
        style={{
          fontSize: 15,
          color: "#64748B",
          textAlign: "center",
          lineHeight: 23,
          marginBottom: 32,
        }}
      >
        Welcome to Cuure Health! Your account is now verified. You can access
        your dashboard and start using the platform.
      </Text>

      <Pressable
        onPress={onContinue}
        style={{
          backgroundColor: "#1769AA",
          paddingVertical: 16,
          paddingHorizontal: 32,
          borderRadius: 12,
          width: "100%",
          alignItems: "center",
        }}
      >
        <Text
          style={{
            color: "#FFFFFF",
            fontSize: 16,
            fontWeight: "bold",
          }}
        >
          Go to Home
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * Routes by session role:
 * - none → Continue as (patient / doctor / care)
 * - patient → patient tabs
 * - doctor (not approved) → doctor verification
 * - care (not approved) → nurse/caretaker verification
 * - newly approved provider → approval welcome screen
 * - approved provider → provider app
 */
export default function RootNavigator() {
  const {
    session,
    ready,
    enterAsProvider,
    dismissApprovalWelcome,
  } = useSession();

  const [checkedDoctorId, setCheckedDoctorId] = useState<string | null>(null);
  const [checkedCareId, setCheckedCareId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!session || session.role !== "doctor") {
      setCheckedDoctorId(null);
    } else {
      const doctorId = session.id;

      getDoctorVerification(session.accessToken)
        .then((profile) => {
          if (cancelled) return;

          enterAsProvider({
            role: "doctor",
            id: session.id,
            name: profile.name || session.name,
            email: profile.email || session.email,
            title: session.title,
            access_token: session.accessToken,
            verification_status: profile.verification_status,
            license_number: profile.license_number,
            verification_rejection_reason:
              profile.verification_rejection_reason,
          });

          setCheckedDoctorId(doctorId);
        })
        .catch(() => {
          if (!cancelled) {
            setCheckedDoctorId(doctorId);
          }
        });
    }

    if (!session || session.role !== "care") {
      setCheckedCareId(null);
    } else {
      const careId = session.id;

      getCareVerification(session.accessToken)
        .then((profile) => {
          if (!cancelled) {
            enterAsProvider({
              role: "care",
              id: session.id,
              name: profile.name || session.name,
              email: profile.email || session.email,
              title: profile.role || session.title,
              access_token: session.accessToken,
              verification_status: profile.verification_status,
              verification_rejection_reason:
                profile.verification_rejection_reason,
            });

            setCheckedCareId(careId);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setCheckedCareId(careId);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [session?.id, session?.role, session?.accessToken]);

  if (!ready) {
    return <BootSpinner />;
  }

  if (!session) {
    return <ContinueAsScreen key="continue" />;
  }

  if (session.role === "patient") {
    // Login succeeded; DPDP consent setup is a separate step so missing
    // consent never blocks authentication itself.
    if (session.privacyOnboardingRequired) {
      return <PrivacyOnboardingScreen key={`onboarding-${session.id}`} />;
    }
    return <MainNavigation key="patient" />;
  }

  if (session.role === "doctor") {
    if (checkedDoctorId !== session.id) {
      return <BootSpinner />;
    }

    if (session.verificationStatus !== "approved") {
      return <DoctorVerificationScreen key={`verify-${session.id}`} />;
    }
  }

  if (session.role === "care") {
    if (checkedCareId !== session.id) {
      return <BootSpinner />;
    }

    if (session.verificationStatus !== "approved") {
      return <NurseVerificationScreen key={`verify-care-${session.id}`} />;
    }
  }

  if (session.approvalWelcomePending) {
    return (
      <ApprovalWelcomeScreen
        onContinue={dismissApprovalWelcome}
      />
    );
  }

  return <ProviderNavigation key={`provider-${session.id}`} />;
}
