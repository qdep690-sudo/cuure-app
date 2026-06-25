import React from "react";
import { Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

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
        <Ionicons name="logo-whatsapp" size={22} color="#16A34A" />
      </View>
      <View style={styles.textWrap}>
        <Text style={styles.text}>Need Help? Message Us</Text>
        {/* <Text style={styles.subText}>WhatsApp: {phone}</Text> */}
      </View>
    </TouchableOpacity>
  );
};

export default WhatsAppHelpBar;

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
    marginBottom: 12,
    borderRadius: 40,
    minHeight: 58,
    backgroundColor: "#DDF4F5",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: { flex: 1 },
  text: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1F2937",
  },
  subText: {
    marginTop: 2,
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600",
  },
});
