import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  Text,
  TextInput,
  View,
} from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { initialWindowMetrics } from "react-native-safe-area-context";
import { FlipType, ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Check, Crop, FlipHorizontal2, RotateCcw, RotateCw, X } from "lucide-react-native";
import { DIARY_PAPER_THEME } from "../diaryPaperTheme";
import { DiaryImageBlock, DiaryImageEdit } from "../types/diary";

type Box = DiaryImageEdit["crop"];
type Picture = { width: number; height: number };
type ToolTab = "crop" | "rotate";

const FULL: Box = { x: 0, y: 0, width: 1, height: 1 };
const MIN = 0.14;
const HANDLE_HIT = 44;
const RATIOS: readonly [string, number | null][] = [
  ["Free", null],
  ["Original", 0],
  ["1:1", 1],
  ["4:5", 4 / 5],
  ["3:4", 3 / 4],
  ["4:3", 4 / 3],
  ["16:9", 16 / 9],
];

const DARK_BG = "#0E100F";
const DOCK_BG = "#171A18";
const CHIP_BG = "#232725";
const SCRIM = "rgba(0, 0, 0, 0.62)";
const MUTED_LIGHT = "rgba(255, 255, 255, 0.56)";

/** Applies rotate → horizontal flip → clamped crop once on save, always from the original URI. */
async function renderFinalImage(
  uri: string,
  rotate: number,
  flip: boolean,
  crop: Box,
  effectiveSize: Picture,
) {
  const context = ImageManipulator.manipulate(uri);
  if (rotate) context.rotate(rotate);
  if (flip) context.flip(FlipType.Horizontal);

  const originX = Math.max(0, Math.min(effectiveSize.width - 1, Math.round(crop.x * effectiveSize.width)));
  const originY = Math.max(0, Math.min(effectiveSize.height - 1, Math.round(crop.y * effectiveSize.height)));
  const cropW = Math.max(1, Math.min(effectiveSize.width - originX, Math.round(crop.width * effectiveSize.width)));
  const cropH = Math.max(1, Math.min(effectiveSize.height - originY, Math.round(crop.height * effectiveSize.height)));

  if (cropW < effectiveSize.width || cropH < effectiveSize.height || originX > 0 || originY > 0) {
    context.crop({ originX, originY, width: cropW, height: cropH });
  }
  const image = await context.renderAsync();
  return image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
}

interface CornerHandleProps {
  leftSign: -1 | 1;
  topSign: -1 | 1;
  gesture: ReturnType<typeof Gesture.Pan>;
  cx: SharedValue<number>;
  cy: SharedValue<number>;
  cw: SharedValue<number>;
  ch: SharedValue<number>;
  imgW: SharedValue<number>;
  imgH: SharedValue<number>;
}

function CornerHandle({ leftSign, topSign, gesture, cx, cy, cw, ch, imgW, imgH }: CornerHandleProps) {
  const handleStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: (cx.value + (leftSign > 0 ? cw.value : 0)) * imgW.value - HANDLE_HIT / 2 },
      { translateY: (cy.value + (topSign > 0 ? ch.value : 0)) * imgH.value - HANDLE_HIT / 2 },
    ],
  }));

  const isLeft = leftSign < 0;
  const isTop = topSign < 0;

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[
          {
            position: "absolute",
            left: 0,
            top: 0,
            width: HANDLE_HIT,
            height: HANDLE_HIT,
            alignItems: "center",
            justifyContent: "center",
          },
          handleStyle,
        ]}
      >
        <View
          pointerEvents="none"
          style={{
            width: 22,
            height: 22,
            borderTopWidth: isTop ? 3.5 : 0,
            borderBottomWidth: !isTop ? 3.5 : 0,
            borderLeftWidth: isLeft ? 3.5 : 0,
            borderRightWidth: !isLeft ? 3.5 : 0,
            borderColor: "#FFFFFF",
            transform: [{ translateX: isLeft ? 9 : -9 }, { translateY: isTop ? 9 : -9 }],
          }}
        />
      </Animated.View>
    </GestureDetector>
  );
}

