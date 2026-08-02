import React from "react";
import { ActivityIndicator, View } from "react-native";
import { useSession } from "../context/SessionContext";
import ContinueAsScreen from "../screens/ContinueAsScreen";
import MainNavigation from "./MainNavigation";
import ProviderNavigation from "./ProviderNavigation";
import { colors } from "../styles/colors";

/**
 * Routes by session role:
 * - none → Continue as (patient / doctor / care)
 * - patient → patient tabs (book doctors & care)
 * - doctor | care → provider inbox (see bookings)
 */
export default function RootNavigator() {
  const { session, ready } = useSession();

  if (!ready) {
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

  if (!session) return <ContinueAsScreen key="continue" />;
  if (session.role === "patient") return <MainNavigation key="patient" />;
  return <ProviderNavigation key={`provider-${session.id}`} />;
}
