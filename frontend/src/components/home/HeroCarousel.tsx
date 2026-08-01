import React, { useRef, useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  useWindowDimensions,
  Animated,
  Easing,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../styles/colors";

const data = [
  {
    id: "1",
    title: "Care that fits your life",
    subtitle: "Book trusted doctors in a few taps",
  },
  {
    id: "2",
    title: "See a doctor today",
    subtitle: "Video, clinic, or at-home visits",
  },
  {
    id: "3",
    title: "Your health, organized",
    subtitle: "Prescriptions and reports in one place",
  },
];

const HeroCarousel = () => {
  const flatListRef = useRef<FlatList<(typeof data)[number]> | null>(null);
  const currentIndex = useRef(0);
  const [index, setIndex] = useState(0);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;

  const startProgress = () => {
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 3500,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start(() => {
      goToNextSlide();
    });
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
    <View style={[styles.container, { paddingTop: insets.top + 52 }]}>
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
          <View style={[styles.slide, { width }]}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.subtitle}>{item.subtitle}</Text>
          </View>
        )}
      />

      <View style={styles.dots}>
        {data.map((_, i) => {
          const widthAnim =
            i === index
              ? progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, 22],
                })
              : i < index
                ? 22
                : 8;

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
    minHeight: 220,
    backgroundColor: colors.secondary,
    paddingBottom: 24,
  },
  slide: {
    paddingHorizontal: 24,
    paddingTop: 4,
    justifyContent: "center",
  },
  title: {
    color: colors.white,
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.5,
    lineHeight: 32,
    maxWidth: 280,
  },
  subtitle: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 15,
    marginTop: 8,
    lineHeight: 22,
    maxWidth: 260,
  },
  dots: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    marginTop: 18,
    gap: 6,
  },
  dot: {
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  dotActive: {
    backgroundColor: colors.white,
  },
});
