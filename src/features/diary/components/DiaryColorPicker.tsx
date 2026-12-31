import React, { useState } from "react";
import { Modal, Pressable, Text, TextInput, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { Check, X } from "lucide-react-native";
import { hexToRgba } from "../../../theme/themes";
import { DIARY_PAPER_THEME } from "../diaryPaperTheme";

export const DEFAULT_SWATCH_COLORS: readonly string[] = [
  "#121212",
  "#4B5563",
  "#81938A",
  "#B24C43",
  "#E67E22",
  "#D4A017",
  "#2E9E5B",
  "#2E6F5E",
  "#3B6B9B",
  "#1E40AF",
  "#7A5B96",
  "#C2418A",
];

export const DEFAULT_HIGHLIGHT_SWATCHES: readonly string[] = [
  "#FFF3B0",
  "#FDE68A",
  "#FED7AA",
  "#FECACA",
  "#FBCFE8",
  "#E9D5FF",
  "#C7D2FE",
  "#BFDBFE",
  "#BAE6FD",
  "#A7F3D0",
  "#BBF7D0",
  "#B9CABE",
];

export function normalizeHex(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned.split("");
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned}`.toUpperCase();
  }
  return null;
}

export function isLightHex(hex: string): boolean {
  const norm = normalizeHex(hex);
  if (!norm) return false;
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 180;
}

/** Multi-color ring icon showing the currently selected color in its center. */
export function ColorWheelIcon({ currentColor, size = 22 }: { currentColor: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2 A10 10 0 0 1 20.66 7 L12 12 Z" fill="#EF4444" />
      <Path d="M20.66 7 A10 10 0 0 1 20.66 17 L12 12 Z" fill="#F59E0B" />
      <Path d="M20.66 17 A10 10 0 0 1 12 22 L12 12 Z" fill="#22C55E" />
      <Path d="M12 22 A10 10 0 0 1 3.34 17 L12 12 Z" fill="#06B6D4" />
      <Path d="M3.34 17 A10 10 0 0 1 3.34 7 L12 12 Z" fill="#3B82F6" />
      <Path d="M3.34 7 A10 10 0 0 1 12 2 L12 12 Z" fill="#A855F7" />
      <Circle cx="12" cy="12" r="5" fill={currentColor} stroke="#FFFFFF" strokeWidth="1.5" />
    </Svg>
  );
}

interface DiaryColorPickerModalProps {
  visible: boolean;
  title: string;
  currentColor: string | undefined;
  presets?: readonly string[];
  allowClear?: boolean;
  onSelect: (color: string | undefined) => void;
  onClose: () => void;
}

export function DiaryColorPickerModal({
  visible,
  title,
  currentColor,
  presets = DEFAULT_SWATCH_COLORS,
  allowClear = false,
  onSelect,
  onClose,
}: DiaryColorPickerModalProps) {
  const theme = DIARY_PAPER_THEME;
  const [hexDraft, setHexDraft] = useState("");
  const [hexError, setHexError] = useState(false);

  const fallback = currentColor ?? theme.ink;
  const activeNormalized = currentColor ? normalizeHex(currentColor) : null;
  const gridItems: (string | undefined)[] = allowClear
    ? [undefined, ...presets.slice(0, 11)]
    : [...presets];

  const previewHex = normalizeHex(hexDraft) ?? fallback;

  const applyCustomHex = () => {
    const valid = normalizeHex(hexDraft);
    if (!valid) {
      setHexError(true);
      return;
    }
    setHexError(false);
    setHexDraft("");
    onSelect(valid);
    onClose();
  };

  const handleClose = () => {
    setHexError(false);
    setHexDraft("");
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View
        className="flex-1 items-center justify-center px-6"
        style={{ backgroundColor: "rgba(18, 18, 18, 0.45)" }}
      >
        <Pressable
          className="absolute inset-0"
          onPress={handleClose}
          accessibilityLabel="Close color picker"
        />
        <View
          className="w-full max-w-[272px] rounded-[20px] p-4"
          style={{ backgroundColor: theme.surface }}
        >
          <View className="mb-2.5 flex-row items-center justify-between">
            <Text className="text-[14.5px] font-extrabold" style={{ color: theme.ink }}>
              {title}
            </Text>
            <Pressable
              onPress={handleClose}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="h-7 w-7 items-center justify-center rounded-full active:opacity-65"
            >
              <X size={16} color={theme.muted} strokeWidth={2.3} />
            </Pressable>
          </View>

          <View className="flex-row flex-wrap" style={{ rowGap: 8 }}>
            {gridItems.map((swatch, idx) => {
              if (swatch === undefined) {
                const active = !currentColor;
                return (
                  <Pressable
                    key={`none-${idx}`}
                    onPress={() => {
                      onSelect(undefined);
                      handleClose();
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel="No highlight"
                    style={{
                      width: "16.66%",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <View
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 15,
                        backgroundColor: theme.surface,
                        alignItems: "center",
                        justifyContent: "center",
                        borderWidth: active ? 2.5 : 1,
                        borderColor: active ? theme.ink : hexToRgba(theme.slate, 0.45),
                      }}
                    >
                      <View
                        style={{
                          width: 18,
                          height: 2,
                          borderRadius: 1,
                          backgroundColor: active ? theme.ink : hexToRgba(theme.ink, 0.5),
                          transform: [{ rotate: "-45deg" }],
                        }}
                      />
                    </View>
                  </Pressable>
                );
              }
              const active = activeNormalized === swatch.toUpperCase();
              const light = isLightHex(swatch);
              return (
                <Pressable
                  key={swatch}
                  onPress={() => {
                    onSelect(swatch);
                    handleClose();
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Color ${swatch}`}
                  style={{
                    width: "16.66%",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 15,
                      backgroundColor: swatch,
                      alignItems: "center",
                      justifyContent: "center",
                      borderWidth: active ? 2.5 : light ? 1 : 0,
                      borderColor: active ? theme.ink : hexToRgba(theme.slate, 0.45),
                    }}
                  >
                    {active ? (
                      <Check
                        size={13}
                        color={light ? "#121212" : "#FFFFFF"}
                        strokeWidth={3}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <Text className="mb-1.5 mt-3.5 text-[11px] font-semibold" style={{ color: theme.muted }}>
            Custom color
          </Text>
          <View className="flex-row items-center gap-2">
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                backgroundColor: previewHex,
                borderWidth: 1,
                borderColor: hexToRgba(theme.slate, 0.35),
              }}
            />
            <TextInput
              value={hexDraft}
              onChangeText={(text) => {
                setHexDraft(text);
                if (hexError) setHexError(false);
              }}
              placeholder={activeNormalized ?? "#3B6B9B"}
              placeholderTextColor={hexToRgba(theme.muted, 0.6)}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={7}
              onSubmitEditing={applyCustomHex}
              className="flex-1 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold"
              style={{
                color: theme.ink,
                backgroundColor: hexToRgba(theme.mid, 0.45),
                borderWidth: hexError ? 1.5 : 0,
                borderColor: "#D94B43",
              }}
            />
            <Pressable
              onPress={applyCustomHex}
              accessibilityRole="button"
              accessibilityLabel="Apply custom color"
              className="rounded-lg px-3 py-2 active:opacity-80"
              style={{ backgroundColor: theme.charcoal }}
            >
              <Text className="text-[12px] font-bold" style={{ color: theme.surface }}>
                Apply
              </Text>
            </Pressable>
          </View>
          {hexError ? (
            <Text className="mt-1.5 text-[11px] font-medium" style={{ color: "#D94B43" }}>
              Enter a valid hex code (e.g. #2E9E5B).
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
