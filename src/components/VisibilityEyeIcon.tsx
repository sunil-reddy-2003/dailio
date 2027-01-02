import React, { ComponentRef, useEffect, useRef } from "react";
import LottieView from "lottie-react-native";

// Extracted from react-useanimations@3.1.1/lib/visibility3 (pure Lottie JSON, native via lottie-react-native).
// Frame 0 = open eye, Frame 16 = closed eye.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const VISIBILITY3_LOTTIE = require("../../assets/visibility3.json");

interface VisibilityEyeIconProps {
  /** When true, eye rests open (frame 0). When false, eye rests closed (frame 16). */
  open: boolean;
  size?: number;
  color: string;
  /** Increment to play a quick blink (open -> closed -> open) without changing `open`. */
  blinkKey?: number;
}

export default function VisibilityEyeIcon({
  open,
  size = 24,
  color,
  blinkKey = 0,
}: VisibilityEyeIconProps) {
  const ref = useRef<ComponentRef<typeof LottieView> | null>(null);
  const prevOpen = useRef<boolean | null>(null);
  const prevBlink = useRef(blinkKey);

  useEffect(() => {
    if (prevOpen.current === null) {
      prevOpen.current = open;
      if (!open) {
        ref.current?.play(16, 16);
      }
      return;
    }
    if (prevOpen.current !== open) {
      prevOpen.current = open;
      if (open) {
        ref.current?.play(16, 0);
      } else {
        ref.current?.play(0, 16);
      }
    }
  }, [open]);

  useEffect(() => {
    if (blinkKey === prevBlink.current) return;
    prevBlink.current = blinkKey;
    ref.current?.play(0, 16);
    const timer = setTimeout(() => {
      if (prevOpen.current) {
        ref.current?.play(16, 0);
      }
    }, 340);
    return () => clearTimeout(timer);
  }, [blinkKey]);

  return (
    <LottieView
      ref={ref}
      source={VISIBILITY3_LOTTIE}
      autoPlay={false}
      loop={false}
      speed={blinkKey > 0 ? 1.8 : 1.3}
      renderMode="SOFTWARE"
      colorFilters={[{ keypath: "**", color }]}
      style={{ width: size, height: size, backgroundColor: "transparent" }}
    />
  );
}
