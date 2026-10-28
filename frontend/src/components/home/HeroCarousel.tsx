import React, { useRef, useState, useEffect } from "react";
import {
  View,
  StyleSheet,
  FlatList,
  useWindowDimensions,
  Animated,
  Easing,
} from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../styles/colors";
import { useResponsive } from "../../styles/responsive";

const data = [
  {
    id: "1",
    eyebrow: "Cuure",
    title: "Healthcare,\nwithout the hassle",
    subtitle: "Book trusted doctors in minutes",
    icon: "heart-pulse" as const,
  },
  {
    id: "2",
    eyebrow: "Same day",
    title: "See a doctor\nwhen you need one",
    subtitle: "Video, clinic, or at-home visits",
    icon: "video-outline" as const,
  },
  {
    id: "3",
    eyebrow: "Records",
    title: "Your health,\nall in one place",
    subtitle: "Prescriptions and reports, organized",
    icon: "folder-outline" as const,
  },
];

const HeroCarousel = () => {
  const flatListRef = useRef<FlatList<(typeof data)[number]> | null>(null);
  const currentIndex = useRef(0);
  const [index, setIndex] = useState(0);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const layout = useResponsive();
  // Align hero copy with the centered content column on wide screens.
  const sidePad = Math.max(24, (width - layout.maxWidth) / 2 + layout.pad);
  const progress = useRef(new Animated.Value(0)).current;

  const startProgress = () => {
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 4200,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start(() => goToNextSlide());
  };

  const goToNextSlide = () => {
    const nextIndex = (currentIndex.current + 1) % data.length;
    flatListRef.current?.scrollToOffset({
      offset: nextIndex * width,
      animated: true,
    });
    currentIndex.current = nextIndex;
    setIndex(nextIndex);
  };

  useEffect(() => {
    startProgress();
  }, [index]);

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top + (layout.isShort ? 52 : 56) },
        layout.isShort && styles.containerShort,
      ]}
    >
      <View style={styles.glow} />
      <View style={styles.glowSoft} />
      <View style={styles.vectorRing} />
      <FlatList
        ref={flatListRef}
        data={data}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        onMomentumScrollEnd={(e) => {
          const newIndex = Math.round(e.nativeEvent.contentOffset.x / width);
          currentIndex.current = newIndex;
          setIndex(newIndex);
        }}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width, paddingHorizontal: sidePad }]}>
            {!layout.isShort && (
              <View style={styles.iconBadge}>
                <MaterialCommunityIcons name={item.icon} size={26} color={colors.primary} />
              </View>
            )}
            <Text variant="labelLarge" style={styles.eyebrow}>
              {item.eyebrow}
            </Text>
            <Text
              variant="displaySmall"
              style={[styles.title, layout.isShort && styles.titleShort, width < 360 && styles.titleNarrow]}
            >
              {item.title}
            </Text>
            <Text variant="bodyLarge" style={styles.subtitle}>
              {item.subtitle}
            </Text>
          </View>
        )}
      />

      <View style={[styles.dots, { paddingHorizontal: sidePad }]}>
        {data.map((_, i) => {
          const widthAnim =
            i === index
              ? progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [10, 28],
                })
              : i < index
                ? 28
                : 10;

          return (
            <Animated.View
              key={i}
              style={[
                styles.dot,
                (i === index || i < index) && styles.dotActive,
                { width: widthAnim },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
};

export default HeroCarousel;

const styles = StyleSheet.create({
  container: {
    minHeight: 320,
    paddingBottom: 40,
    overflow: "hidden",
    backgroundColor: colors.secondary,
  },
  containerShort: {
    minHeight: 0,
    paddingBottom: 36,
  },
  titleShort: {
    fontSize: 26,
    lineHeight: 32,
    maxWidth: 480,
  },
  titleNarrow: {
    fontSize: 30,
    lineHeight: 36,
  },
  glow: {
    position: "absolute",
    right: -48,
    top: 24,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: colors.glow,
  },
  glowSoft: {
    position: "absolute",
    left: -60,
    bottom: -40,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: colors.glowSoft,
  },
  vectorRing: {
    position: "absolute",
    right: 28,
    bottom: 56,
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    borderColor: colors.ring,
  },
  slide: {
    paddingHorizontal: 24,
    paddingTop: 12,
    justifyContent: "center",
  },
  iconBadge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  eyebrow: {
    color: colors.onDarkFaint,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    marginBottom: 12,
  },
  title: {
    color: colors.white,
    fontWeight: "700",
    letterSpacing: -1,
    lineHeight: 40,
    maxWidth: 320,
  },
  subtitle: {
    color: colors.onDarkMuted,
    marginTop: 12,
    maxWidth: 280,
  },
  dots: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    marginTop: 28,
    gap: 6,
  },
  dot: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  dotActive: {
    backgroundColor: colors.white,
  },
});
