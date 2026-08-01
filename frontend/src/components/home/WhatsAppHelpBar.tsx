import React from "react";
import { Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../styles/colors";
import { radii } from "../../styles/spacing";

const WhatsAppHelpBar = () => {
  const phone = "7483068353";

  const openWhatsApp = () => {
    const webUrl = `https://wa.me/91${phone}`;

    if (Platform.OS === "web") {
      // On web, must call openURL synchronously inside the tap handler
      // or the browser treats it as a blocked popup
      Linking.openURL(webUrl);
      return;
    }

    // Native: prefer deep link, fall back to web
    const waUrl = `whatsapp://send?phone=91${phone}`;
    Linking.canOpenURL(waUrl)
      .then((supported) => Linking.openURL(supported ? waUrl : webUrl))
      .catch(() => Linking.openURL(webUrl));
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={styles.container}
      onPress={openWhatsApp}
    >
      <View style={styles.iconWrap}>
        <Ionicons name="logo-whatsapp" size={20} color={colors.success} />
      </View>
      <Text style={styles.text}>Need help? Message us</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );
};

export default WhatsAppHelpBar;

const styles = StyleSheet.create({
  container: {
    marginTop: 20,
    marginBottom: 8,
    borderRadius: radii.md,
    minHeight: 54,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 12,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },
});
