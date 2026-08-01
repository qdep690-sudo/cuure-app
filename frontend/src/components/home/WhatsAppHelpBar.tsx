import React from "react";
import { StyleSheet } from "react-native";
import { List, Surface, useTheme } from "react-native-paper";
import { Linking } from "react-native";

const WhatsAppHelpBar = () => {
  const theme = useTheme();
  const phone = "7483068353";

  const openWhatsApp = async () => {
    const waUrl = `whatsapp://send?phone=91${phone}`;
    const webUrl = `https://wa.me/91${phone}`;
    try {
      const supported = await Linking.canOpenURL(waUrl);
      await Linking.openURL(supported ? waUrl : webUrl);
    } catch {
      await Linking.openURL(webUrl);
    }
  };

  return (
    <Surface style={styles.container} elevation={1}>
      <List.Item
        title="Need help?"
        description="Message us on WhatsApp"
        left={(props) => (
          <List.Icon
            {...props}
            icon="whatsapp"
            color={theme.colors.tertiary}
          />
        )}
        right={(props) => <List.Icon {...props} icon="chevron-right" />}
        onPress={openWhatsApp}
        titleStyle={{ fontWeight: "700" }}
      />
    </Surface>
  );
};

export default WhatsAppHelpBar;

const styles = StyleSheet.create({
  container: {
    marginTop: 20,
    marginBottom: 8,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
});
