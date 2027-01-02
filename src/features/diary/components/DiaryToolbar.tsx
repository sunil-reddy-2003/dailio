import React, { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { TextInputInstance } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  Clock,
  Code2,
  Heading,
  ImagePlus,
  Images,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  Search,
  SmilePlus,
  Strikethrough,
  Underline,
  X,
} from "lucide-react-native";
import Svg, { Line, Path, Rect } from "react-native-svg";
import { hexToRgba } from "../../../theme/themes";
import { DIARY_PAPER_THEME } from "../diaryPaperTheme";
import {
  DiaryFontId,
  DiaryHeadingLevel,
  DiaryTextAlign,
  DiaryTextBlockType,
  DiaryTextStyle,
} from "../types/diary";
import { DIARY_FONTS } from "../utils/diaryFonts";
import { DIARY_EMOJIS } from "../utils/diaryEmojis";
import {
  ColorWheelIcon,
  DEFAULT_HIGHLIGHT_SWATCHES,
  DEFAULT_SWATCH_COLORS,
  DiaryColorPickerModal,
  isLightHex,
} from "./DiaryColorPicker";

export type ToolbarMenu =
  | "format"
  | "color"
  | "highlight"
  | "headings"
  | "media"
  | "spacing"
  | "align";

const HEADINGS: readonly DiaryHeadingLevel[] = [1, 2, 3, 4, 5, 6];
const LINE_SPACINGS: readonly number[] = [1.0, 1.25, 1.5, 1.75, 2.0];

const HIGHLIGHT_OPTIONS: readonly { label: string; value: string | undefined }[] = [
  { label: "None", value: undefined },
  { label: "Yellow", value: "#FFF3B0" },
  { label: "Green", value: "#BBF7D0" },
  { label: "Blue", value: "#BFDBFE" },
  { label: "Rose", value: "#FECACA" },
  { label: "Lavender", value: "#E9D5FF" },
];

function sameColor(a: string | undefined, b: string | undefined): boolean {
  return (a ?? "").trim().toUpperCase() === (b ?? "").trim().toUpperCase();
}

interface DiaryToolbarProps {
  activeMenu: ToolbarMenu | null;
  onActiveMenuChange: (menu: ToolbarMenu | null) => void;
  activeStyle: DiaryTextStyle;
  activeAlign: DiaryTextAlign;
  activeType: DiaryTextBlockType;
  activeIndent: number;
  onToggleStyleFlag: (flag: "bold" | "italic" | "underline" | "strike" | "code") => void;
  onSetFontFamily: (font: DiaryFontId) => void;
  fontsLoaded?: boolean;
  onSetColor: (color: string) => void;
  onSetHighlight: (highlight: string | undefined) => void;
  onToggleHeading: (level: DiaryHeadingLevel | undefined) => void;
  onSetLineSpacing: (multiplier: number) => void;
  onToggleBlockType: (type: DiaryTextBlockType) => void;
  onChangeIndent: (delta: -1 | 1) => void;
  onSetAlign: (align: DiaryTextAlign) => void;
  onPickGallery: () => void;
  onPickCamera: () => void;
  onInsertSticker: (value: string) => void;
  onInsertDivider: () => void;
  onInsertTimestamp: () => void;
}

function LineSpacingIcon({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="4" y1="4" x2="20" y2="4" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
      <Line x1="4" y1="20" x2="20" y2="20" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
      <Path d="M12 7v10M8.5 10L12 6.8 15.5 10M8.5 14L12 17.2 15.5 14" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function AlignBadgeIcon({ color, bg }: { color: string; bg?: string }) {
  return (
    <View
      style={{
        borderWidth: 1.5,
        borderColor: color,
        backgroundColor: bg ?? "transparent",
        borderRadius: 4,
        paddingHorizontal: 5,
        paddingVertical: 2,
      }}
    >
      <Text style={{ fontSize: 9.5, fontWeight: "800", color, letterSpacing: 0.4, includeFontPadding: false }}>
        ALIGN
      </Text>
    </View>
  );
}

function HighlightBadgeIcon({ color, fill }: { color: string; fill?: string }) {
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: 5,
        borderWidth: 1.6,
        borderColor: color,
        backgroundColor: fill ?? "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontSize: 12.5, fontWeight: "800", color, includeFontPadding: false }}>A</Text>
    </View>
  );
}

function TextColorIcon({ inkColor, barColor }: { inkColor: string; barColor: string }) {
  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: 14, fontWeight: "800", color: inkColor, lineHeight: 15, includeFontPadding: false }}>
        A
      </Text>
      <View
        style={{
          marginTop: 1.5,
          width: 16,
          height: 3,
          borderRadius: 1.5,
          backgroundColor: barColor,
        }}
      />
    </View>
  );
}

function HeadingBadgeIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Rect x="3" y="4" width="18" height="16" rx="2.5" stroke={color} strokeWidth="1.9" />
      <Line x1="7" y1="9" x2="17" y2="9" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <Line x1="7" y1="13" x2="14" y2="13" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="7" y1="16.5" x2="12" y2="16.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </Svg>
  );
}

function DividerBadgeIcon({ color, size = 20 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 4.5v2a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-2"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line x1="4.5" y1="12" x2="19.5" y2="12" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      <Path
        d="M5 19.5v-2a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v2"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default function DiaryToolbar({
  activeMenu,
  onActiveMenuChange,
  activeStyle,
  activeAlign,
  activeType,
  activeIndent,
  onToggleStyleFlag,
  onSetFontFamily,
  fontsLoaded = false,
  onSetColor,
  onSetHighlight,
  onToggleHeading,
  onSetLineSpacing,
  onToggleBlockType,
  onChangeIndent,
  onSetAlign,
  onPickGallery,
  onPickCamera,
  onInsertSticker,
  onInsertDivider,
  onInsertTimestamp,
}: DiaryToolbarProps) {
  const theme = DIARY_PAPER_THEME;
  const [pickerMode, setPickerMode] = useState<"color" | "highlight" | null>(null);
  const [fontMenuOpen, setFontMenuOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [emojiSearchOpen, setEmojiSearchOpen] = useState(false);
  const [emojiQuery, setEmojiQuery] = useState("");
  const [emojiRowWidth, setEmojiRowWidth] = useState(348);
  const emojiSearchRef = useRef<TextInputInstance | null>(null);
  const searchExpand = useSharedValue(0);
  const slideAnim = useSharedValue(0);

  const filteredEmojis = useMemo(() => {
    const q = emojiQuery.trim().toLowerCase();
    if (!q) return DIARY_EMOJIS;
    return DIARY_EMOJIS.filter((item) => item.k.includes(q) || item.e.includes(q));
  }, [emojiQuery]);

  const topRowEmojis = useMemo(() => DIARY_EMOJIS.slice(0, 8), []);
  // Keep list stable during expand/collapse so FlatList never jumps mid-animation.
  const gridEmojis = useMemo(
    () => (emojiQuery.trim().length > 0 ? filteredEmojis : DIARY_EMOJIS.slice(8)),
    [emojiQuery, filteredEmojis],
  );

  useEffect(() => {
    searchExpand.set(
      withTiming(emojiSearchOpen ? 1 : 0, {
        duration: 280,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
      }),
    );
    if (emojiSearchOpen) {
      // Wait until most of the horizontal expansion finishes so the Android keyboard doesn't stutter it.
      const timer = setTimeout(() => emojiSearchRef.current?.focus(), 200);
      return () => clearTimeout(timer);
    }
    emojiSearchRef.current?.blur();
  }, [emojiSearchOpen, searchExpand]);

  const collapsedPillWidth = 32;
  const pillLeft = Math.max(0, (emojiRowWidth / 9 - collapsedPillWidth) / 2);
  const expandedPillWidth = Math.max(collapsedPillWidth, emojiRowWidth - pillLeft * 2);
  const searchPillAnimStyle = useAnimatedStyle(() => ({
    width: interpolate(searchExpand.value, [0, 1], [collapsedPillWidth, expandedPillWidth]),
  }));

  const searchContentAnimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(searchExpand.value, [0.35, 1], [0, 1]),
  }));

  const topEmojiStripStyle = useAnimatedStyle(() => ({
    opacity: interpolate(searchExpand.value, [0, 0.55], [1, 0]),
    transform: [{ translateX: searchExpand.value * 14 }],
  }));

  const colorOptions = useMemo(
    () => [theme.ink, theme.charcoal, theme.muted, "#B24C43", "#2E9E5B", "#2C5E8A", "#7A52A0"],
    [theme.charcoal, theme.ink, theme.muted],
  );

  useEffect(() => {
    if (activeMenu !== "media") {
      setStickerOpen(false);
      setEmojiSearchOpen(false);
      setEmojiQuery("");
    }
    slideAnim.set(0);
    slideAnim.set(
      withTiming(1, {
        duration: 180,
        easing: Easing.out(Easing.cubic),
      }),
    );
  }, [activeMenu, slideAnim]);

  const rowAnimStyle = useAnimatedStyle(() => ({
    opacity: 0.4 + slideAnim.value * 0.6,
    transform: [{ translateX: (1 - slideAnim.value) * (activeMenu ? 14 : -14) }],
  }));

  const currentColor = activeStyle.color ?? theme.ink;
  const currentSpacing = activeStyle.lineHeightMultiplier ?? 1.25;

  const renderSubmenuItems = (menu: ToolbarMenu) => {
    const iconColor = (active: boolean) =>
      active ? theme.ink : hexToRgba(theme.ink, 0.4);

    if (menu === "format") {
      return (
        <View className="flex-row items-center" style={{ gap: 6 }}>
          <PillOption
            active={Boolean(activeStyle.bold)}
            onPress={() => onToggleStyleFlag("bold")}
            label="Bold"
          >
            <Bold size={18} color={iconColor(Boolean(activeStyle.bold))} strokeWidth={activeStyle.bold ? 3 : 2.2} />
          </PillOption>
          <PillOption
            active={Boolean(activeStyle.italic)}
            onPress={() => onToggleStyleFlag("italic")}
            label="Italic"
          >
            <Italic size={18} color={iconColor(Boolean(activeStyle.italic))} strokeWidth={activeStyle.italic ? 2.8 : 2.1} />
          </PillOption>
          <PillOption
            active={Boolean(activeStyle.underline)}
            onPress={() => onToggleStyleFlag("underline")}
            label="Underline"
          >
            <Underline size={18} color={iconColor(Boolean(activeStyle.underline))} strokeWidth={activeStyle.underline ? 2.8 : 2.1} />
          </PillOption>
          <PillOption
            active={Boolean(activeStyle.strike)}
            onPress={() => onToggleStyleFlag("strike")}
            label="Strikethrough"
          >
            <Strikethrough size={18} color={iconColor(Boolean(activeStyle.strike))} strokeWidth={activeStyle.strike ? 2.8 : 2.1} />
          </PillOption>
          <PillOption
            active={Boolean(activeStyle.code)}
            onPress={() => onToggleStyleFlag("code")}
            label="Code"
          >
            <Code2 size={18} color={iconColor(Boolean(activeStyle.code))} strokeWidth={activeStyle.code ? 2.8 : 2.1} />
          </PillOption>

          <View style={{ width: 1, height: 18, backgroundColor: hexToRgba(theme.slate, 0.45), marginHorizontal: 2 }} />

          {(() => {
            const activeFontId: DiaryFontId = activeStyle.fontFamily ?? "default";
            const activeFont = DIARY_FONTS.find((f) => f.id === activeFontId) ?? DIARY_FONTS[0];
            return (
              <Pressable
                onPress={() => setFontMenuOpen(true)}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={`Font style: ${activeFont.label}. Tap to change.`}
                className="flex-row items-center gap-1 rounded-lg px-2.5 py-1.5 active:opacity-70"
                style={{ backgroundColor: hexToRgba(theme.ink, 0.06) }}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: fontsLoaded ? activeFont.previewFamily : undefined,
                    fontSize: activeFont.id === "caveat" ? 16 : activeFont.id === "dancing" ? 15 : 13,
                    fontWeight: activeFont.previewFamily && fontsLoaded ? undefined : "600",
                    color: theme.ink,
                  }}
                >
                  {activeFont.label}
                </Text>
                <ChevronDown size={14} color={hexToRgba(theme.ink, 0.65)} strokeWidth={2.4} />
              </Pressable>
            );
          })()}
        </View>
      );
    }

    if (menu === "headings") {
      const isNormal = !activeStyle.heading;
      return (
        <View className="flex-row items-center" style={{ gap: 6 }}>
          <PillOption
            active={isNormal}
            onPress={() => onToggleHeading(undefined)}
            label="Normal text"
            wide
          >
            <Text
              style={{
                fontSize: 13.5,
                fontWeight: isNormal ? "900" : "600",
                color: iconColor(isNormal),
                includeFontPadding: false,
              }}
            >
              Normal
            </Text>
          </PillOption>
          {HEADINGS.map((level) => {
            const selected = activeStyle.heading === level;
            return (
              <PillOption
                key={level}
                active={selected}
                onPress={() => onToggleHeading(level)}
                label={`Heading ${level}`}
                wide
              >
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: selected ? "900" : "600",
                    color: iconColor(selected),
                    includeFontPadding: false,
                  }}
                >
                  H{level}
                </Text>
              </PillOption>
            );
          })}
        </View>
      );
    }

    if (menu === "media") {
      return (
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <PillOption active={false} onPress={onPickGallery} label="Add photo from gallery">
            <ImagePlus size={19} color={hexToRgba(theme.ink, 0.72)} strokeWidth={2.1} />
          </PillOption>
          <PillOption active={false} onPress={onPickCamera} label="Take photo with camera">
            <Camera size={19} color={hexToRgba(theme.ink, 0.72)} strokeWidth={2.1} />
          </PillOption>
          <PillOption
            active={stickerOpen}
            onPress={() => setStickerOpen((prev) => !prev)}
            label="Insert sticker"
          >
            <SmilePlus size={19} color={iconColor(stickerOpen)} strokeWidth={2.1} />
          </PillOption>
        </View>
      );
    }

    if (menu === "align") {
      return (
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <PillOption
            active={activeAlign === "left"}
            onPress={() => onSetAlign("left")}
            label="Align left"
          >
            <AlignLeft size={19} color={iconColor(activeAlign === "left")} strokeWidth={activeAlign === "left" ? 2.8 : 2.1} />
          </PillOption>
          <PillOption
            active={activeAlign === "center"}
            onPress={() => onSetAlign("center")}
            label="Align center"
          >
            <AlignCenter size={19} color={iconColor(activeAlign === "center")} strokeWidth={activeAlign === "center" ? 2.8 : 2.1} />
          </PillOption>
          <PillOption
            active={activeAlign === "right"}
            onPress={() => onSetAlign("right")}
            label="Align right"
          >
            <AlignRight size={19} color={iconColor(activeAlign === "right")} strokeWidth={activeAlign === "right" ? 2.8 : 2.1} />
          </PillOption>
          <PillOption
            active={activeAlign === "justify"}
            onPress={() => onSetAlign("justify")}
            label="Justify"
          >
            <AlignJustify size={19} color={iconColor(activeAlign === "justify")} strokeWidth={activeAlign === "justify" ? 2.8 : 2.1} />
          </PillOption>
        </View>
      );
    }

    if (menu === "color") {
      return (
        <View className="flex-row items-center" style={{ gap: 6 }}>
          <Pressable
            onPress={() => setPickerMode("color")}
            accessibilityRole="button"
            accessibilityLabel="Open text color picker"
            hitSlop={4}
            className="h-8 w-8 items-center justify-center rounded-full active:opacity-75"
          >
            <ColorWheelIcon currentColor={currentColor} size={24} />
          </Pressable>
          <View style={{ width: 1, height: 18, backgroundColor: hexToRgba(theme.slate, 0.35), marginHorizontal: 2 }} />
          {colorOptions.map((c) => {
            const selected = sameColor(currentColor, c);
            const light = isLightHex(c);
            return (
              <Pressable
                key={c}
                onPress={() => onSetColor(c)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Text color ${c}`}
                hitSlop={3}
                className="h-7 w-7 items-center justify-center rounded-full active:opacity-75"
                style={{
                  backgroundColor: c,
                  borderWidth: selected ? 2.5 : 1,
                  borderColor: selected ? theme.ink : hexToRgba(theme.slate, 0.35),
                }}
              >
                {selected ? (
                  <Check size={12} color={light ? "#121212" : "#FFFFFF"} strokeWidth={3} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      );
    }

    if (menu === "highlight") {
      return (
        <View className="flex-row items-center" style={{ gap: 6 }}>
          <Pressable
            onPress={() => setPickerMode("highlight")}
            accessibilityRole="button"
            accessibilityLabel="Open highlight color picker"
            hitSlop={4}
            className="h-8 w-8 items-center justify-center rounded-full active:opacity-75"
          >
            <ColorWheelIcon currentColor={activeStyle.highlight ?? theme.surface} size={24} />
          </Pressable>
          <View style={{ width: 1, height: 18, backgroundColor: hexToRgba(theme.slate, 0.35), marginHorizontal: 2 }} />
          {HIGHLIGHT_OPTIONS.map((opt) => {
            const selected = sameColor(activeStyle.highlight, opt.value);
            return (
              <Pressable
                key={opt.label}
                onPress={() => onSetHighlight(opt.value)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Highlight ${opt.label}`}
                hitSlop={3}
                className="h-7 w-7 items-center justify-center rounded-full active:opacity-75"
                style={{
                  backgroundColor: opt.value ?? theme.surface,
                  borderWidth: selected ? 2.5 : 1,
                  borderColor: selected ? theme.ink : hexToRgba(theme.slate, 0.38),
                }}
              >
                {!opt.value ? (
                  <View
                    style={{
                      width: 14,
                      height: 2,
                      borderRadius: 1,
                      backgroundColor: selected ? theme.ink : hexToRgba(theme.ink, 0.5),
                      transform: [{ rotate: "-45deg" }],
                    }}
                  />
                ) : selected ? (
                  <Check size={12} color="#121212" strokeWidth={3} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      );
    }

    // spacing
    return (
      <View className="flex-row items-center" style={{ gap: 6 }}>
        {LINE_SPACINGS.map((val) => {
          const selected = Math.abs(currentSpacing - val) < 0.05;
          return (
            <PillOption
              key={val}
              active={selected}
              onPress={() => onSetLineSpacing(val)}
              label={`Line spacing ${val}`}
              wide
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: selected ? "900" : "600",
                  color: iconColor(selected),
                  includeFontPadding: false,
                }}
              >
                {val}×
              </Text>
            </PillOption>
          );
        })}
      </View>
    );
  };

  return (
    <View
      style={{
        backgroundColor: activeMenu ? hexToRgba(theme.mid, 0.85) : theme.surface,
        borderTopWidth: 1,
        borderTopColor: activeMenu
          ? hexToRgba(theme.slate, 0.4)
          : hexToRgba(theme.slate, 0.25),
        paddingBottom: Platform.OS === "ios" ? 10 : 6,
      }}
    >
      {/* 9-column scrollable emoji keyboard drawer with expandable inline search */}
      {stickerOpen && activeMenu === "media" ? (
        <View
          style={{
            backgroundColor: theme.surface,
            borderBottomWidth: 1,
            borderBottomColor: hexToRgba(theme.slate, 0.25),
            paddingHorizontal: 6,
            paddingTop: 6,
            paddingBottom: 4,
          }}
        >
          {/* Row 1: Both layers stay mounted so the left search circle expands smoothly to full width */}
          <View
            onLayout={(e) => {
              const nextW = e.nativeEvent.layout.width;
              if (nextW > 0 && Math.abs(nextW - emojiRowWidth) > 1) {
                setEmojiRowWidth(nextW);
              }
            }}
            style={{ height: 40, marginBottom: 2, justifyContent: "center", overflow: "hidden" }}
          >
            {/* First 8 emojis fade and drift softly out as the search pill expands */}
            <Animated.View
              pointerEvents={emojiSearchOpen ? "none" : "auto"}
              style={[
                {
                  flexDirection: "row",
                  marginLeft: emojiRowWidth / 9,
                  height: 38,
                },
                topEmojiStripStyle,
              ]}
            >
              {topRowEmojis.map((item, idx) => (
                <Pressable
                  key={`${item.e}-${idx}`}
                  onPress={() => {
                    onInsertSticker(item.e);
                    setStickerOpen(false);
                    setEmojiSearchOpen(false);
                    setEmojiQuery("");
                    onActiveMenuChange(null);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Insert ${item.e} emoji`}
                  style={{
                    width: "12.5%",
                    height: 38,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 8,
                  }}
                  className="active:opacity-60"
                >
                  <Text style={{ fontSize: 22 }}>{item.e}</Text>
                </Pressable>
              ))}
            </Animated.View>

            {/* Expanding search pill overlaid smoothly from the exact left search slot */}
            <Animated.View
              style={[
                {
                  position: "absolute",
                  left: pillLeft,
                  top: 4,
                  height: 32,
                  borderRadius: 16,
                  flexDirection: "row",
                  alignItems: "center",
                  overflow: "hidden",
                  backgroundColor: hexToRgba(theme.mid, 0.72),
                },
                searchPillAnimStyle,
              ]}
            >
              <Pressable
                onPress={() => {
                  if (!emojiSearchOpen) setEmojiSearchOpen(true);
                  else emojiSearchRef.current?.focus();
                }}
                accessibilityRole="button"
                accessibilityLabel="Search emojis"
                style={{
                  width: collapsedPillWidth,
                  height: 32,
                  flexShrink: 0,
                  alignItems: "center",
                  justifyContent: "center",
                }}
                className="active:opacity-60"
              >
                <Search size={15} color={theme.charcoal} strokeWidth={2.3} />
              </Pressable>

              <Animated.View
                pointerEvents={emojiSearchOpen ? "auto" : "none"}
                style={[
                  {
                    width: Math.max(120, expandedPillWidth - collapsedPillWidth - 8),
                    flexDirection: "row",
                    alignItems: "center",
                    paddingRight: 6,
                  },
                  searchContentAnimStyle,
                ]}
              >
                <TextInput
                  ref={emojiSearchRef}
                  value={emojiQuery}
                  onChangeText={setEmojiQuery}
                  placeholder="Search emojis..."
                  placeholderTextColor={theme.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    flex: 1,
                    paddingVertical: 0,
                    paddingLeft: 2,
                    fontSize: 13,
                    color: theme.ink,
                    includeFontPadding: false,
                  }}
                  accessibilityLabel="Search emojis"
                />
                <Pressable
                  onPress={() => {
                    if (emojiQuery.length > 0) setEmojiQuery("");
                    else setEmojiSearchOpen(false);
                  }}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={emojiQuery.length > 0 ? "Clear search" : "Close search"}
                  className="ml-1 h-6 w-6 shrink-0 items-center justify-center rounded-full active:opacity-60"
                >
                  <X size={14} color={theme.charcoal} strokeWidth={2.4} />
                </Pressable>
              </Animated.View>
            </Animated.View>
          </View>

          {emojiSearchOpen && gridEmojis.length === 0 ? (
            <View style={{ height: 114, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 12.5, color: theme.muted }}>No emojis match</Text>
            </View>
          ) : (
            <FlatList
              data={gridEmojis}
              keyExtractor={(item, index) => `${item.e}-${index}`}
              numColumns={9}
              style={{ maxHeight: 158 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              nestedScrollEnabled
              removeClippedSubviews={Platform.OS === "android"}
              initialNumToRender={5}
              maxToRenderPerBatch={6}
              windowSize={5}
              getItemLayout={(_, index) => ({ length: 38, offset: 38 * index, index })}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    onInsertSticker(item.e);
                    setStickerOpen(false);
                    setEmojiSearchOpen(false);
                    setEmojiQuery("");
                    onActiveMenuChange(null);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Insert ${item.e} emoji`}
                  style={{
                    width: "11.111%",
                    height: 38,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 8,
                  }}
                  className="active:opacity-60"
                >
                  <Text style={{ fontSize: 22 }}>{item.e}</Text>
                </Pressable>
              )}
            />
          )}
        </View>
      ) : null}

      {/* Main swipable bar OR left-angle drill-down submenu */}
      <Animated.View style={[{ minHeight: 52, justifyContent: "center" }, rowAnimStyle]}>
        {activeMenu ? (
          <View className="flex-row items-center px-2 py-1.5">
            <Pressable
              onPress={() => onActiveMenuChange(null)}
              accessibilityRole="button"
              accessibilityLabel="Back to toolbar"
              hitSlop={6}
              className="mr-1 h-9 w-9 items-center justify-center rounded-full active:opacity-60"
            >
              <ChevronLeft size={22} color={theme.ink} strokeWidth={2.7} />
            </Pressable>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={{
                alignItems: "center",
                paddingHorizontal: 4,
                paddingVertical: 4,
                paddingRight: 12,
              }}
            >
              {renderSubmenuItems(activeMenu)}
            </ScrollView>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerStyle={{
              alignItems: "center",
              paddingHorizontal: 10,
              paddingVertical: 6,
              gap: 4,
            }}
          >
            <BarButton onPress={() => onActiveMenuChange("format")} label="Text format">
              <Text style={{ fontSize: 16, fontWeight: "800", color: theme.ink, includeFontPadding: false }}>
                Aa
              </Text>
            </BarButton>

            <BarButton onPress={() => onActiveMenuChange("color")} label="Text color">
              <TextColorIcon inkColor={theme.ink} barColor={currentColor} />
            </BarButton>

            <BarButton onPress={() => onActiveMenuChange("highlight")} label="Text highlight">
              <HighlightBadgeIcon color={theme.ink} fill={activeStyle.highlight} />
            </BarButton>

            <BarButton
              onPress={() => onActiveMenuChange("headings")}
              active={Boolean(activeStyle.heading)}
              label="Headings"
            >
              {activeStyle.heading ? (
                <View className="flex-row items-center">
                  <Heading size={15} color={theme.ink} strokeWidth={2.7} />
                  <Text style={{ fontSize: 11, fontWeight: "900", color: theme.ink }}>
                    {activeStyle.heading}
                  </Text>
                </View>
              ) : (
                <HeadingBadgeIcon color={hexToRgba(theme.ink, 0.52)} />
              )}
            </BarButton>

            <BarButton onPress={() => onActiveMenuChange("media")} label="Insert photo">
              <Images size={20} color={hexToRgba(theme.ink, 0.52)} strokeWidth={2} />
            </BarButton>

            <View className="mx-0.5 h-5 w-[1px]" style={{ backgroundColor: hexToRgba(theme.slate, 0.3) }} />

            <BarButton
              onPress={() => onToggleBlockType("bullet")}
              active={activeType === "bullet"}
              label="Bullet list"
            >
              <List
                size={20}
                color={activeType === "bullet" ? theme.ink : hexToRgba(theme.ink, 0.45)}
                strokeWidth={activeType === "bullet" ? 2.8 : 2.1}
              />
            </BarButton>

            <BarButton
              onPress={() => onToggleBlockType("numbered")}
              active={activeType === "numbered"}
              label="Numbered list"
            >
              <ListOrdered
                size={20}
                color={activeType === "numbered" ? theme.ink : hexToRgba(theme.ink, 0.45)}
                strokeWidth={activeType === "numbered" ? 2.8 : 2.1}
              />
            </BarButton>

            <BarButton
              onPress={() => onToggleBlockType("checklist")}
              active={activeType === "checklist"}
              label="Checklist"
            >
              <ListTodo
                size={20}
                color={activeType === "checklist" ? theme.ink : hexToRgba(theme.ink, 0.45)}
                strokeWidth={activeType === "checklist" ? 2.8 : 2.1}
              />
            </BarButton>

            <BarButton
              onPress={() => onToggleBlockType("quote")}
              active={activeType === "quote"}
              label="Quote"
            >
              <Quote
                size={18}
                color={activeType === "quote" ? theme.ink : hexToRgba(theme.ink, 0.45)}
                strokeWidth={activeType === "quote" ? 2.8 : 2.1}
              />
            </BarButton>

            <BarButton onPress={() => onActiveMenuChange("spacing")} label="Line spacing">
              <LineSpacingIcon color={hexToRgba(theme.ink, 0.52)} size={20} />
            </BarButton>

            <BarButton
              onPress={() => onChangeIndent(-1)}
              disabled={activeIndent <= 0}
              label="Decrease indent"
            >
              <IndentDecrease
                size={20}
                color={activeIndent <= 0 ? hexToRgba(theme.ink, 0.22) : hexToRgba(theme.ink, 0.72)}
                strokeWidth={2.2}
              />
            </BarButton>

            <BarButton
              onPress={() => onChangeIndent(1)}
              disabled={activeIndent >= 4}
              label="Increase indent"
            >
              <IndentIncrease
                size={20}
                color={activeIndent >= 4 ? hexToRgba(theme.ink, 0.22) : hexToRgba(theme.ink, 0.72)}
                strokeWidth={2.2}
              />
            </BarButton>

            <BarButton onPress={() => onActiveMenuChange("align")} label="Text alignment">
              <AlignBadgeIcon color={hexToRgba(theme.ink, 0.55)} />
            </BarButton>

            <View className="mx-0.5 h-5 w-[1px]" style={{ backgroundColor: hexToRgba(theme.slate, 0.3) }} />

            <BarButton onPress={onInsertDivider} label="Insert divider">
              <DividerBadgeIcon color={hexToRgba(theme.ink, 0.52)} size={20} />
            </BarButton>

            <BarButton onPress={onInsertTimestamp} label="Insert timestamp">
              <Clock size={19} color={hexToRgba(theme.ink, 0.52)} strokeWidth={2.1} />
            </BarButton>
          </ScrollView>
        )}
      </Animated.View>

      <DiaryColorPickerModal
        visible={pickerMode !== null}
        title={pickerMode === "highlight" ? "Highlight color" : "Text color"}
        currentColor={pickerMode === "highlight" ? activeStyle.highlight : currentColor}
        presets={pickerMode === "highlight" ? DEFAULT_HIGHLIGHT_SWATCHES : DEFAULT_SWATCH_COLORS}
        allowClear={pickerMode === "highlight"}
        onSelect={(color) => {
          if (pickerMode === "highlight") {
            onSetHighlight(color);
          } else if (color) {
            onSetColor(color);
          }
        }}
        onClose={() => setPickerMode(null)}
      />

      {/* Diary Font Style Picker */}
      <Modal
        visible={fontMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFontMenuOpen(false)}
      >
        <View
          className="flex-1 items-center justify-center px-6"
          style={{ backgroundColor: "rgba(18, 18, 18, 0.42)" }}
        >
          <Pressable
            className="absolute inset-0"
            onPress={() => setFontMenuOpen(false)}
            accessibilityLabel="Close font menu"
          />
          <View
            className="w-full max-w-[290px] overflow-hidden rounded-[20px] p-3"
            style={{ backgroundColor: theme.surface }}
          >
            <Text className="px-2 pb-2 pt-1 text-[14px] font-extrabold" style={{ color: theme.ink }}>
              Font style
            </Text>
            {DIARY_FONTS.map((font) => {
              const selected = (activeStyle.fontFamily ?? "default") === font.id;
              return (
                <Pressable
                  key={font.id}
                  onPress={() => {
                    onSetFontFamily(font.id);
                    setFontMenuOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  className="flex-row items-center justify-between rounded-xl px-3 py-2.5 active:opacity-70"
                  style={{
                    backgroundColor: selected ? hexToRgba(theme.mid, 0.9) : "transparent",
                  }}
                >
                  <View className="flex-1 pr-3">
                    <Text
                      style={{
                        fontFamily: fontsLoaded ? font.previewFamily : undefined,
                        fontSize: Math.round(16 * font.sizeScale),
                        fontWeight: font.previewFamily && fontsLoaded ? undefined : selected ? "700" : "500",
                        color: theme.ink,
                      }}
                    >
                      {font.label}
                    </Text>
                    <Text className="text-[10.5px]" style={{ color: theme.muted }}>
                      {font.subtitle}
                    </Text>
                  </View>
                  {selected ? <Check size={16} color={theme.ink} strokeWidth={2.8} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function BarButton({
  onPress,
  label,
  active = false,
  disabled = false,
  children,
}: {
  onPress: () => void;
  label: string;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      className="h-10 min-w-[38px] items-center justify-center rounded-xl px-2 active:opacity-60"
    >
      {children}
    </Pressable>
  );
}

function PillOption({
  onPress,
  label,
  active = false,
  wide = false,
  children,
}: {
  onPress: () => void;
  label: string;
  active?: boolean;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      hitSlop={2}
      className="h-9 items-center justify-center rounded-full active:opacity-60"
      style={{
        minWidth: wide ? 40 : 35,
        paddingHorizontal: wide ? 8 : 4,
      }}
    >
      {children}
    </Pressable>
  );
}
