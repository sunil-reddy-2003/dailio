import React, { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Trash2 } from "lucide-react-native";
import { hexToRgba } from "../../../theme/themes";
import { DIARY_PAPER_THEME } from "../diaryPaperTheme";
import { DiaryDividerBlock as DividerData, DiaryDividerStyle } from "../types/diary";
import { ColorWheelIcon, DiaryColorPickerModal } from "./DiaryColorPicker";

const MIN_THICKNESS = 1;
const MAX_THICKNESS = 6;

const STYLE_OPTIONS: readonly {
  id: DiaryDividerStyle;
  label: string;
  dash: string | undefined;
  cap: "butt" | "round";
}[] = [
  { id: "solid", label: "Solid", dash: undefined, cap: "butt" },
  { id: "dashed", label: "Dashed", dash: "5,3.5", cap: "butt" },
  { id: "dotted", label: "Dotted", dash: "0.1,4.5", cap: "round" },
];

interface Props {
  block: DividerData;
  selected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<Pick<DividerData, "style" | "thickness" | "color">>) => void;
  onDelete: () => void;
}

export default function DiaryDividerBlock({ block, selected, onSelect, onChange, onDelete }: Props) {
  const theme = DIARY_PAPER_THEME;
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const [colorModalOpen, setColorModalOpen] = useState(false);

  const divStyle: DiaryDividerStyle = block.style ?? "solid";
  const divThickness = Math.max(MIN_THICKNESS, Math.min(MAX_THICKNESS, block.thickness ?? 1));
  const divColor = block.color ?? theme.slate;
  const strokeColor = block.color ? divColor : hexToRgba(theme.slate, selected ? 1 : 0.6);
  const svgH = Math.max(10, divThickness + 6);
  const cy = svgH / 2;
  const activeStyleMeta = STYLE_OPTIONS.find((s) => s.id === divStyle) ?? STYLE_OPTIONS[0];
  const dashArray =
    divStyle === "dashed"
      ? `${Math.max(6, divThickness * 3)},${Math.max(5, divThickness * 2.2)}`
      : divStyle === "dotted"
        ? `0.1,${Math.max(5, divThickness * 2.4)}`
        : undefined;

  return (
    <View style={{ paddingVertical: 8 }}>
      <Pressable
        onPress={onSelect}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Divider. Tap to customize or delete."
        style={{ paddingVertical: 6 }}
      >
        <Svg width="100%" height={svgH}>
          <Line
            x1={divThickness}
            y1={cy}
            x2="100%"
            y2={cy}
            stroke={strokeColor}
            strokeWidth={divThickness}
            strokeDasharray={dashArray}
            strokeLinecap={divStyle === "dotted" ? "round" : "butt"}
          />
        </Svg>
      </Pressable>

      {selected ? (
        <View
          className="mt-1 flex-row items-center self-center rounded-xl px-1.5 py-1.5"
          style={{ backgroundColor: theme.charcoal, gap: 4 }}
        >
          {/* Line Style Dropdown Trigger */}
          <Pressable
            onPress={() => setStyleMenuOpen(true)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={`Divider style: ${activeStyleMeta.label}. Tap to change.`}
            className="flex-row items-center gap-1 px-2 py-1 active:opacity-75"
          >
            <View className="items-center" style={{ minWidth: 46 }}>
              <Text
                style={{
                  fontSize: 10,
                  lineHeight: 13,
                  fontWeight: "600",
                  textAlign: "center",
                  paddingHorizontal: 2,
                  color: hexToRgba(theme.surface, 0.9),
                }}
              >
                {activeStyleMeta.label}
              </Text>
              <Svg width={38} height={6} style={{ marginTop: 1 }}>
                <Line
                  x1={1}
                  y1={3}
                  x2={37}
                  y2={3}
                  stroke={theme.surface}
                  strokeWidth={2}
                  strokeDasharray={activeStyleMeta.dash}
                  strokeLinecap={activeStyleMeta.cap}
                />
              </Svg>
            </View>
            <ChevronDown size={14} color={theme.surface} strokeWidth={2.4} />
          </Pressable>

          <View style={{ width: 1, height: 18, backgroundColor: hexToRgba(theme.surface, 0.2) }} />

          {/* Thickness Stepper (< value >) */}
          <View className="flex-row items-center" style={{ gap: 2 }}>
            <Pressable
              onPress={() => onChange({ thickness: Math.max(MIN_THICKNESS, divThickness - 1) })}
              disabled={divThickness <= MIN_THICKNESS}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Decrease thickness"
              className="h-7 w-7 items-center justify-center rounded-lg active:opacity-70 disabled:opacity-30"
            >
              <ChevronLeft size={16} color={theme.surface} strokeWidth={2.4} />
            </Pressable>
            <Text
              style={{
                minWidth: 26,
                textAlign: "center",
                fontSize: 12,
                fontWeight: "700",
                color: theme.surface,
                fontVariant: ["tabular-nums"],
              }}
            >
              {divThickness}px
            </Text>
            <Pressable
              onPress={() => onChange({ thickness: Math.min(MAX_THICKNESS, divThickness + 1) })}
              disabled={divThickness >= MAX_THICKNESS}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Increase thickness"
              className="h-7 w-7 items-center justify-center rounded-lg active:opacity-70 disabled:opacity-30"
            >
              <ChevronRight size={16} color={theme.surface} strokeWidth={2.4} />
            </Pressable>
          </View>

          <View style={{ width: 1, height: 18, backgroundColor: hexToRgba(theme.surface, 0.2) }} />

          {/* Mixed Color Wheel Picker Button */}
          <Pressable
            onPress={() => setColorModalOpen(true)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Change divider color"
            className="h-7 w-7 items-center justify-center rounded-full active:opacity-75"
          >
            <ColorWheelIcon currentColor={divColor} size={20} />
          </Pressable>

          <View style={{ width: 1, height: 18, backgroundColor: hexToRgba(theme.surface, 0.2) }} />

          {/* Delete */}
          <Pressable
            onPress={onDelete}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Delete divider"
            className="h-7 w-7 items-center justify-center rounded-lg active:opacity-75"
          >
            <Trash2 size={15} color="#E05A52" />
          </Pressable>
        </View>
      ) : null}

      {/* Line Style Dropdown Modal */}
      <Modal
        visible={styleMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setStyleMenuOpen(false)}
      >
        <View
          className="flex-1 items-center justify-center px-8"
          style={{ backgroundColor: "rgba(18, 18, 18, 0.4)" }}
        >
          <Pressable
            className="absolute inset-0"
            onPress={() => setStyleMenuOpen(false)}
            accessibilityLabel="Close line style menu"
          />
          <View
            className="w-full max-w-[230px] overflow-hidden rounded-2xl p-2"
            style={{ backgroundColor: theme.surface }}
          >
            {STYLE_OPTIONS.map((opt) => {
              const active = divStyle === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    onChange({ style: opt.id });
                    setStyleMenuOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  className="flex-row items-center justify-between rounded-xl px-3 py-3 active:opacity-70"
                  style={{
                    backgroundColor: active ? hexToRgba(theme.mid, 0.55) : "transparent",
                  }}
                >
                  <View className="flex-row items-center gap-3">
                    <Svg width={44} height={10}>
                      <Line
                        x1={2}
                        y1={5}
                        x2={42}
                        y2={5}
                        stroke={theme.ink}
                        strokeWidth={2.2}
                        strokeDasharray={opt.dash}
                        strokeLinecap={opt.cap}
                      />
                    </Svg>
                    <Text
                      className="text-[13.5px]"
                      style={{ color: theme.ink, fontWeight: active ? "800" : "500" }}
                    >
                      {opt.label}
                    </Text>
                  </View>
                  {active ? <Check size={16} color={theme.ink} strokeWidth={2.8} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>

      <DiaryColorPickerModal
        visible={colorModalOpen}
        title="Divider color"
        currentColor={divColor}
        onSelect={(color) => {
          if (color) onChange({ color });
        }}
        onClose={() => setColorModalOpen(false)}
      />
    </View>
  );
}
