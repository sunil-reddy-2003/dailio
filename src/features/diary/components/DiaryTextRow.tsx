import React, { memo, useCallback, useLayoutEffect, useRef } from "react";
import { Platform, Pressable, Text, TextInput, View } from "react-native";
import type { ComponentRef, MutableRefObject } from "react";
import { Check } from "lucide-react-native";
import { hexToRgba } from "../../../theme/themes";
import { ResolvedTheme } from "../../../theme/useTheme";
import { DiaryHeadingLevel, DiaryInlineStyle, DiaryTextBlock, DiaryTextRun } from "../types/diary";
import { buildTextSegments } from "../utils/richText";
import { resolveDiaryFont } from "../utils/diaryFonts";
import { joinLines } from "../utils/lineGroups";

export type InputHandle = ComponentRef<typeof TextInput>;

export interface RowApi {
  register: (id: string, node: InputHandle | null) => void;
  focus: (id: string) => void;
  blur: (id: string) => void;
  change: (id: string, text: string) => void;
  backspace: (id: string) => void;
  select: (id: string, start: number, end: number) => void;
  toggleCheck: (lineId: string) => void;
  /** True when the native input already shows this text, because the user typed it. */
  isTyped: (id: string, signature: string) => boolean;
}

const HEADING_SIZES: Record<DiaryHeadingLevel, number> = { 1: 28, 2: 24, 3: 20, 4: 18, 5: 16, 6: 14 };
const MONO = Platform.OS === "ios" ? "Menlo" : "monospace";

interface Props {
  /** One or more neighbouring lines of the same kind, shown in one input. */
  lines: DiaryTextBlock[];
  firstNumber: number;
  placeholder: string;
  theme: ResolvedTheme;
  api: MutableRefObject<RowApi>;
  fontsLoaded?: boolean;
  minHeight?: number;
  readOnly?: boolean;
  onWrapMeasure?: (row: number, visualLines: { text: string }[], lineHeight: number) => void;
}

