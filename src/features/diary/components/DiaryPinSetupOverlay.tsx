import React, { ComponentRef, useCallback, useEffect, useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Lock, Undo2 } from "lucide-react-native";
import ScreenGradientBackground from "../../../components/ScreenGradientBackground";
import VisibilityEyeIcon from "../../../components/VisibilityEyeIcon";
import { hexToRgba } from "../../../theme/themes";
import { useTheme } from "../../../theme/useTheme";

type PinLength = 4 | 6;
type PinStep = "enter" | "confirm";

interface DiaryPinSetupOverlayProps {
  onComplete: (pin: string) => void;
  onClose: () => void;
  onRegisterCloseHandler?: (handler: (() => boolean) | null) => void;
}

export default function DiaryPinSetupOverlay({
  onComplete,
  onClose,
  onRegisterCloseHandler,
}: DiaryPinSetupOverlayProps) {
  const theme = useTheme();
  const windowDims = useWindowDimensions();
  const [containerSize, setContainerSize] = useState({
    width: Math.max(windowDims.width, 1),
    height: Math.max(windowDims.height, 1),
  });
  const [pinLength, setPinLength] = useState<PinLength>(4);
  const [step, setStep] = useState<PinStep>("enter");
  const [firstPin, setFirstPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showDigits, setShowDigits] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<ComponentRef<typeof TextInput> | null>(null);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closingRef = useRef(false);

  const progress = useSharedValue(0);
  const shakeX = useSharedValue(0);
  const pillOffset = useSharedValue(0);
  const [pillWidth, setPillWidth] = useState(0);

  const currentValue = step === "enter" ? firstPin : confirmPin;

  const handleContainerLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setContainerSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      );
    }
  }, []);

  useEffect(() => {
    progress.set(
      withTiming(1, {
        duration: 380,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
      }),
    );
    const timer = setTimeout(() => {
      if (!closingRef.current) inputRef.current?.focus();
    }, 400);
    return () => {
      clearTimeout(timer);
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
  }, [progress]);

  useEffect(() => {
    pillOffset.set(
      withTiming(pinLength === 4 ? 0 : 1, {
        duration: 200,
        easing: Easing.out(Easing.cubic),
      }),
    );
  }, [pillOffset, pinLength]);

  const animateClose = useCallback(
    (afterClose?: () => void) => {
      if (closingRef.current) return;
      closingRef.current = true;
      Keyboard.dismiss();
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      if (afterClose) afterClose();
      else onClose();
    },
    [onClose],
  );

  const goBack = useCallback(() => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (step === "confirm") {
      setStep("enter");
      setConfirmPin("");
      setError(null);
      requestAnimationFrame(() => inputRef.current?.focus());
      return true;
    }
    animateClose();
    return true;
  }, [animateClose, step]);

  const goBackRef = useRef(goBack);
  useEffect(() => {
    goBackRef.current = goBack;
  }, [goBack]);

  useEffect(() => {
    onRegisterCloseHandler?.(() => goBackRef.current());
    return () => onRegisterCloseHandler?.(null);
  }, [onRegisterCloseHandler]);

  const triggerShake = useCallback(() => {
    shakeX.set(
      withSequence(
        withTiming(-10, { duration: 55 }),
        withTiming(10, { duration: 55 }),
        withTiming(-7, { duration: 55 }),
        withTiming(7, { duration: 55 }),
        withTiming(0, { duration: 55 }),
      ),
    );
  }, [shakeX]);

  const handleLengthChange = (next: PinLength) => {
    if (next === pinLength) return;
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setPinLength(next);
    setFirstPin("");
    setConfirmPin("");
    setError(null);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleChangeText = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, pinLength);
    setError(null);
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }

    if (step === "enter") {
      setFirstPin(digits);
      if (digits.length === pinLength) {
        advanceTimerRef.current = setTimeout(() => {
          advanceTimerRef.current = null;
          setConfirmPin("");
          setStep("confirm");
          requestAnimationFrame(() => inputRef.current?.focus());
        }, 180);
      }
      return;
    }

    setConfirmPin(digits);
    if (digits.length === pinLength) {
      if (digits === firstPin) {
        advanceTimerRef.current = setTimeout(() => {
          advanceTimerRef.current = null;
          animateClose(() => onComplete(digits));
        }, 160);
      } else {
        triggerShake();
        setError("PINs don't match. Try again.");
        advanceTimerRef.current = setTimeout(() => {
          advanceTimerRef.current = null;
          setConfirmPin("");
          requestAnimationFrame(() => inputRef.current?.focus());
        }, 420);
      }
    }
  };

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 0.14], "clamp"),
  }));

  // Anchor scale to top-right (W, 0) so open expands diagonally to bottom-left.
  const overlayStyle = useAnimatedStyle(() => {
    const s = interpolate(progress.value, [0, 1], [0.06, 1], "clamp");
    return {
      opacity: interpolate(progress.value, [0, 0.16, 1], [0, 0.94, 1], "clamp"),
      borderBottomLeftRadius: interpolate(progress.value, [0, 0.82, 1], [36, 18, 0], "clamp"),
      transform: [
        { translateX: ((1 - s) * containerSize.width) / 2 },
        { translateY: -((1 - s) * containerSize.height) / 2 },
        { scale: s },
      ],
    };
  });

  const contentFadeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.18, 0.72], [0, 1], "clamp"),
  }));

  const boxesStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  const segmentIndicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillOffset.value * pillWidth }],
  }));

  const boxWidth = pinLength === 4 ? 54 : 46;
  const boxHeight = pinLength === 4 ? 60 : 54;
  const boxGap = pinLength === 4 ? 12 : 8;

  return (
    <View
      onLayout={handleContainerLayout}
      style={{
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 65,
        elevation: 65,
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: "#121212" },
          scrimStyle,
        ]}
      />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { overflow: "hidden" },
          overlayStyle,
        ]}
      >
      <ScreenGradientBackground width={containerSize.width} height={containerSize.height} />

      <Animated.View style={[{ flex: 1 }, contentFadeStyle]}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Top bar */}
        <View
          className="flex-row items-center justify-between px-4 pb-1 pt-2"
          style={{
            backgroundColor: "#FFFFFF",
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: hexToRgba(theme.slate, 0.2),
          }}
        >
          <Pressable
            onPress={() => void goBack()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={step === "confirm" ? "Back to enter PIN" : "Close PIN setup"}
            className="h-10 w-10 items-center justify-center rounded-xl active:opacity-60"
          >
            <Undo2 size={21} color={theme.ink} strokeWidth={2.2} />
          </Pressable>
          <Text className="text-[12px] font-bold" style={{ color: theme.muted }}>
            Step {step === "enter" ? "1" : "2"} of 2
          </Text>
          <View className="h-10 w-10" />
        </View>

        <View className="flex-1 items-center px-6 pt-8">
          <View
            className="mb-5 h-14 w-14 items-center justify-center rounded-[18px]"
            style={{ backgroundColor: hexToRgba(theme.mid, 0.72) }}
          >
            <Lock size={24} color={theme.charcoal} strokeWidth={2} />
          </View>

          <Text className="text-center text-[22px] font-extrabold tracking-tight" style={{ color: theme.ink }}>
            {step === "enter" ? "Set diary PIN" : "Confirm your PIN"}
          </Text>
          <Text
            className="mt-1.5 max-w-[270px] text-center text-[13px] leading-5"
            style={{ color: theme.muted }}
          >
            {step === "enter"
              ? "Choose a 4 or 6 digit PIN to lock your diary for this session."
              : `Re-enter your ${pinLength}-digit PIN to enable the diary lock.`}
          </Text>

          {/* 4 / 6 digit selector shown on Step 1 */}
          {step === "enter" ? (
            <View
              onLayout={(e) => {
                const inner = Math.max(0, e.nativeEvent.layout.width - 8);
                setPillWidth(inner / 2);
              }}
              className="relative mt-6 w-[216px] flex-row rounded-2xl p-1"
              style={{ backgroundColor: hexToRgba(theme.surface, 0.72) }}
            >
              {pillWidth > 0 ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    {
                      position: "absolute",
                      top: 4,
                      bottom: 4,
                      left: 4,
                      width: pillWidth,
                      borderRadius: 12,
                      backgroundColor: theme.charcoal,
                    },
                    segmentIndicatorStyle,
                  ]}
                />
              ) : null}
              {([4, 6] as const).map((len) => {
                const active = pinLength === len;
                return (
                  <Pressable
                    key={len}
                    onPress={() => handleLengthChange(len)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    className="flex-1 items-center justify-center rounded-xl py-2"
                  >
                    <Text
                      style={{
                        width: "100%",
                        textAlign: "center",
                        fontSize: 13,
                        fontWeight: "700",
                        color: active ? theme.surface : theme.muted,
                      }}
                    >
                      {len} digits
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View className="mt-6 h-[38px]" />
          )}

          {/* Square digit boxes overlaid by a full-coverage transparent numeric TextInput for reliable Android/iOS input */}
          <View className="relative mt-8">
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: boxGap,
                },
                boxesStyle,
              ]}
            >
              {Array.from({ length: pinLength }, (_, idx) => {
                const char = currentValue[idx];
                const isFilled = char !== undefined;
                const isActive = idx === currentValue.length;
                return (
                  <View
                    key={idx}
                    style={{
                      width: boxWidth,
                      height: boxHeight,
                      borderRadius: 14,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: hexToRgba(theme.surface, isFilled ? 0.92 : 0.65),
                      borderWidth: isActive || error ? 1.8 : 1,
                      borderColor: error
                        ? "#8F3D34"
                        : isActive
                          ? theme.charcoal
                          : hexToRgba(theme.slate, 0.55),
                    }}
                  >
                    {isFilled ? (
                      showDigits ? (
                        <Text
                          style={{
                            fontSize: 22,
                            fontWeight: "800",
                            color: theme.ink,
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {char}
                        </Text>
                      ) : (
                        <View
                          style={{
                            width: 11,
                            height: 11,
                            borderRadius: 5.5,
                            backgroundColor: theme.charcoal,
                          }}
                        />
                      )
                    ) : null}
                  </View>
                );
              })}
            </Animated.View>

            <TextInput
              ref={inputRef}
              value={currentValue}
              onChangeText={handleChangeText}
              keyboardType="number-pad"
              maxLength={pinLength}
              autoFocus
              showSoftInputOnFocus
              caretHidden
              contextMenuHidden
              selectTextOnFocus={false}
              selectionColor="transparent"
              underlineColorAndroid="transparent"
              autoComplete="off"
              textContentType="none"
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
                color: "transparent",
                backgroundColor: "transparent",
                fontSize: 1,
              }}
              accessibilityLabel={step === "enter" ? "Enter PIN digits" : "Confirm PIN digits"}
            />
          </View>

          {/* Show / Hide PIN toggle revealed only once a digit is entered (reserved height avoids layout jump) */}
          <View className="mt-5 h-9 items-center justify-center">
            {currentValue.length > 0 ? (
              <Pressable
                onPress={() => setShowDigits((prev) => !prev)}
                accessibilityRole="button"
                accessibilityLabel={showDigits ? "Hide PIN" : "Show PIN"}
                className="flex-row items-center gap-2 rounded-full px-3.5 py-1.5 active:opacity-65"
                style={{ backgroundColor: hexToRgba(theme.surface, 0.52) }}
              >
                <VisibilityEyeIcon open={showDigits} size={20} color={theme.charcoal} />
                <Text className="text-[12.5px] font-semibold" style={{ color: theme.charcoal }}>
                  {showDigits ? "Hide PIN" : "Show PIN"}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {error ? (
            <Text className="mt-4 text-center text-[13px] font-semibold" style={{ color: "#8F3D34" }}>
              {error}
            </Text>
          ) : null}

          <Text
            className="mt-auto max-w-[290px] pb-8 text-center text-[11.5px] leading-4"
            style={{ color: theme.muted }}
          >
            Local session lock for this app run (resets on restart). Device-level encryption is planned separately.
          </Text>
        </View>
      </KeyboardAvoidingView>
      </Animated.View>
      </Animated.View>
    </View>
  );
}
