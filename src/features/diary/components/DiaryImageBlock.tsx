import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Crop,
  ImageOff,
  Minus,
  Plus,
  Trash2,
  WrapText,
} from "lucide-react-native";
import { hexToRgba } from "../../../theme/themes";
import { DIARY_PAPER_THEME } from "../diaryPaperTheme";
import { DiaryImageBlock as ImageData, DiaryTextAlign } from "../types/diary";

const MIN_WIDTH_PERCENT = 25;
const MAX_WIDTH_PERCENT = 100;
const MAX_WRAP_WIDTH_PERCENT = 68;
const HANDLE_SIZE = 34;
const HANDLE_OFFSET = -HANDLE_SIZE / 2;

interface CornerGripProps {
  vertical: "top" | "bottom";
  horizontal: "left" | "right";
  gesture: ReturnType<typeof Gesture.Pan>;
  fill: string;
  stroke: string;
}

function CornerGrip({ vertical, horizontal, gesture, fill, stroke }: CornerGripProps) {
  return (
    <GestureDetector gesture={gesture}>
      <View
        hitSlop={8}
        accessibilityRole="adjustable"
        accessibilityLabel={`Resize photo from ${vertical} ${horizontal} corner`}
        style={{
          position: "absolute",
          [vertical]: HANDLE_OFFSET,
          [horizontal]: HANDLE_OFFSET,
          width: HANDLE_SIZE,
          height: HANDLE_SIZE,
          alignItems: "center",
          justifyContent: "center",
          zIndex: 12,
          elevation: 12,
        }}
      >
        <View
          pointerEvents="none"
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            backgroundColor: fill,
            borderWidth: 2.2,
            borderColor: stroke,
          }}
        />
      </View>
    </GestureDetector>
  );
}

export interface DiaryImageActionBarProps {
  block: ImageData;
  inWrapRow?: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onEdit: () => void;
  onResize: (delta: number) => void;
  onAlign: (align: DiaryTextAlign) => void;
  onToggleWrap?: () => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
}

export function DiaryImageActionBar({
  block,
  inWrapRow = false,
  canMoveUp,
  canMoveDown,
  onEdit,
  onResize,
  onAlign,
  onToggleWrap,
  onMove,
  onDelete,
}: DiaryImageActionBarProps) {
  const theme = DIARY_PAPER_THEME;
  const maxPct = inWrapRow ? MAX_WRAP_WIDTH_PERCENT : MAX_WIDTH_PERCENT;
  const isWrapped = block.wrap === "left" || block.wrap === "right";
  const wrapLabel =
    block.wrap === "right"
      ? "Text wrap: image right (tap for left)"
      : block.wrap === "left"
        ? "Text wrap: image left (tap to break text)"
        : "Text wrap off (tap to wrap text beside image)";

  const action = (
    label: string,
    onPress: () => void,
    icon: React.ReactNode,
    disabled = false,
    active = false,
  ) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={{
        padding: 7,
        borderRadius: 8,
        opacity: disabled ? 0.35 : 1,
        backgroundColor: active ? hexToRgba(theme.surface, 0.22) : "transparent",
      }}
    >
      {icon}
    </Pressable>
  );

  return (
    <View
      className="mt-2 flex-row flex-wrap items-center justify-center self-center rounded-xl px-1.5"
      style={{ backgroundColor: theme.charcoal }}
    >
      {action("Crop, style and caption", onEdit, <Crop size={15} color={theme.surface} />)}
      {onToggleWrap
        ? action(wrapLabel, onToggleWrap, <WrapText size={15} color={theme.surface} />, false, isWrapped)
        : null}
      {action("Smaller", () => onResize(-10), <Minus size={15} color={theme.surface} />, block.widthPercent <= MIN_WIDTH_PERCENT)}
      {action("Larger", () => onResize(10), <Plus size={15} color={theme.surface} />, block.widthPercent >= maxPct)}
      {action("Align left", () => onAlign("left"), <AlignLeft size={15} color={theme.surface} />, false, block.align === "left")}
      {action("Align center", () => onAlign("center"), <AlignCenter size={15} color={theme.surface} />, false, block.align === "center")}
      {action("Align right", () => onAlign("right"), <AlignRight size={15} color={theme.surface} />, false, block.align === "right")}
      {action("Move up", () => onMove(-1), <ArrowUp size={15} color={theme.surface} />, !canMoveUp)}
      {action("Move down", () => onMove(1), <ArrowDown size={15} color={theme.surface} />, !canMoveDown)}
      {action("Delete photo", onDelete, <Trash2 size={15} color="#E05A52" />)}
    </View>
  );
}

