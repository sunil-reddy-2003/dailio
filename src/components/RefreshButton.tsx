import React, { useCallback, useEffect, useState } from "react";
import { Pressable } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { RefreshCw } from "lucide-react-native";
import { hexToRgba } from "../theme/themes";
import { useTheme } from "../theme/useTheme";

export default function RefreshButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  const rotation = useSharedValue(0);
  const [spinCount, setSpinCount] = useState(0);

  useEffect(() => {
    if (spinCount === 0) return;
    rotation.value = withTiming(spinCount * 180, {
      duration: 320,
      easing: Easing.out(Easing.cubic),
    });
  }, [rotation, spinCount]);

  const handlePress = useCallback(() => {
    setSpinCount((c) => c + 1);
    onPress();
  }, [onPress]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <Pressable
      className="h-11 w-11 items-center justify-center rounded-2xl active:scale-95"
      style={{
        backgroundColor: hexToRgba(theme.surface, 0.48),
      }}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel="Refresh and go to today"
    >
      <Animated.View style={iconStyle}>
        <RefreshCw size={17} color={theme.charcoal} />
      </Animated.View>
    </Pressable>
  );
}
