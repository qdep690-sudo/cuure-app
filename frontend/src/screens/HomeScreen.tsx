import React, { useState } from "react";
import { ScrollView, View, StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";

import TopBar from "../components/home/TopBar";
import HeroCarousel from "../components/home/HeroCarousel";
import QuickActions from "../components/home/QuickActions";
import ConsultBanner from "../components/home/ConsultBanner";
import AppointmentsBanner from "../components/home/AppointmentsBanner";
import UpcomingAppointmentCard from "../components/home/UpcomingAppointmentCard";
import ConsultForGrid from "../components/home/ConsultForGrid";
import WhatsAppHelpBar from "../components/home/WhatsAppHelpBar";
import HealthStoryBot from "../components/common/HealthStoryBot";
import FloatingCallFab from "../components/common/FloatingCallFab";
import { useResponsive } from "../styles/responsive";

const HomeScreen = () => {
  const theme = useTheme();
  const layout = useResponsive();
  const [isScrolled, setIsScrolled] = useState(false);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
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

        <View
          style={[
            styles.bodyContent,
            {
              paddingHorizontal: layout.pad,
              maxWidth: layout.maxWidth,
              width: "100%",
              alignSelf: "center",
            },
          ]}
        >
          <QuickActions />
          <UpcomingAppointmentCard />
          <ConsultForGrid />
          <View style={[styles.bannerRow, layout.isMdUp && styles.bannerRowWide]}>
            <View style={[styles.bannerCell, layout.isMdUp && styles.bannerCellWide]}>
              <AppointmentsBanner />
            </View>
            <View style={[styles.bannerCell, layout.isMdUp && styles.bannerCellWide]}>
              <ConsultBanner />
            </View>
          </View>
          <WhatsAppHelpBar />
        </View>
      </ScrollView>

      <FloatingCallFab mode="emergency" stackIndex={1} />
      <HealthStoryBot />
    </View>
  );
};

export default HomeScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  fixedTopBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  scrollContent: {
    paddingBottom: 120,
  },
  bodyContent: {
    paddingTop: 4,
  },
  bannerRow: {
    marginTop: 24,
    gap: 16,
    width: "100%",
  },
  bannerRowWide: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  bannerCell: {
    width: "100%",
  },
  bannerCellWide: {
    width: undefined,
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
  },
});
