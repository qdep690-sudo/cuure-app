import React from "react";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import PromoBanner from "./PromoBanner";

const ConsultBanner = () => {
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList, "HomeMain">>();

  return (
    <PromoBanner
      variant="ocean"
      icon="map-marker-radius"
      kicker="Near you"
      title="Book appointment"
      subtitle="Find doctors and nurses serving your area"
      cta="Book appointment"
      onPress={() => navigation.navigate("NearbyProviders")}
    />
  );
};

export default ConsultBanner;