export default memo(function DiaryTextRow({
  lines,
  firstNumber,
  placeholder,
  theme,
  api,
  fontsLoaded = false,
  minHeight,
  readOnly = false,
  onWrapMeasure,
}: Props) {
  const input = useRef<InputHandle | null>(null);
  const { id, type, style, indent, align } = lines[0];
  const baseFont = resolveDiaryFont(style.fontFamily, Boolean(style.heading), type === "quote", fontsLoaded);
  const rawSize = style.heading ? HEADING_SIZES[style.heading] : (style.fontSize ?? 14);
  const size = Math.round(rawSize * baseFont.sizeScale);
  const lineHeight = Math.round(size * Math.max(1.25, style.lineHeightMultiplier ?? 1.45));
  const isQuote = type === "quote";
  const baseColor = style.heading === 6 ? theme.muted : theme.ink;
  const gutter = type === "bullet" || type === "numbered" ? 24 : type === "checklist" ? 28 : 0;
  const { text, runs } = joinLines(lines);

  const setRef = useCallback(
    (node: InputHandle | null) => {
      input.current = node;
      api.current.register(id, node);
    },
    [api, id],
  );

  const fontStyleFor = (s: DiaryInlineStyle) => {
    const resolved = s.code
      ? { fontFamily: MONO, fontWeight: (s.bold || style.heading ? "700" : "400") as "400" | "700", fontStyle: (s.italic || isQuote ? "italic" : "normal") as "normal" | "italic", sizeScale: 1 }
      : resolveDiaryFont(style.fontFamily, Boolean(s.bold || style.heading), Boolean(s.italic || isQuote), fontsLoaded);
    return {
      fontWeight: resolved.fontWeight,
      fontStyle: resolved.fontStyle,
      fontFamily: resolved.fontFamily,
      fontSize: s.script ? Math.round(size * 0.72) : size,
    };
  };

  // Never send typed text back to the input: Android would redraw it on each keystroke.
  const signature = text + JSON.stringify(runs);
  const look = [size, lineHeight, style.fontFamily ?? "default", fontsLoaded ? 1 : 0, baseColor, isQuote, theme.mid, lines.some((l) => l.checked) ? lines.map((l) => (l.checked ? 1 : 0)).join("") : ""].join("|");
  const view = useRef({ signature, look, text, runs, lines, version: 0 });
  /** What the native field holds, to catch a line break that was moved to another input. */
  const native = useRef(text);
  const outOfSync = native.current !== text;
  if (outOfSync || view.current.signature !== signature || view.current.look !== look) {
    const keep = !outOfSync && view.current.look === look && api.current.isTyped(id, signature);
    native.current = text;
    view.current = keep
      ? { ...view.current, signature }
      : { signature, look, text, runs, lines, version: view.current.version + 1 };
  }
  const seed = view.current;

  useLayoutEffect(() => {
    if (view.current.text === "") input.current?.clear();
  }, [seed.version]);

  // Children for the input, split at line ends so each checked line can be struck through.
  let offset = 0;
  const children = seed.lines.flatMap((line, row) => {
    const start = offset;
    const lineText = seed.text.split("\n")[row] ?? "";
    offset += lineText.length + 1;
    const local: DiaryTextRun[] = seed.runs
      .filter((r) => r.end > start && r.start < start + lineText.length)
      .map((r) => ({ ...r, start: Math.max(0, r.start - start), end: Math.min(lineText.length, r.end - start) }));
    const parts = buildTextSegments(lineText, local).map((segment, i) => {
      const s = segment.style;
      const color = s.color ?? baseColor;
      const decoration = [s.underline && "underline", (s.strike || line.checked) && "line-through"]
        .filter(Boolean)
        .join(" ");
      return (
        <Text
          key={`${row}-${i}`}
          style={{
            ...fontStyleFor(s),
            // An invisible change per version, so identical text is still re-applied.
            letterSpacing: seed.version % 2 ? 0.001 : 0,
            color: line.checked ? hexToRgba(color, 0.45) : color,
            backgroundColor: s.highlight ?? (s.code ? hexToRgba(theme.mid, 0.6) : "transparent"),
            textDecorationLine: (decoration || "none") as "none" | "underline" | "line-through",
          }}
        >
          {segment.text}
        </Text>
      );
    });
    return row < seed.lines.length - 1 ? [...parts, <Text key={`break-${row}`}>{"\n"}</Text>] : parts;
  });

  if (readOnly) {
    return (
      <View
        style={{
          marginLeft: (indent ?? 0) * 22,
          minHeight,
          paddingTop: style.heading ? 10 : 3,
          paddingBottom: 3,
          paddingLeft: isQuote ? 12 : 0,
          borderLeftWidth: isQuote ? 3 : 0,
          borderLeftColor: theme.charcoal,
        }}
      >
        {lines.map((line, row) => (
          <View key={line.id} style={{ flexDirection: "row", alignItems: "flex-start" }}>
            {type === "checklist" ? (
              <View
                style={{ width: gutter, height: lineHeight, justifyContent: "center" }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: Boolean(line.checked), disabled: true }}
              >
                <View
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 5,
                    borderWidth: 1.8,
                    alignItems: "center",
                    justifyContent: "center",
                    borderColor: line.checked ? theme.charcoal : theme.slate,
                    backgroundColor: line.checked ? theme.charcoal : "transparent",
                  }}
                >
                  {line.checked ? <Check size={12} color={theme.surface} strokeWidth={3} /> : null}
                </View>
              </View>
            ) : gutter ? (
              <Text
                allowFontScaling={false}
                style={{ width: gutter, fontSize: size, lineHeight, color: theme.charcoal, includeFontPadding: false }}
              >
                {type === "numbered" ? `${firstNumber + row}.` : "•"}
              </Text>
            ) : null}
            <Text
              allowFontScaling={false}
              textBreakStrategy="simple"
              selectable
              onTextLayout={
                onWrapMeasure
                  ? (e) => onWrapMeasure(row, e.nativeEvent.lines, lineHeight)
                  : undefined
              }
              style={{
                flex: 1,
                includeFontPadding: false,
                fontSize: size,
                lineHeight,
                fontFamily: baseFont.fontFamily,
                fontWeight: baseFont.fontWeight,
                fontStyle: baseFont.fontStyle,
                textAlign: align,
                color: baseColor,
              }}
            >
              {buildTextSegments(line.text, line.runs).map((segment, i) => {
                const s = segment.style;
                const color = s.color ?? baseColor;
                const decoration = [s.underline && "underline", (s.strike || line.checked) && "line-through"]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <Text
                    key={`${row}-${i}`}
                    style={{
                      ...fontStyleFor(s),
                      color: line.checked ? hexToRgba(color, 0.45) : color,
                      backgroundColor: s.highlight ?? (s.code ? hexToRgba(theme.mid, 0.6) : "transparent"),
                      textDecorationLine: (decoration || "none") as "none" | "underline" | "line-through",
                    }}
                  >
                    {segment.text}
                  </Text>
                );
              })}
              {line.text.length === 0 ? "\u200B" : null}
            </Text>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View
      style={{
        marginLeft: (indent ?? 0) * 22,
        minHeight,
        paddingTop: style.heading ? 10 : 3,
        paddingBottom: 3,
        paddingLeft: isQuote ? 12 : 0,
        borderLeftWidth: isQuote ? 3 : 0,
        borderLeftColor: theme.charcoal,
      }}
    >
      {/* Invisible copy that sets the height and places the markers. */}
      {lines.map((line, row) => (
        <View key={line.id} style={{ flexDirection: "row", alignItems: "flex-start" }}>
          {type === "checklist" ? (
            <Pressable
              onPress={() => api.current.toggleCheck(line.id)}
              hitSlop={6}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: Boolean(line.checked) }}
              style={{ width: gutter, height: lineHeight, justifyContent: "center" }}
            >
              <View
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 5,
                  borderWidth: 1.8,
                  alignItems: "center",
                  justifyContent: "center",
                  borderColor: line.checked ? theme.charcoal : theme.slate,
                  backgroundColor: line.checked ? theme.charcoal : "transparent",
                }}
              >
                {line.checked ? <Check size={12} color={theme.surface} strokeWidth={3} /> : null}
              </View>
            </Pressable>
          ) : gutter ? (
            <Text
              allowFontScaling={false}
              style={{ width: gutter, fontSize: size, lineHeight, color: theme.charcoal, includeFontPadding: false }}
            >
              {type === "numbered" ? `${firstNumber + row}.` : "•"}
            </Text>
          ) : null}
          <Text
            allowFontScaling={false}
            textBreakStrategy="simple"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            onTextLayout={
              onWrapMeasure
                ? (e) => onWrapMeasure(row, e.nativeEvent.lines, lineHeight)
                : undefined
            }
            style={{ flex: 1, opacity: 0, includeFontPadding: false, fontSize: size, lineHeight }}
          >
            {buildTextSegments(line.text, line.runs).map((segment, i) => (
              <Text key={i} style={fontStyleFor(segment.style)}>
                {segment.text}
              </Text>
            ))}
            {"\u200B"}
          </Text>
        </View>
      ))}

      <TextInput
        ref={setRef}
        multiline
        scrollEnabled={false}
        allowFontScaling={false}
        textBreakStrategy="simple"
        textAlignVertical="top"
        submitBehavior="newline"
        placeholder={placeholder}
        placeholderTextColor={hexToRgba(theme.muted, 0.55)}
        onFocus={() => api.current.focus(id)}
        onBlur={() => api.current.blur(id)}
        onChangeText={(value) => {
          native.current = value;
          api.current.change(id, value);
        }}
        onKeyPress={(e) => {
          if (e.nativeEvent.key === "Backspace") api.current.backspace(id);
        }}
        onSelectionChange={(e) => api.current.select(id, e.nativeEvent.selection.start, e.nativeEvent.selection.end)}
        style={{
          // One spare line below the text, so a new line never scrolls inside the box.
          position: "absolute",
          top: style.heading ? 10 : 3,
          bottom: 3 - lineHeight,
          left: (isQuote ? 12 : 0) + gutter,
          right: 0,
          padding: 0,
          includeFontPadding: false,
          fontSize: size,
          lineHeight,
          fontFamily: baseFont.fontFamily,
          fontWeight: baseFont.fontWeight,
          fontStyle: baseFont.fontStyle,
          textAlign: align,
          color: baseColor,
        }}
      >
        {children}
      </TextInput>
    </View>
  );
});