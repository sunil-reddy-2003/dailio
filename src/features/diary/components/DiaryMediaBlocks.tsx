import React, { useEffect, useMemo, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Copy,
  ImageOff,
  Minus,
  Plus,
  Trash2,
  WrapText,
} from "lucide-react-native";
import { hexToRgba } from "../../../theme/themes";
import { DIARY_PAPER_THEME } from "../diaryPaperTheme";
import { DiaryImageWrap, DiaryTextAlign } from "../types/diary";

interface ResizableImageBlockProps {
  uri: string;
  widthPercent: number;
  aspectRatio: number;
  align: DiaryTextAlign;
  canvasWidth: number;
  selected: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSelect: () => void;
  onResize: (widthPercent: number) => void;
  onAlign: (align: DiaryTextAlign) => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
}

export function ResizableImageBlock({
  uri,
  widthPercent,
  aspectRatio,
  align,
  canvasWidth,
  selected,
  canMoveUp,
  canMoveDown,
  onSelect,
  onResize,
  onAlign,
  onMove,
  onDelete,
}: ResizableImageBlockProps) {
  const theme = DIARY_PAPER_THEME;
  const [imageError, setImageError] = useState(false);
  const [resizingPct, setResizingPct] = useState<number | null>(null);

  const safeRatio = Math.max(0.45, Math.min(2.6, aspectRatio || 4 / 3));
  const baseWidth = Math.max(80, Math.round((canvasWidth * widthPercent) / 100));
  const startWidth = useSharedValue(baseWidth);
  const liveWidth = useSharedValue(baseWidth);
  const isResizing = useSharedValue(false);

  useEffect(() => {
    if (!isResizing.get()) {
      liveWidth.set(baseWidth);
    }
  }, [baseWidth, isResizing, liveWidth]);

  const updatePctPreview = (width: number) => {
    setResizingPct(Math.max(35, Math.min(100, Math.round((width / canvasWidth) * 100))));
  };

  const commitResize = (width: number) => {
    setResizingPct(null);
    const pct = Math.max(35, Math.min(100, Math.round((width / canvasWidth) * 100)));
    onResize(pct);
  };

  // Sign-aware corner drag: right-aligned expands leftward; centered scales symmetrically (2x dx).
  const dragResizeGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(selected)
        .minDistance(2)
        .onBegin(() => {
          isResizing.set(true);
          startWidth.set(liveWidth.get());
          runOnJS(updatePctPreview)(liveWidth.get());
        })
        .onUpdate((event) => {
          const factor = align === "right" ? -1 : align === "center" ? 2 : 1;
          const next = Math.max(
            canvasWidth * 0.35,
            Math.min(canvasWidth, startWidth.get() + event.translationX * factor),
          );
          liveWidth.set(next);
          runOnJS(updatePctPreview)(next);
        })
        .onEnd(() => {
          isResizing.set(false);
          runOnJS(commitResize)(liveWidth.get());
        })
        .onFinalize(() => {
          isResizing.set(false);
          runOnJS(setResizingPct)(null);
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [align, canvasWidth, selected],
  );

  // Two-finger pinch-to-resize directly on the photo when selected.
  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .enabled(selected)
        .onBegin(() => {
          isResizing.set(true);
          startWidth.set(liveWidth.get());
          runOnJS(updatePctPreview)(liveWidth.get());
        })
        .onUpdate((event) => {
          const next = Math.max(
            canvasWidth * 0.35,
            Math.min(canvasWidth, startWidth.get() * event.scale),
          );
          liveWidth.set(next);
          runOnJS(updatePctPreview)(next);
        })
        .onEnd(() => {
          isResizing.set(false);
          runOnJS(commitResize)(liveWidth.get());
        })
        .onFinalize(() => {
          isResizing.set(false);
          runOnJS(setResizingPct)(null);
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canvasWidth, selected],
  );

  const imageBoxStyle = useAnimatedStyle(() => ({
    width: liveWidth.value,
    height: liveWidth.value / safeRatio,
  }));

  const alignSelf =
    align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";

  const handleOnLeft = align === "right";

  return (
    <View className="my-3" style={{ alignSelf, maxWidth: "100%" }}>
      <GestureDetector gesture={pinchGesture}>
        <Pressable
          onPress={onSelect}
          accessibilityRole="imagebutton"
          accessibilityLabel={selected ? "Selected photo. Drag corner or pinch to resize." : "Photo. Tap to resize or arrange."}
        >
          <Animated.View
            className="overflow-hidden rounded-2xl"
            style={[
              imageBoxStyle,
              {
                backgroundColor: hexToRgba(theme.mid, 0.55),
                borderWidth: selected ? 2 : 0,
                borderColor: selected ? theme.charcoal : "transparent",
              },
            ]}
          >
            {imageError ? (
              <View className="flex-1 items-center justify-center gap-1.5 p-3">
                <ImageOff size={24} color={theme.muted} strokeWidth={1.8} />
                <Text className="text-center text-[11px] font-semibold" style={{ color: theme.muted }}>
                  Photo unavailable
                </Text>
              </View>
            ) : (
              <Image
                source={{ uri }}
                style={{ width: "100%", height: "100%" }}
                resizeMode="cover"
                onError={() => setImageError(true)}
              />
            )}

            {resizingPct !== null ? (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: 8,
                  left: 8,
                  borderRadius: 999,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  backgroundColor: hexToRgba(theme.charcoal, 0.88),
                }}
              >
                <Text style={{ fontSize: 10.5, fontWeight: "800", color: theme.surface }}>
                  {resizingPct}%
                </Text>
              </View>
            ) : null}

            {selected ? (
              <GestureDetector gesture={dragResizeGesture}>
                <View
                  accessibilityRole="adjustable"
                  accessibilityLabel="Resize photo handle"
                  hitSlop={10}
                  style={{
                    position: "absolute",
                    bottom: 0,
                    ...(handleOnLeft ? { left: 0 } : { right: 0 }),
                    width: 40,
                    height: 40,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: theme.charcoal,
                      borderWidth: 2,
                      borderColor: theme.surface,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <View
                      style={{
                        width: 7,
                        height: 7,
                        borderBottomWidth: 2,
                        borderColor: theme.surface,
                        ...(handleOnLeft ? { borderLeftWidth: 2 } : { borderRightWidth: 2 }),
                      }}
                    />
                  </View>
                </View>
              </GestureDetector>
            ) : null}
          </Animated.View>
        </Pressable>
      </GestureDetector>

      {selected ? (
        <View
          className="mt-2 flex-row items-center gap-0.5 self-center rounded-xl px-1.5 py-1"
          style={{ backgroundColor: theme.charcoal }}
        >
          <ActionIcon onPress={() => onAlign("left")} active={align === "left"} label="Align photo left">
            <AlignLeft size={14} color={align === "left" ? theme.mid : theme.surface} />
          </ActionIcon>
          <ActionIcon onPress={() => onAlign("center")} active={align === "center"} label="Align photo center">
            <AlignCenter size={14} color={align === "center" ? theme.mid : theme.surface} />
          </ActionIcon>
          <ActionIcon onPress={() => onAlign("right")} active={align === "right"} label="Align photo right">
            <AlignRight size={14} color={align === "right" ? theme.mid : theme.surface} />
          </ActionIcon>
          <Pressable
            onPress={() => onResize(widthPercent >= 98 ? 65 : 100)}
            accessibilityRole="button"
            accessibilityLabel={widthPercent >= 98 ? "Shrink photo" : "Full width photo"}
            className="rounded-lg px-2 py-1 active:opacity-70"
          >
            <Text
              className="text-[11px] font-extrabold"
              style={{ color: widthPercent >= 98 ? theme.mid : theme.surface }}
            >
              {widthPercent >= 98 ? "Fit" : "Full"}
            </Text>
          </Pressable>
          <View className="mx-0.5 h-3.5 w-[1px]" style={{ backgroundColor: hexToRgba(theme.surface, 0.25) }} />
          <ActionIcon onPress={() => onMove(-1)} disabled={!canMoveUp} label="Move photo up">
            <ArrowUp size={14} color={canMoveUp ? theme.surface : hexToRgba(theme.surface, 0.35)} />
          </ActionIcon>
          <ActionIcon onPress={() => onMove(1)} disabled={!canMoveDown} label="Move photo down">
            <ArrowDown size={14} color={canMoveDown ? theme.surface : hexToRgba(theme.surface, 0.35)} />
          </ActionIcon>
          <ActionIcon onPress={onDelete} label="Delete photo">
            <Trash2 size={14} color="#E05A52" />
          </ActionIcon>
        </View>
      ) : null}
    </View>
  );
}

export interface StickerActionBarProps {
  size: number;
  align: DiaryTextAlign;
  wrap?: DiaryImageWrap;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onResize: (delta: number) => void;
  onAlign: (align: DiaryTextAlign) => void;
  onToggleWrap?: () => void;
  onDuplicate: () => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
}

export function StickerActionBar({
  size,
  align,
  wrap,
  canMoveUp,
  canMoveDown,
  onResize,
  onAlign,
  onToggleWrap,
  onDuplicate,
  onMove,
  onDelete,
}: StickerActionBarProps) {
  const theme = DIARY_PAPER_THEME;
  const isWrapped = wrap === "left" || wrap === "right";
  const wrapLabel =
    wrap === "right"
      ? "Text wrap: sticker right (tap for left)"
      : wrap === "left"
        ? "Text wrap: sticker left (tap to break text)"
        : "Text wrap off (tap to wrap text beside sticker)";

  return (
    <View
      className="mt-1.5 flex-row flex-wrap items-center justify-center gap-0.5 self-center rounded-xl px-1.5 py-1"
      style={{ backgroundColor: theme.charcoal }}
    >
      {onToggleWrap ? (
        <ActionIcon onPress={onToggleWrap} active={isWrapped} label={wrapLabel}>
          <WrapText size={14} color={isWrapped ? theme.mid : theme.surface} />
        </ActionIcon>
      ) : null}
      <ActionIcon onPress={() => onResize(-8)} disabled={size <= 32} label="Shrink sticker">
        <Minus size={14} color={size <= 32 ? hexToRgba(theme.surface, 0.35) : theme.surface} />
      </ActionIcon>
      <Text
        className="min-w-[26px] text-center text-[10.5px] font-extrabold"
        style={{ color: theme.mid, fontVariant: ["tabular-nums"] }}
      >
        {size}
      </Text>
      <ActionIcon onPress={() => onResize(8)} disabled={size >= 96} label="Enlarge sticker">
        <Plus size={14} color={size >= 96 ? hexToRgba(theme.surface, 0.35) : theme.surface} />
      </ActionIcon>
      <View className="mx-0.5 h-3.5 w-[1px]" style={{ backgroundColor: hexToRgba(theme.surface, 0.25) }} />
      <ActionIcon onPress={() => onAlign("left")} active={align === "left"} label="Align sticker left">
        <AlignLeft size={14} color={align === "left" ? theme.mid : theme.surface} />
      </ActionIcon>
      <ActionIcon onPress={() => onAlign("center")} active={align === "center"} label="Align sticker center">
        <AlignCenter size={14} color={align === "center" ? theme.mid : theme.surface} />
      </ActionIcon>
      <ActionIcon onPress={() => onAlign("right")} active={align === "right"} label="Align sticker right">
        <AlignRight size={14} color={align === "right" ? theme.mid : theme.surface} />
      </ActionIcon>
      <ActionIcon onPress={onDuplicate} label="Duplicate sticker">
        <Copy size={13} color={theme.surface} />
      </ActionIcon>
      <ActionIcon onPress={() => onMove(-1)} disabled={!canMoveUp} label="Move sticker up">
        <ArrowUp size={14} color={canMoveUp ? theme.surface : hexToRgba(theme.surface, 0.35)} />
      </ActionIcon>
      <ActionIcon onPress={() => onMove(1)} disabled={!canMoveDown} label="Move sticker down">
        <ArrowDown size={14} color={canMoveDown ? theme.surface : hexToRgba(theme.surface, 0.35)} />
      </ActionIcon>
      <ActionIcon onPress={onDelete} label="Delete sticker">
        <Trash2 size={14} color="#E05A52" />
      </ActionIcon>
    </View>
  );
}

interface ResizableStickerBlockProps {
  value: string;
  size: number;
  align: DiaryTextAlign;
  wrap?: DiaryImageWrap;
  inWrapRow?: boolean;
  hideToolbar?: boolean;
  selected: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onFrameHeight?: (height: number) => void;
  onToggleWrap?: () => void;
  onSelect: () => void;
  onResize: (delta: number) => void;
  onAlign: (align: DiaryTextAlign) => void;
  onDuplicate: () => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
}

export function ResizableStickerBlock({
  value,
  size,
  align,
  wrap,
  inWrapRow = false,
  hideToolbar = false,
  selected,
  canMoveUp,
  canMoveDown,
  onFrameHeight,
  onToggleWrap,
  onSelect,
  onResize,
  onAlign,
  onDuplicate,
  onMove,
  onDelete,
}: ResizableStickerBlockProps) {
  const theme = DIARY_PAPER_THEME;
  const alignSelf = inWrapRow
    ? "flex-start"
    : align === "center"
      ? "center"
      : align === "right"
        ? "flex-end"
        : "flex-start";

  const stickerPressable = (
    <Pressable
      onPress={onSelect}
      onLayout={
        onFrameHeight
          ? (e) => {
              const h = Math.round(e.nativeEvent.layout.height);
              if (h > 0) onFrameHeight(h);
            }
          : undefined
      }
      accessibilityRole="button"
      accessibilityLabel={`Sticker ${value}. Tap to resize or arrange.`}
      className="rounded-2xl px-2.5 py-1.5"
      style={
        selected
          ? {
              borderWidth: 1.5,
              borderColor: theme.charcoal,
              backgroundColor: hexToRgba(theme.surface, 0.58),
              alignSelf,
              flexShrink: inWrapRow ? 0 : undefined,
            }
          : { alignSelf, flexShrink: inWrapRow ? 0 : undefined }
      }
    >
      <Text style={{ fontSize: size, lineHeight: Math.round(size * 1.18) }}>{value}</Text>
    </Pressable>
  );

  if (inWrapRow) {
    return stickerPressable;
  }

  return (
    <View className="my-2" style={{ alignSelf, maxWidth: "100%" }}>
      {stickerPressable}

      {selected && !hideToolbar ? (
        <StickerActionBar
          size={size}
          align={align}
          wrap={wrap}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          onResize={onResize}
          onAlign={onAlign}
          onToggleWrap={onToggleWrap}
          onDuplicate={onDuplicate}
          onMove={onMove}
          onDelete={onDelete}
        />
      ) : null}
    </View>
  );
}

function ActionIcon({
  onPress,
  label,
  disabled = false,
  active = false,
  children,
}: {
  onPress: () => void;
  label: string;
  disabled?: boolean;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: active }}
      hitSlop={4}
      className="rounded-lg p-1.5 active:opacity-70"
      style={{ backgroundColor: active ? hexToRgba("#ebf1ed", 0.16) : "transparent" }}
    >
      {children}
    </Pressable>
  );
}