interface Props {
  block: DiaryImageBlock;
  onCancel: () => void;
  onDone: (patch: Partial<DiaryImageBlock>) => void;
}

export default function DiaryPhotoEditor({ block, onCancel, onDone }: Props) {
  const theme = DIARY_PAPER_THEME;
  const topInset = Math.max(
    initialWindowMetrics?.insets.top ?? 0,
    Platform.OS === "android" ? (StatusBar.currentHeight ?? 28) : 44,
  );
  const bottomInset = Math.max(initialWindowMetrics?.insets.bottom ?? 0, 14);
  const source = block.originalUri ?? block.uri;

  const [activeTab, setActiveTab] = useState<ToolTab>("crop");
  const [rotate, setRotate] = useState<DiaryImageEdit["rotate"]>(block.edit?.rotate ?? 0);
  const [flip, setFlip] = useState(block.edit?.flip ?? false);
  const [ratio, setRatio] = useState<number | null>(null);
  const [caption, setCaption] = useState(block.caption ?? "");
  const [naturalSize, setNaturalSize] = useState<Picture | null>(null);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const [saving, setSaving] = useState(false);

  const initialCrop = block.edit?.crop ?? FULL;
  const [isCropped, setIsCropped] = useState(
    initialCrop.width < 0.996 || initialCrop.height < 0.996,
  );

  const cx = useSharedValue(initialCrop.x);
  const cy = useSharedValue(initialCrop.y);
  const cw = useSharedValue(initialCrop.width);
  const ch = useSharedValue(initialCrop.height);
  const startX = useSharedValue(initialCrop.x);
  const startY = useSharedValue(initialCrop.y);
  const startW = useSharedValue(initialCrop.width);
  const startH = useSharedValue(initialCrop.height);
  const isDragging = useSharedValue(0);
  const ratioSV = useSharedValue(0);
  const imgW = useSharedValue(0);
  const imgH = useSharedValue(0);

  // Instant metadata load — never runs ImageManipulator on open, rotate, or flip.
  useEffect(() => {
    let mounted = true;
    Image.getSize(
      source,
      (w, h) => {
        if (mounted && w > 0 && h > 0) setNaturalSize({ width: w, height: h });
      },
      () => {
        // Fallback: hidden/live Image onLoad supplies dimensions for content URIs.
      },
    );
    return () => {
      mounted = false;
    };
  }, [source]);

  const isQuarterTurn = rotate === 90 || rotate === 270;
  const effectiveSize = useMemo<Picture | null>(() => {
    if (!naturalSize) return null;
    return isQuarterTurn ? { width: naturalSize.height, height: naturalSize.width } : naturalSize;
  }, [isQuarterTurn, naturalSize]);

  const fitScale =
    effectiveSize && stage.width > 0 && stage.height > 0
      ? Math.min(stage.width / effectiveSize.width, stage.height / effectiveSize.height)
      : 0;
  const displayW = effectiveSize ? Math.round(effectiveSize.width * fitScale) : 0;
  const displayH = effectiveSize ? Math.round(effectiveSize.height * fitScale) : 0;
  const innerImgW = isQuarterTurn ? displayH : displayW;
  const innerImgH = isQuarterTurn ? displayW : displayH;

  useEffect(() => {
    imgW.set(displayW);
    imgH.set(displayH);
  }, [displayH, displayW, imgH, imgW]);

  useEffect(() => {
    if (ratio === null || !effectiveSize) {
      ratioSV.set(0);
      return;
    }
    const target = ratio === 0 ? effectiveSize.width / effectiveSize.height : ratio;
    ratioSV.set(target * (effectiveSize.height / effectiveSize.width));
  }, [effectiveSize, ratio, ratioSV]);

  const animateToFull = useCallback(() => {
    cx.set(withTiming(0, { duration: 150 }));
    cy.set(withTiming(0, { duration: 150 }));
    cw.set(withTiming(1, { duration: 150 }));
    ch.set(withTiming(1, { duration: 150 }));
    setIsCropped(false);
  }, [ch, cw, cx, cy]);

  const chooseRatio = useCallback(
    (value: number | null) => {
      setRatio(value);
      if (value === null || !effectiveSize) {
        ratioSV.set(0);
        return;
      }
      const target = value === 0 ? effectiveSize.width / effectiveSize.height : value;
      const boxRatio = target * (effectiveSize.height / effectiveSize.width);
      ratioSV.set(boxRatio);
      const w = Math.min(1, boxRatio);
      const h = w / boxRatio;
      cx.set(withTiming((1 - w) / 2, { duration: 160 }));
      cy.set(withTiming((1 - h) / 2, { duration: 160 }));
      cw.set(withTiming(w, { duration: 160 }));
      ch.set(withTiming(h, { duration: 160 }));
      setIsCropped(w < 0.996 || h < 0.996);
    },
    [ch, cw, cx, cy, effectiveSize, ratioSV],
  );

  const handleRotate = useCallback(() => {
    // Flipping reverses visual rotation direction so Rotate always turns clockwise on screen.
    setRotate((prev) => (((prev + (flip ? 270 : 90)) % 360) as DiaryImageEdit["rotate"]));
    setRatio(null);
    ratioSV.set(0);
    animateToFull();
  }, [animateToFull, flip, ratioSV]);

  const handleFlip = useCallback(() => {
    setFlip((prev) => !prev);
    setRatio(null);
    ratioSV.set(0);
    animateToFull();
  }, [animateToFull, ratioSV]);

  const handleReset = useCallback(() => {
    setRotate(0);
    setFlip(false);
    setRatio(null);
    setCaption("");
    ratioSV.set(0);
    animateToFull();
  }, [animateToFull, ratioSV]);

  const markCropped = useCallback(() => {
    setIsCropped(cw.get() < 0.996 || ch.get() < 0.996);
  }, [ch, cw]);

  // All crop gestures run 100% on the UI thread (zero bridge lag, zero React re-renders during drag).
  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .onStart(() => {
          "worklet";
          startX.set(cx.get());
          startY.set(cy.get());
          startW.set(cw.get());
          startH.set(ch.get());
          isDragging.set(withTiming(1, { duration: 100 }));
        })
        .onUpdate((e) => {
          "worklet";
          const w = imgW.get();
          const h = imgH.get();
          if (w <= 0 || h <= 0) return;
          cx.set(Math.max(0, Math.min(1 - startW.get(), startX.get() + e.translationX / w)));
          cy.set(Math.max(0, Math.min(1 - startH.get(), startY.get() + e.translationY / h)));
        })
        .onFinalize(() => {
          "worklet";
          isDragging.set(withTiming(0, { duration: 180 }));
        }),
    [ch, cw, cx, cy, imgH, imgW, isDragging, startH, startW, startX, startY],
  );

  const makeCornerGesture = useCallback(
    (leftSign: -1 | 1, topSign: -1 | 1) =>
      Gesture.Pan()
        .onStart(() => {
          "worklet";
          startX.set(cx.get());
          startY.set(cy.get());
          startW.set(cw.get());
          startH.set(ch.get());
          isDragging.set(withTiming(1, { duration: 100 }));
        })
        .onUpdate((e) => {
          "worklet";
          const bw = imgW.get();
          const bh = imgH.get();
          if (bw <= 0 || bh <= 0) return;
          const dx = e.translationX / bw;
          const dy = e.translationY / bh;
          const sx = startX.get();
          const sy = startY.get();
          const sw = startW.get();
          const sh = startH.get();
          const anchorX = leftSign < 0 ? sx + sw : sx;
          const anchorY = topSign < 0 ? sy + sh : sy;
          const maxW = leftSign < 0 ? anchorX : 1 - anchorX;
          const maxH = topSign < 0 ? anchorY : 1 - anchorY;

          let nextW = Math.max(MIN, Math.min(maxW, sw + leftSign * dx));
          let nextH = Math.max(MIN, Math.min(maxH, sh + topSign * dy));
          const r = ratioSV.get();
          if (r > 0) {
            const effMaxW = Math.min(maxW, maxH * r);
            const effMinW = Math.min(effMaxW, Math.max(MIN, MIN * r));
            if (Math.abs(e.translationX) >= Math.abs(e.translationY)) {
              nextW = Math.max(effMinW, Math.min(effMaxW, sw + leftSign * dx));
            } else {
              const wantedH = Math.max(MIN, Math.min(maxH, sh + topSign * dy));
              nextW = Math.max(effMinW, Math.min(effMaxW, wantedH * r));
            }
            nextH = nextW / r;
          }

          cx.set(leftSign < 0 ? anchorX - nextW : anchorX);
          cy.set(topSign < 0 ? anchorY - nextH : anchorY);
          cw.set(nextW);
          ch.set(nextH);
        })
        .onEnd(() => {
          "worklet";
          isDragging.set(withTiming(0, { duration: 180 }));
          runOnJS(markCropped)();
        })
        .onFinalize(() => {
          "worklet";
          isDragging.set(withTiming(0, { duration: 180 }));
        }),
    [ch, cw, cx, cy, imgH, imgW, isDragging, markCropped, ratioSV, startH, startW, startX, startY],
  );

  const tlGesture = useMemo(() => makeCornerGesture(-1, -1), [makeCornerGesture]);
  const trGesture = useMemo(() => makeCornerGesture(1, -1), [makeCornerGesture]);
  const blGesture = useMemo(() => makeCornerGesture(-1, 1), [makeCornerGesture]);
  const brGesture = useMemo(() => makeCornerGesture(1, 1), [makeCornerGesture]);

  const topMaskStyle = useAnimatedStyle(() => ({
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: Math.max(0, cy.value * imgH.value),
    backgroundColor: SCRIM,
  }));
  const bottomMaskStyle = useAnimatedStyle(() => ({
    position: "absolute",
    left: 0,
    right: 0,
    top: (cy.value + ch.value) * imgH.value,
    bottom: 0,
    backgroundColor: SCRIM,
  }));
  const leftMaskStyle = useAnimatedStyle(() => ({
    position: "absolute",
    left: 0,
    top: cy.value * imgH.value,
    width: Math.max(0, cx.value * imgW.value),
    height: Math.max(0, ch.value * imgH.value),
    backgroundColor: SCRIM,
  }));
  const rightMaskStyle = useAnimatedStyle(() => ({
    position: "absolute",
    left: (cx.value + cw.value) * imgW.value,
    right: 0,
    top: cy.value * imgH.value,
    height: Math.max(0, ch.value * imgH.value),
    backgroundColor: SCRIM,
  }));
  const cropBoxStyle = useAnimatedStyle(() => ({
    position: "absolute",
    left: cx.value * imgW.value,
    top: cy.value * imgH.value,
    width: Math.max(0, cw.value * imgW.value),
    height: Math.max(0, ch.value * imgH.value),
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.92)",
  }));
  const gridLinesStyle = useAnimatedStyle(() => ({
    opacity: 0.22 + isDragging.value * 0.58,
  }));

  const hasEdits = rotate !== 0 || flip || isCropped || ratio !== null || caption.length > 0;

  const handleDone = async () => {
    if (!effectiveSize || saving) return;
    markCropped();
    const crop: Box = { x: cx.get(), y: cy.get(), width: cw.get(), height: ch.get() };
    const untouched = !rotate && !flip && crop.width > 0.996 && crop.height > 0.996;
    const basePatch = {
      corner: block.corner ?? "rounded",
      frame: block.frame ?? "none",
      caption: caption.trim(),
    };
    if (untouched) {
      onDone({
        uri: source,
        originalUri: source,
        aspectRatio: effectiveSize.width / effectiveSize.height,
        edit: { rotate: 0, flip: false, crop: FULL },
        ...basePatch,
      });
      return;
    }

    setSaving(true);
    try {
      const result = await renderFinalImage(source, rotate, flip, crop, effectiveSize);
      onDone({
        uri: result.uri,
        originalUri: source,
        aspectRatio: result.width / result.height,
        edit: { rotate, flip, crop },
        ...basePatch,
      });
    } catch {
      setSaving(false);
      Alert.alert("Could not save photo", "Please try again.");
    }
  };

  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: DARK_BG }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1, paddingTop: topInset }}
        >
          {/* Minimal, balanced top header */}
          <View className="flex-row items-center justify-between px-4 pb-2 pt-1">
            <Pressable
              onPress={onCancel}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Cancel photo edit"
              className="h-11 w-11 items-center justify-center rounded-full active:opacity-70"
              style={{ backgroundColor: CHIP_BG }}
            >
              <X size={20} color="#FFFFFF" strokeWidth={2.2} />
            </Pressable>

            <Text className="text-[15px] font-bold tracking-tight" style={{ color: "#FFFFFF" }}>
              Edit photo
            </Text>

            <Pressable
              onPress={() => void handleDone()}
              disabled={saving || !effectiveSize}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Save photo edits"
              className="h-11 flex-row items-center gap-1.5 rounded-full px-4 active:opacity-85 disabled:opacity-45"
              style={{ backgroundColor: theme.surface }}
            >
              {saving ? (
                <ActivityIndicator size="small" color={DARK_BG} />
              ) : (
                <Check size={16} color={DARK_BG} strokeWidth={2.8} />
              )}
              <Text className="text-[13px] font-bold" style={{ color: DARK_BG }}>
                {saving ? "Saving" : "Done"}
              </Text>
            </Pressable>
          </View>

          {/* Spacious Live Preview & UI-Thread Crop Stage */}
          <View
            className="flex-1 items-center justify-center px-6 py-4"
            onLayout={(e) => {
              const { width: sw, height: sh } = e.nativeEvent.layout;
              if (sw > 0 && sh > 0) {
                setStage((prev) =>
                  Math.abs(prev.width - (sw - 48)) <= 1 && Math.abs(prev.height - (sh - 32)) <= 1
                    ? prev
                    : { width: Math.max(0, sw - 48), height: Math.max(0, sh - 32) },
                );
              }
            }}
          >
            {!effectiveSize ? (
              <View className="flex-1 items-center justify-center">
                <ActivityIndicator color="#FFFFFF" size="large" />
                <Image
                  source={{ uri: source }}
                  style={{ width: 1, height: 1, opacity: 0 }}
                  onLoad={(e) => {
                    const src = e.nativeEvent.source;
                    if (src?.width > 0 && src?.height > 0) {
                      setNaturalSize({ width: src.width, height: src.height });
                    }
                  }}
                />
              </View>
            ) : displayW > 0 && displayH > 0 ? (
              <View style={{ width: displayW, height: displayH, position: "relative" }}>
                <View
                  style={{
                    width: displayW,
                    height: displayH,
                    overflow: "hidden",
                    borderRadius: 6,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: "#000000",
                  }}
                >
                  <Image
                    source={{ uri: source }}
                    resizeMode="cover"
                    onLoad={(e) => {
                      const src = e.nativeEvent.source;
                      if (
                        src?.width > 0 &&
                        src?.height > 0 &&
                        naturalSize &&
                        (Math.abs(src.width - naturalSize.width) > 2 ||
                          Math.abs(src.height - naturalSize.height) > 2)
                      ) {
                        setNaturalSize({ width: src.width, height: src.height });
                      }
                    }}
                    style={{
                      width: innerImgW,
                      height: innerImgH,
                      transform: [{ scaleX: flip ? -1 : 1 }, { rotate: `${rotate}deg` }],
                    }}
                  />

                  {activeTab === "crop" ? (
                    <>
                      <Animated.View pointerEvents="none" style={topMaskStyle} />
                      <Animated.View pointerEvents="none" style={bottomMaskStyle} />
                      <Animated.View pointerEvents="none" style={leftMaskStyle} />
                      <Animated.View pointerEvents="none" style={rightMaskStyle} />

                      <GestureDetector gesture={panGesture}>
                        <Animated.View style={cropBoxStyle}>
                          <Animated.View pointerEvents="none" style={[{ flex: 1 }, gridLinesStyle]}>
                            <View style={{ position: "absolute", left: "33.33%", top: 0, bottom: 0, width: 1, backgroundColor: "rgba(255,255,255,0.68)" }} />
                            <View style={{ position: "absolute", left: "66.66%", top: 0, bottom: 0, width: 1, backgroundColor: "rgba(255,255,255,0.68)" }} />
                            <View style={{ position: "absolute", top: "33.33%", left: 0, right: 0, height: 1, backgroundColor: "rgba(255,255,255,0.68)" }} />
                            <View style={{ position: "absolute", top: "66.66%", left: 0, right: 0, height: 1, backgroundColor: "rgba(255,255,255,0.68)" }} />
                          </Animated.View>
                        </Animated.View>
                      </GestureDetector>
                    </>
                  ) : null}
                </View>

                {activeTab === "crop" ? (
                  <>
                    <CornerHandle leftSign={-1} topSign={-1} gesture={tlGesture} cx={cx} cy={cy} cw={cw} ch={ch} imgW={imgW} imgH={imgH} />
                    <CornerHandle leftSign={1} topSign={-1} gesture={trGesture} cx={cx} cy={cy} cw={cw} ch={ch} imgW={imgW} imgH={imgH} />
                    <CornerHandle leftSign={-1} topSign={1} gesture={blGesture} cx={cx} cy={cy} cw={cw} ch={ch} imgW={imgW} imgH={imgH} />
                    <CornerHandle leftSign={1} topSign={1} gesture={brGesture} cx={cx} cy={cy} cw={cw} ch={ch} imgW={imgW} imgH={imgH} />
                  </>
                ) : null}
              </View>
            ) : null}
          </View>

          {/* Bottom Dock: Flat full-width panel, non-swipable single-row crop items */}
          <View
            style={{
              backgroundColor: DOCK_BG,
              paddingHorizontal: 14,
              paddingTop: 12,
              paddingBottom: Math.max(bottomInset, 12),
            }}
          >
            {/* Caption Field */}
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Add a caption..."
              placeholderTextColor="rgba(255,255,255,0.4)"
              returnKeyType="done"
              accessibilityLabel="Photo caption"
              className="mb-3 px-3.5 py-2.5 text-[13.5px]"
              style={{
                color: "#FFFFFF",
                backgroundColor: CHIP_BG,
                borderRadius: 8,
              }}
            />

            {/* Contextual Options Row (single non-swipable row, no pill containers) */}
            <View style={{ minHeight: 40, justifyContent: "center" }}>
              {activeTab === "crop" ? (
                <View className="flex-row items-center justify-between">
                  {RATIOS.map(([label, value]) => {
                    const selected = ratio === value;
                    return (
                      <Pressable
                        key={label}
                        onPress={() => chooseRatio(value)}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={{
                          flex: label === "Original" ? 1.35 : 1,
                          alignItems: "center",
                          justifyContent: "center",
                          paddingVertical: 8,
                        }}
                        className="active:opacity-65"
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            fontSize: 12,
                            fontWeight: selected ? "800" : "500",
                            color: selected ? theme.surface : MUTED_LIGHT,
                          }}
                        >
                          {label}
                        </Text>
                        <View
                          style={{
                            marginTop: 4,
                            height: 2,
                            width: selected ? 18 : 0,
                            backgroundColor: theme.surface,
                          }}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <View className="flex-row items-center gap-3">
                  <Pressable
                    onPress={handleRotate}
                    accessibilityRole="button"
                    accessibilityLabel="Rotate 90 degrees"
                    className="h-10 flex-1 flex-row items-center justify-center gap-2 active:opacity-70"
                  >
                    <RotateCw size={17} color="#FFFFFF" strokeWidth={2.2} />
                    <Text className="text-[13px] font-bold" style={{ color: "#FFFFFF" }}>
                      Rotate 90°
                    </Text>
                  </Pressable>
                  <View style={{ width: 1, height: 18, backgroundColor: "rgba(255,255,255,0.12)" }} />
                  <Pressable
                    onPress={handleFlip}
                    accessibilityRole="button"
                    accessibilityState={{ selected: flip }}
                    accessibilityLabel="Flip horizontally"
                    className="h-10 flex-1 flex-row items-center justify-center gap-2 active:opacity-70"
                  >
                    <FlipHorizontal2
                      size={17}
                      color={flip ? theme.surface : "#FFFFFF"}
                      strokeWidth={flip ? 2.6 : 2.1}
                    />
                    <Text
                      className="text-[13px]"
                      style={{
                        color: flip ? theme.surface : "#FFFFFF",
                        fontWeight: flip ? "800" : "600",
                      }}
                    >
                      Flip
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            {/* Primary Bottom Action Bar: Crop | Rotate | Reset */}
            <View
              className="mt-2.5 flex-row items-center pt-2"
              style={{ borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)" }}
            >
              <Pressable
                onPress={() => setActiveTab("crop")}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === "crop" }}
                className="flex-1 flex-row items-center justify-center gap-2 py-2.5 active:opacity-70"
              >
                <Crop
                  size={17}
                  color={activeTab === "crop" ? theme.surface : MUTED_LIGHT}
                  strokeWidth={activeTab === "crop" ? 2.4 : 1.9}
                />
                <Text
                  className="text-[13px]"
                  style={{
                    color: activeTab === "crop" ? theme.surface : MUTED_LIGHT,
                    fontWeight: activeTab === "crop" ? "700" : "500",
                  }}
                >
                  Crop
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setActiveTab("rotate")}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === "rotate" }}
                className="flex-1 flex-row items-center justify-center gap-2 py-2.5 active:opacity-70"
              >
                <RotateCw
                  size={17}
                  color={activeTab === "rotate" ? theme.surface : MUTED_LIGHT}
                  strokeWidth={activeTab === "rotate" ? 2.4 : 1.9}
                />
                <Text
                  className="text-[13px]"
                  style={{
                    color: activeTab === "rotate" ? theme.surface : MUTED_LIGHT,
                    fontWeight: activeTab === "rotate" ? "700" : "500",
                  }}
                >
                  Rotate
                </Text>
              </Pressable>

              <View
                style={{
                  width: 1,
                  height: 22,
                  backgroundColor: "rgba(255,255,255,0.12)",
                  marginHorizontal: 6,
                }}
              />

              <Pressable
                onPress={handleReset}
                disabled={!hasEdits}
                accessibilityRole="button"
                accessibilityLabel="Reset edits"
                className="flex-row items-center justify-center gap-1.5 px-4 py-2.5 active:opacity-70 disabled:opacity-35"
              >
                <RotateCcw size={16} color="#E6ECE8" strokeWidth={2.1} />
                <Text className="text-[13px] font-semibold" style={{ color: "#E6ECE8" }}>
                  Reset
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}
