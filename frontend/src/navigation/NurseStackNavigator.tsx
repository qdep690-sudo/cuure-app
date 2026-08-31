import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import NurseScreen from "../screens/NurseScreen";
import NurseAvailabilityScreen from "../screens/NurseAvailability";
import NurseBookingScreen from "../screens/NurseBooking";
import type { Nurse } from "../services/nurseApi";
import type { CareLocation, CarePackage } from "../data/careOptions";

export type NurseStackParamList = {
  NurseHome: undefined;
  NurseAvailability: { nurseId: string; nurse?: Nurse };
  NurseBooking: {
    nurse: Nurse;
    dateKey: string;
    slotLabel: string;
    careLocation: CareLocation;
    careNeedIds?: string[];
    carePackage?: CarePackage;
  };
};

const Stack = createNativeStackNavigator<NurseStackParamList>();

export default function NurseStackNavigator() {
  return (
    <Stack.Navigator initialRouteName="NurseHome">
      <Stack.Screen name="NurseHome" component={NurseScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="NurseAvailability"
        component={NurseAvailabilityScreen}
        options={{ title: "Care availability" }}
      />
      <Stack.Screen
        name="NurseBooking"
        component={NurseBookingScreen}
        options={{ title: "Care booking", headerShown: false }}
      />
    </Stack.Navigator>
  );
}
