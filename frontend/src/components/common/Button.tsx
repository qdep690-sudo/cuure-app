import React from "react";
import { Button as PaperButton } from "react-native-paper";

interface Props {
  title: string;
  onPress?: () => void;
  mode?: "contained" | "outlined" | "text" | "elevated" | "contained-tonal";
  loading?: boolean;
  disabled?: boolean;
}

const Button: React.FC<Props> = ({
  title,
  onPress,
  mode = "contained",
  loading,
  disabled,
}) => {
  return (
    <PaperButton
      mode={mode}
      onPress={onPress}
      loading={loading}
      disabled={disabled}
      style={{ borderRadius: 12 }}
      contentStyle={{ paddingVertical: 6 }}
      labelStyle={{ fontWeight: "700", letterSpacing: 0.2 }}
    >
      {title}
    </PaperButton>
  );
};

export default Button;
