import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import HamburgerMenu, {
  type HamburgerMenuItemId,
} from "../common/HamburgerMenu";
import DoctorSearchModal from "../../screens/Doctorsearchmodal";
import { colors } from "../../styles/colors";

export type MainTabParamList = {
  Home: undefined;
  Doctor: undefined;
  Profile: undefined;
};

interface TopBarProps {
  scrolled?: boolean;
}

const TopBar: React.FC<TopBarProps> = ({ scrolled = false }) => {
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const navigation =
    useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const tabNavigation =
    navigation.getParent<BottomTabNavigationProp<MainTabParamList>>();

  const handleMenuItem = useCallback(
    (id: HamburgerMenuItemId) => {
      switch (id) {
        case "patient":
          navigation.navigate("HomeMain");
          break;
        case "doctor":
          tabNavigation?.navigate("Doctor");
          break;
        case "payment":
          Alert.alert("Payment", "Payment flows will be available here.");
          break;
        case "nursing":
          Alert.alert("Nursing", "Nursing services will be available here.");
          break;
        case "records":
          tabNavigation?.navigate("Profile");
          break;
        case "reports":
          navigation.navigate("PrescriptionsReports");
          break;
        case "logout":
          Alert.alert("Logout", "You have been logged out.");
          break;
        default:
          break;
      }
    },
    [navigation, tabNavigation]
  );

  const iconColor = scrolled ? colors.text : colors.white;

  return (
    <View
      style={[
        styles.container,
        { paddingTop: Math.max(insets.top, 12) },
        scrolled && styles.containerScrolled,
      ]}
    >
      <TouchableOpacity
        onPress={() => setMenuOpen(true)}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        accessibilityRole="button"
        accessibilityLabel="Open menu"
        style={styles.iconBtn}
      >
        <Ionicons name="menu-outline" size={24} color={iconColor} />
      </TouchableOpacity>

      <Text style={[styles.name, scrolled && styles.nameScrolled]}>Cuure</Text>

      <View style={styles.rightActions}>
        <TouchableOpacity
          onPress={() => setSearchOpen(true)}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityLabel="Search doctors"
          style={styles.iconBtn}
        >
          <Ionicons name="search-outline" size={22} color={iconColor} />
        </TouchableOpacity>
      </View>

      <HamburgerMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        onItemPress={handleMenuItem}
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
  container: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingBottom: 12,
    backgroundColor: "transparent",
  },
  containerScrolled: {
    backgroundColor: colors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 18,
    letterSpacing: 0.4,
  },
  nameScrolled: {
    color: colors.text,
  },
  rightActions: {
    flexDirection: "row",
    alignItems: "center",
    minWidth: 36,
  },
});
