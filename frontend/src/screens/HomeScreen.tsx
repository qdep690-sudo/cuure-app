import React, { useState } from "react";
import { ScrollView, View, StyleSheet } from "react-native";

import TopBar from "../components/home/TopBar";
import HeroCarousel from "../components/home/HeroCarousel";
import QuickActions from "../components/home/QuickActions";
import ConsultBanner from "../components/home/ConsultBanner";
import ConsultForGrid from "../components/home/ConsultForGrid";
import WhatsAppHelpBar from "../components/home/WhatsAppHelpBar";
import HealthStoryBot from "../components/common/HealthStoryBot";
import { colors } from "../styles/colors";

const HomeScreen = () => {
  const [isScrolled, setIsScrolled] = useState(false);

  return (
    <View style={styles.container}>
      <View style={styles.fixedTopBar}>
        <TopBar scrolled={isScrolled} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        onScroll={(event) => {
          const offsetY = event.nativeEvent.contentOffset.y;
          setIsScrolled(offsetY > 4);
        }}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
        <HeroCarousel />

        <View style={styles.bodyContent}>
          <QuickActions />
          <ConsultForGrid />
          <ConsultBanner />
          <WhatsAppHelpBar />
        </View>
      </ScrollView>

      <HealthStoryBot />
    </View>
  );
};

export default HomeScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  fixedTopBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  bodyContent: {
    paddingHorizontal: 18,
  },
});
