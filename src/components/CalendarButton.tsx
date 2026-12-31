import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { CalendarDays } from "lucide-react-native";
import { hexToRgba } from "../theme/themes";
import { useTheme } from "../theme/useTheme";

export default function CalendarButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  const sweep = useSharedValue(0);
  const sweepOpacity = useSharedValue(0);
  const [sweepKey, setSweepKey] = useState(0);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (openTimer.current) clearTimeout(openTimer.current);
    };
  }, []);

  useEffect(() => {
    if (sweepKey === 0) return;
    sweep.value = 0;
    sweepOpacity.value = 1;
    sweep.value = withTiming(1, {
      duration: 360,
      easing: Easing.out(Easing.cubic),
    });
    sweepOpacity.value = withTiming(0, {
      duration: 420,
      easing: Easing.in(Easing.quad),
    });
  }, [sweep, sweepKey, sweepOpacity]);

  const handlePress = useCallback(() => {
    setSweepKey((k) => k + 1);
    if (openTimer.current) clearTimeout(openTimer.current);
    openTimer.current = setTimeout(() => {
      openTimer.current = null;
      onPress();
    }, 380);
  }, [onPress]);

  const sweepStyle = useAnimatedStyle(() => ({
    opacity: sweepOpacity.value,
    transform: [{ scale: sweep.value * 12 }],
  }));

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel="Open calendar"
      className="relative h-11 overflow-hidden active:scale-95"
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        minWidth: 108,
        paddingHorizontal: 14,
        borderRadius: 16,
        backgroundColor: theme.charcoal,
        borderWidth: 1,
        borderColor: hexToRgba(theme.surface, 0.25),
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            right: -12,
            bottom: -12,
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: theme.slate,
          },
          sweepStyle,
        ]}
      />
      <CalendarDays size={17} color={theme.surface} style={{ marginRight: 7 }} />
      <Text style={{ fontSize: 12.5, fontWeight: "700", color: theme.surface }}>Calendar</Text>
    </Pressable>
  );
}
