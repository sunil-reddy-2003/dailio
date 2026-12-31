import React, { memo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useAuth } from "../features/user/context/AuthContext";
import { getThemeById } from "../theme/themes";

interface ScreenGradientBackgroundProps {
  width?: number;
  height?: number;
}

/**
 * Full-screen descending gradient background driven by the active user theme.
 * Implemented with react-native-svg so no extra native module is required.
 */
function ScreenGradientBackground({ width, height }: ScreenGradientBackgroundProps = {}) {
  const { preferences } = useAuth();
  const theme = getThemeById(preferences.themeId);
  const hasExplicitSize = width !== undefined && height !== undefined && width > 0 && height > 0;

  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: theme.gradientBottom }]}
      pointerEvents="none"
    >
      <Svg
        width={hasExplicitSize ? width : "100%"}
        height={hasExplicitSize ? height : "100%"}
        preserveAspectRatio="none"
      >
        <Defs>
          <LinearGradient id={`dailio-screen-bg-${theme.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={theme.gradientTop} />
            <Stop offset="52%" stopColor={theme.gradientMid} />
            <Stop offset="100%" stopColor={theme.gradientBottom} />
          </LinearGradient>
        </Defs>
        <Rect
          x="0"
          y="0"
          width={hasExplicitSize ? width : "100%"}
          height={hasExplicitSize ? height : "100%"}
          fill={`url(#dailio-screen-bg-${theme.id})`}
        />
      </Svg>
    </View>
  );
}

export default memo(ScreenGradientBackground);
