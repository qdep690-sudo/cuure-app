import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import HomeScreen from "../screens/HomeScreen";
import PrescriptionsReportsScreen from "../screens/PrescriptionsReportsScreen";
import AppointmentsHistoryScreen from "../screens/AppointmentsHistoryScreen";
import DoctorsBySpecializationScreen from "../screens/Doctorsbyspecializationscreen";
import RescheduleScreen from "../screens/RescheduleScreen";
import NearbyProvidersScreen from "../screens/NearbyProvidersScreen";
import PrivacySettingsScreen from "../screens/PrivacySettingsScreen";
import type { PatientBooking } from "../services/bookingApi";
import { brandedHeader } from "./headerOptions";

export type HomeStackParamList = {
  HomeMain: undefined;
  PrescriptionsReports: undefined;
  AppointmentsHistory: undefined;
  DoctorsBySpecialization: { specialization: string };
  Reschedule: { booking: PatientBooking };
  NearbyProviders: undefined;
  PrivacySettings: undefined;
};

const Stack = createNativeStackNavigator<HomeStackParamList>();

const HomeStackNavigator = () => {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="HomeMain"
        component={HomeScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PrescriptionsReports"
        component={PrescriptionsReportsScreen}
        options={{
          ...brandedHeader,
          title: "Prescriptions & Reports",
        }}
      />
      <Stack.Screen
        name="AppointmentsHistory"
        component={AppointmentsHistoryScreen}
        options={{
          ...brandedHeader,
          title: "Know your appointments",
        }}
      />
      <Stack.Screen
        name="DoctorsBySpecialization"
        component={DoctorsBySpecializationScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Reschedule"
        component={RescheduleScreen}
        options={{
          ...brandedHeader,
          title: "Reschedule",
        }}
      />
      <Stack.Screen
        name="NearbyProviders"
        component={NearbyProvidersScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PrivacySettings"
        component={PrivacySettingsScreen}
        options={{ ...brandedHeader, title: "Privacy & Data Settings" }}
      />
    </Stack.Navigator>
  );
};

export default HomeStackNavigator;
