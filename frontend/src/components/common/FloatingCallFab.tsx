import React, { useRef } from "react";
import {
  Animated,
  Linking,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors } from "../../styles/colors";

export const SUPPORT_PHONE = "7483068353";

const FAB_SIZE = 60;
const EDGE = 12;
const TAB_CLEARANCE = 100;

type Mode = "emergency" | "support";

type Props = {
  /** Patient: emergency. Doctor / caretaker: support. */
  mode?: Mode;
  /** Prefer left so it doesn't cover the health-story bot on the right. */
  side?: "left" | "right";
};

async function dial(phone: string) {
  const tel = `tel:${phone}`;
  try {
    if (Platform.OS === "web") {
      window.location.href = tel;
      return;
    }
    await Linking.openURL(tel);
  } catch {
    if (Platform.OS === "web") {
      window.alert(`Call ${phone}`);
    }
  }
}

/**
 * Floating call button (draggable), same idea as the health-story cat bot.
 */
export default function FloatingCallFab({
  mode = "emergency",
  side = "left",
}: Props) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const isEmergency = mode === "emergency";

  const defaultX =
    side === "left"
      ? EDGE + 8
      : Math.max(EDGE, screenW - FAB_SIZE - 20);
  const defaultY = Math.max(EDGE, screenH - FAB_SIZE - TAB_CLEARANCE);

  const pan = useRef(new Animated.ValueXY({ x: defaultX, y: defaultY })).current;
  const lastPos = useRef({ x: defaultX, y: defaultY });
  const dragged = useRef(false);
  const pulse = useRef(new Animated.Value(1)).current;

  React.useEffect(() => {
    const nextX =
      side === "left"
        ? Math.min(lastPos.current.x, screenW / 2)
        : Math.min(lastPos.current.x, screenW - FAB_SIZE - EDGE);
    const nextY = Math.min(lastPos.current.y, screenH - FAB_SIZE - EDGE);
    const clamped = {
      x: Math.max(EDGE, nextX),
      y: Math.max(EDGE, nextY),
    };
    lastPos.current = clamped;
    pan.setValue(clamped);
  }, [screenW, screenH, pan, side]);

  React.useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.06,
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

  const clamp = (x: number, y: number) => ({
    x: Math.min(Math.max(EDGE, x), screenW - FAB_SIZE - EDGE),
    y: Math.min(Math.max(EDGE, y), screenH - FAB_SIZE - EDGE),
  });

  const dialRef = useRef(() => dial(SUPPORT_PHONE));
  dialRef.current = () => dial(SUPPORT_PHONE);
  const clampRef = useRef(clamp);
  clampRef.current = clamp;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
      onPanResponderGrant: () => {
        dragged.current = false;
        pan.setOffset({ x: lastPos.current.x, y: lastPos.current.y });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: (_, g) => {
        if (Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6) dragged.current = true;
        pan.setValue({ x: g.dx, y: g.dy });
      },
      onPanResponderRelease: (_, g) => {
        pan.flattenOffset();
        const next = clampRef.current(
          lastPos.current.x + g.dx,
          lastPos.current.y + g.dy
        );
        lastPos.current = next;
        Animated.spring(pan, {
          toValue: next,
          useNativeDriver: false,
          friction: 7,
          tension: 80,
        }).start();
        if (!dragged.current) dialRef.current();
      },
    })
  ).current;

  const label = isEmergency ? "SOS" : "Help";
  const a11y = isEmergency
    ? `Emergency call ${SUPPORT_PHONE}`
    : `Support call ${SUPPORT_PHONE}`;

  return (
    <Animated.View
      style={[
        styles.fabWrap,
        {
          transform: [
            { translateX: pan.x },
            { translateY: pan.y },
            { scale: pulse },
          ],
        },
      ]}
      {...panResponder.panHandlers}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <View
        style={[
          styles.fabBubble,
          isEmergency ? styles.emergencyBubble : styles.supportBubble,
        ]}
      >
        <MaterialCommunityIcons
          name={isEmergency ? "phone-alert" : "headset"}
          size={26}
          color="#fff"
        />
        <Text style={styles.fabLabel}>{label}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fabWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    width: FAB_SIZE,
    height: FAB_SIZE,
    zIndex: 998,
  },
  fabBubble: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 10,
  },
  emergencyBubble: {
    backgroundColor: "#EF4444",
    shadowColor: "#EF4444",
  },
  supportBubble: {
    backgroundColor: colors.secondary,
    shadowColor: colors.secondary,
  },
  fabLabel: {
    marginTop: 1,
    fontSize: 9,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 0.3,
  },
});
