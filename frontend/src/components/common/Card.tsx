import React from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { Card as PaperCard } from "react-native-paper";
import { colors, radii } from "../../styles/colors";

type CardProps = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
};

const Card: React.FC<CardProps> = ({ children, style, onPress, contentStyle }) => {
  return (
    <PaperCard
      mode="elevated"
      style={[styles.card, style]}
      onPress={onPress}
      elevation={2}
    >
      <PaperCard.Content style={[styles.content, contentStyle]}>
        {children}
      </PaperCard.Content>
    </PaperCard>
  );
};

export default Card;

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
  },
  content: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
});