interface Props {
  block: ImageData;
  canvasWidth: number;
  selected: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  inWrapRow?: boolean;
  hideToolbar?: boolean;
  onFrameHeight?: (height: number) => void;
  onToggleWrap?: () => void;
  onSelect: () => void;
  onChange: (patch: Partial<ImageData>) => void;
  onAlign: (align: DiaryTextAlign) => void;
  onEdit: () => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
}

export default function DiaryImageBlock({
  block,
  canvasWidth,
  selected,
  canMoveUp,
  canMoveDown,
  inWrapRow = false,
  hideToolbar = false,
  onFrameHeight,
  onToggleWrap,
  onSelect,
  onChange,
  onAlign,
  onEdit,
  onMove,
  onDelete,
}: Props) {
  const theme = DIARY_PAPER_THEME;
  const [failed, setFailed] = useState(false);
  const [livePct, setLivePct] = useState<number | null>(null);

  const { corner = "rounded", frame = "none", widthPercent, align, aspectRatio } = block;
  const maxPct = inWrapRow ? MAX_WRAP_WIDTH_PERCENT : MAX_WIDTH_PERCENT;
  const effectivePct = Math.max(MIN_WIDTH_PERCENT, Math.min(maxPct, widthPercent));
  const padding = frame === "polaroid" ? 10 : frame === "border" ? 3 : 0;
  const radius = corner === "square" ? 0 : corner === "rounded" ? 16 : 999;
  const alignSelf = inWrapRow
    ? "flex-start"
    : align === "center"
      ? "center"
      : align === "right"
        ? "flex-end"
        : "flex-start";
  const safeCanvasW = Math.max(120, canvasWidth);
  const safeRatio = Math.max(0.25, Math.min(4, aspectRatio || 1));

  const pctSV = useSharedValue(effectivePct);
  const startPctSV = useSharedValue(effectivePct);
  const maxPctSV = useSharedValue(maxPct);
  const canvasWSV = useSharedValue(safeCanvasW);
  const ratioSV = useSharedValue(safeRatio);
  const centeredSV = useSharedValue(!inWrapRow && align === "center" ? 1 : 0);
  const isResizingSV = useSharedValue(0);
  const lastReportedSV = useSharedValue(-1);

  useEffect(() => {
    pctSV.set(effectivePct);
  }, [effectivePct, pctSV]);

  useEffect(() => {
    maxPctSV.set(maxPct);
  }, [maxPct, maxPctSV]);

  useEffect(() => {
    canvasWSV.set(safeCanvasW);
  }, [canvasWSV, safeCanvasW]);

  useEffect(() => {
    ratioSV.set(safeRatio);
  }, [ratioSV, safeRatio]);

  useEffect(() => {
    centeredSV.set(!inWrapRow && align === "center" ? 1 : 0);
  }, [align, centeredSV, inWrapRow]);

  const commitWidth = useCallback(
    (nextPct: number) => {
      const clamped = Math.max(MIN_WIDTH_PERCENT, Math.min(maxPct, Math.round(nextPct)));
      setLivePct(null);
      if (clamped !== widthPercent) {
        onChange({ widthPercent: clamped });
      }
    },
    [maxPct, onChange, widthPercent],
  );

  const clearBadge = useCallback(() => {
    setLivePct(null);
  }, []);

  const reportPct = useCallback((pct: number) => {
    setLivePct(pct);
  }, []);

  const makeCornerGesture = useCallback(
    (rightSign: -1 | 1, bottomSign: -1 | 1) =>
      Gesture.Pan()
        .minDistance(2)
        .onStart(() => {
          "worklet";
          const cur = pctSV.get();
          startPctSV.set(cur);
          lastReportedSV.set(Math.round(cur));
          isResizingSV.set(withTiming(1, { duration: 100 }));
          runOnJS(reportPct)(Math.round(cur));
        })
        .onUpdate((e) => {
          "worklet";
          const cw = canvasWSV.get();
          if (cw <= 0) return;
          const mult = centeredSV.get() ? 2 : 1;
          const dx = e.translationX * rightSign * mult;
          const dy = e.translationY * bottomSign * ratioSV.get() * mult;
          const deltaPx = Math.abs(e.translationX) >= Math.abs(e.translationY) ? dx : dy;
          const nextPct = Math.max(
            MIN_WIDTH_PERCENT,
            Math.min(maxPctSV.get(), startPctSV.get() + (deltaPx / cw) * 100),
          );
          pctSV.set(nextPct);
          const rounded = Math.round(nextPct);
          if (rounded !== lastReportedSV.get()) {
            lastReportedSV.set(rounded);
            runOnJS(reportPct)(rounded);
          }
        })
        .onEnd(() => {
          "worklet";
          isResizingSV.set(withTiming(0, { duration: 140 }));
          runOnJS(commitWidth)(pctSV.get());
        })
        .onFinalize((_, success) => {
          "worklet";
          if (!success) {
            pctSV.set(startPctSV.get());
            isResizingSV.set(withTiming(0, { duration: 140 }));
            runOnJS(clearBadge)();
          }
        }),
    [canvasWSV, centeredSV, clearBadge, commitWidth, isResizingSV, lastReportedSV, maxPctSV, pctSV, ratioSV, reportPct, startPctSV],
  );

  const tlGesture = useMemo(() => makeCornerGesture(-1, -1), [makeCornerGesture]);
  const trGesture = useMemo(() => makeCornerGesture(1, -1), [makeCornerGesture]);
  const blGesture = useMemo(() => makeCornerGesture(-1, 1), [makeCornerGesture]);
  const brGesture = useMemo(() => makeCornerGesture(1, 1), [makeCornerGesture]);

  const widthStyle = useAnimatedStyle(() => ({
    width: Math.round((canvasWSV.get() * pctSV.get()) / 100),
  }));

  const badgeStyle = useAnimatedStyle(() => ({
    opacity: isResizingSV.get(),
  }));

  const resize = (delta: number) =>
    onChange({
      widthPercent: Math.max(MIN_WIDTH_PERCENT, Math.min(maxPct, effectivePct + delta)),
    });

  const frameContent = (
    <Animated.View
      style={[{ alignSelf, flexShrink: inWrapRow ? 0 : undefined }, widthStyle]}
      onLayout={
        onFrameHeight
          ? (e) => {
              const h = Math.round(e.nativeEvent.layout.height);
              if (h > 0) onFrameHeight(h);
            }
          : undefined
      }
    >
      <View style={{ position: "relative" }}>
        <Pressable onPress={onSelect} accessibilityRole="imagebutton" accessibilityLabel={block.caption || "Photo"}>
          <View
            style={{
              padding,
              paddingBottom: frame === "polaroid" ? 28 : padding,
              backgroundColor: "#FFFFFF",
              borderRadius: corner === "square" ? 0 : frame === "polaroid" ? 6 : radius,
              borderWidth: selected ? 1.5 : 1,
              borderColor: selected ? theme.charcoal : "rgba(17, 17, 17, 0.12)",
              shadowColor: "#000000",
              shadowOpacity: frame === "polaroid" ? 0.16 : 0.1,
              shadowRadius: frame === "polaroid" ? 8 : 5,
              shadowOffset: { width: 0, height: frame === "polaroid" ? 3 : 2 },
              elevation: frame === "polaroid" ? 4 : 2,
            }}
          >
            <View
              style={{
                aspectRatio: safeRatio,
                overflow: "hidden",
                borderRadius: radius,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#E5E7EB",
              }}
            >
              {failed ? (
                <ImageOff size={24} color={theme.muted} />
              ) : (
                <Image
                  source={{ uri: block.uri }}
                  style={{ width: "100%", height: "100%" }}
                  resizeMode="cover"
                  fadeDuration={0}
                  onError={() => setFailed(true)}
                />
              )}
            </View>
          </View>
        </Pressable>

        {selected ? (
          <>
            <CornerGrip
              vertical="top"
              horizontal="left"
              gesture={tlGesture}
              fill={theme.surface}
              stroke={theme.charcoal}
            />
            <CornerGrip
              vertical="top"
              horizontal="right"
              gesture={trGesture}
              fill={theme.surface}
              stroke={theme.charcoal}
            />
            <CornerGrip
              vertical="bottom"
              horizontal="left"
              gesture={blGesture}
              fill={theme.surface}
              stroke={theme.charcoal}
            />
            <CornerGrip
              vertical="bottom"
              horizontal="right"
              gesture={brGesture}
              fill={theme.surface}
              stroke={theme.charcoal}
            />

            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: "absolute",
                  top: 8,
                  alignSelf: "center",
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 999,
                  backgroundColor: "rgba(18, 18, 18, 0.78)",
                  zIndex: 14,
                },
                badgeStyle,
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: "700", color: "#FFFFFF" }}>
                {`${livePct ?? effectivePct}%`}
              </Text>
            </Animated.View>
          </>
        ) : null}
      </View>

      {block.caption ? (
        <Text style={{ textAlign: "center", fontSize: 12, color: theme.muted, marginTop: 6 }}>{block.caption}</Text>
      ) : null}
    </Animated.View>
  );

  if (inWrapRow) {
    return frameContent;
  }

  return (
    <View style={{ marginVertical: 10, width: "100%" }}>
      {frameContent}
      {selected && !hideToolbar ? (
        <DiaryImageActionBar
          block={block}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          onEdit={onEdit}
          onResize={resize}
          onAlign={onAlign}
          onToggleWrap={onToggleWrap}
          onMove={onMove}
          onDelete={onDelete}
        />
      ) : null}
    </View>
  );
}
