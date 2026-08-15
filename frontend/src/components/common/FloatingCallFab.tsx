import React, { useRef } from "react";
import {
  Animated,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors } from "../../styles/colors";

export const SUPPORT_PHONE = "7483068353";

const FAB_SIZE = 50;
const EDGE = 16;
/** Space above tab bar for the lower (chat) FAB */
export const FAB_STACK_BOTTOM = 112;
/** Gap between stacked FABs */
export const FAB_STACK_GAP = 12;

type Mode = "emergency" | "support" | "whatsapp";

type Props = {
  /**
   * emergency / whatsapp = patient (green, above chatbot)
   * support = doctor/care (green/help, bottom-right alone or above nothing)
   */
  mode?: Mode;
  /**
   * 0 = bottom of stack (same row as chatbot default)
   * 1 = one slot above chatbot (phone on website layout)
   */
  stackIndex?: number;
};

async function openTel(phone: string) {
  const tel = `tel:${phone}`;
  try {
    if (Platform.OS === "web") {
      window.location.href = tel;
      return;
    }
    await Linking.openURL(tel);
  } catch {
    if (Platform.OS === "web") window.alert(`Call ${phone}`);
  }
}

async function openWhatsApp(phone: string) {
  const waUrl = `whatsapp://send?phone=91${phone}`;
  const webUrl = `https://wa.me/91${phone}`;
  try {
    const supported = await Linking.canOpenURL(waUrl);
    await Linking.openURL(supported ? waUrl : webUrl);
  } catch {
    await Linking.openURL(webUrl);
  }
}

/**
 * Fixed bottom-right floating call / WhatsApp button.
 * Stacks above the health chatbot when stackIndex=1 (website layout).
 */
export default function FloatingCallFab({
  mode = "whatsapp",
  stackIndex = 1,
}: Props) {
  const { height: screenH } = useWindowDimensions();
  const pulse = useRef(new Animated.Value(1)).current;

  const bottom =
    FAB_STACK_BOTTOM + stackIndex * (FAB_SIZE + FAB_STACK_GAP);

  React.useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.05,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  const onPress = () => {
    if (mode === "whatsapp") {
      openWhatsApp(SUPPORT_PHONE);
      return;
    }
    openTel(SUPPORT_PHONE);
  };

  const icon =
    mode === "support"
      ? ("headset" as const)
      : mode === "emergency"
        ? ("phone-alert" as const)
        : ("whatsapp" as const);

  const a11y =
    mode === "support"
      ? `Support call ${SUPPORT_PHONE}`
      : mode === "emergency"
        ? `Emergency call ${SUPPORT_PHONE}`
        : `WhatsApp ${SUPPORT_PHONE}`;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.fabWrap,
        {
          right: EDGE,
          bottom: Math.min(bottom, Math.max(EDGE, screenH - FAB_SIZE - EDGE)),
          transform: [{ scale: pulse }],
        },
      ]}
    >
      <Pressable
        onPress={onPress}
        style={[
          styles.fabBubble,
          mode === "support"
            ? styles.supportBubble
            : mode === "emergency"
              ? styles.emergencyBubble
              : styles.phoneBubble,
        ]}
        accessibilityRole="button"
        accessibilityLabel={a11y}
      >
        <MaterialCommunityIcons name={icon} size={24} color="#fff" />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fabWrap: {
    position: "absolute",
    width: FAB_SIZE,
    height: FAB_SIZE,
    zIndex: 998,
  },
  fabBubble: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 10,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  phoneBubble: {
    backgroundColor: "#25D366",
    shadowColor: "#25D366",
  },
  emergencyBubble: {
    backgroundColor: "#EF4444",
    shadowColor: "#EF4444",
  },
  supportBubble: {
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
  },
});
