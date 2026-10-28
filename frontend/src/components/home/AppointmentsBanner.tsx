import React from "react";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import PromoBanner from "./PromoBanner";

const AppointmentsBanner = () => {
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList, "HomeMain">>();

  return (
    <PromoBanner
      variant="ocean"
      icon="calendar-clock"
      kicker="Your schedule"
      title="Know your appointments"
      subtitle="Past and upcoming visits with doctor notes in one place"
      cta="View appointments"
      onPress={() => navigation.navigate("AppointmentsHistory")}
    />
  );
};

export default AppointmentsBanner;
