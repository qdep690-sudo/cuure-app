import React, { useCallback, useState } from "react";
import { View, StyleSheet } from "react-native";
import { Appbar, Text, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import HamburgerMenu, {
  type HamburgerMenuItemId,
} from "../common/HamburgerMenu";
import DoctorSearchModal from "../../screens/Doctorsearchmodal";
import { useSession } from "../../context/SessionContext";
import InfoSheet from "../common/InfoSheet";
import { confirmAction } from "../../utils/notify";

export type MainTabParamList = {
  Home: undefined;
  Doctor: undefined;
  Care: undefined;
  Services: undefined;
  Profile: undefined;
};

interface TopBarProps {
  scrolled?: boolean;
}

const TopBar: React.FC<TopBarProps> = ({ scrolled = false }) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [paymentInfoOpen, setPaymentInfoOpen] = useState(false);
  const { switchAccount } = useSession();
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const tabNavigation =
    navigation.getParent<BottomTabNavigationProp<MainTabParamList>>();

  const requestSwitchAccount = useCallback(async () => {
    const ok = await confirmAction({
      title: "Switch account",
      message: "Return to Continue as?",
      confirmText: "Switch",
      destructive: true,
    });
    if (ok) switchAccount();
  }, [switchAccount]);

  const handleMenuItem = useCallback(
    (id: HamburgerMenuItemId) => {
      switch (id) {
        case "patient":
          navigation.navigate("HomeMain");
          break;
        case "doctor":
          tabNavigation?.navigate("Doctor");
          break;
        case "services":
          tabNavigation?.navigate("Services");
          break;
        case "payment":
          setPaymentInfoOpen(true);
          break;
        case "nursing":
          tabNavigation?.navigate("Care");
          break;
        case "records":
          tabNavigation?.navigate("Profile");
          break;
        case "reports":
          navigation.navigate("PrescriptionsReports");
          break;
        case "logout":
          requestSwitchAccount();
          break;
        default:
          break;
      }
    },
    [navigation, tabNavigation, requestSwitchAccount]
  );

  const fg = scrolled ? theme.colors.onSurface : "#FFFFFF";

  return (
    <View
      style={[
        styles.wrap,
        { paddingTop: Math.max(insets.top, 8) },
        scrolled && {
          backgroundColor: theme.colors.background,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.colors.outline,
        },
      ]}
    >
      <Appbar.Header
        style={styles.header}
        statusBarHeight={0}
        mode="center-aligned"
      >
        <Appbar.Action
          icon="menu"
          iconColor={fg}
          onPress={() => setMenuOpen(true)}
          accessibilityLabel="Open menu"
        />
        <Appbar.Content
          title={
            <Text
              variant="titleLarge"
              style={{ color: fg, fontWeight: "700", letterSpacing: -0.5 }}
            >
              Cuure
            </Text>
          }
        />
        <Appbar.Action
          icon="magnify"
          iconColor={fg}
          onPress={() => setSearchOpen(true)}
          accessibilityLabel="Search doctors"
        />
      </Appbar.Header>

      <HamburgerMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        onItemPress={handleMenuItem}
      />

      <InfoSheet
        visible={paymentInfoOpen}
        onClose={() => setPaymentInfoOpen(false)}
        title="Payments"
        message="Bills, receipts and payment methods will be available here soon."
        icon="credit-card-outline"
      />

      <DoctorSearchModal
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
    </View>
  );
};

export default TopBar;

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: "transparent",
  },
  header: {
    backgroundColor: "transparent",
    elevation: 0,
  },
});
