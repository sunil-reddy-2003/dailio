import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { ComponentRef } from "react";
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import * as ImagePicker from "expo-image-picker";
import { Eye, Redo, Trash2, Undo, Undo2, X } from "lucide-react-native";
import { hexToRgba } from "../../../theme/themes";
import { DIARY_PAPER_THEME } from "../diaryPaperTheme";
import { cloneDiaryBlock } from "../data/diaryStore";
import { formatDiaryHeaderDate } from "../utils/diaryDate";
import {
  DiaryBlock,
  DiaryEntry,
  DiaryInlineStyle,
  DiaryTextAlign,
  DiaryTextBlock,
  DiaryTextBlockType,
  DiaryTextStyle,
} from "../types/diary";
import {
  applyStyleToRange,
  getStyleAtSelection,
  sameInlineStyle,
  splitRunsAt,
  updateRunsForTextChange,
} from "../utils/richText";
import { groupBlocks, isTextBlock, joinLines, locate, offsetOf, splitText } from "../utils/lineGroups";
import { useDiaryFonts } from "../utils/diaryFonts";
import DiaryDividerBlock from "./DiaryDividerBlock";
import DiaryImageBlock, { DiaryImageActionBar } from "./DiaryImageBlock";
import { ResizableStickerBlock, StickerActionBar } from "./DiaryMediaBlocks";
import DiaryPhotoEditor from "./DiaryPhotoEditor";
import DiaryTextRow, { InputHandle, RowApi } from "./DiaryTextRow";
import DiaryToolbar, { ToolbarMenu } from "./DiaryToolbar";

const MAX_HISTORY = 60;
const BODY_SIZE = 14;
const WRAP_GAP = 12;

/** Markdown shortcuts: type the marker followed by a space at the start of a plain line. */
const SHORTCUTS: Record<string, { type?: DiaryTextBlockType; heading?: 1 | 2 | 3 }> = {
  "-": { type: "bullet" },
  "*": { type: "bullet" },
  "1.": { type: "numbered" },
  "[]": { type: "checklist" },
  ">": { type: "quote" },
  "#": { heading: 1 },
  "##": { heading: 2 },
  "###": { heading: 3 },
};

const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function newLine(overrides: Partial<DiaryTextBlock> = {}): DiaryTextBlock {
  return {
    id: makeId("p"),
    type: "paragraph",
    text: "",
    runs: [],
    indent: 0,
    align: "left",
    style: { fontSize: BODY_SIZE },
    ...overrides,
  };
}

const withTrailingLine = (list: DiaryBlock[]) => (isTextBlock(list[list.length - 1]) ? list : [...list, newLine()]);

/** The model keeps one block per line, also for entries saved with several lines in one block. */
function toLines(block: DiaryTextBlock): DiaryTextBlock[] {
  return splitText(block.text, block.runs ?? []).map((part, i) => ({
    ...block,
    ...part,
    id: i ? makeId("p") : block.id,
  }));
}

interface DiaryEditorOverlayProps {
  dateKey: string;
  initialEntry: DiaryEntry | null;
  readOnly?: boolean;
  onSave: (entry: DiaryEntry) => void;
  onDelete?: (dateKey: string) => void;
  onClose: () => void;
  onRegisterCloseHandler?: (handler: (() => void) | null) => void;
}

export default function DiaryEditorOverlay({
  dateKey,
  initialEntry,
  readOnly = false,
  onSave,
  onDelete,
  onClose,
  onRegisterCloseHandler,
}: DiaryEditorOverlayProps) {
  const theme = DIARY_PAPER_THEME;
  const fontsLoaded = useDiaryFonts();
  const windowDims = useWindowDimensions();

  const [seed] = useState<DiaryBlock[]>(() => {
    const source = initialEntry?.blocks.map(cloneDiaryBlock) ?? [];
    return withTrailingLine(source.flatMap((b): DiaryBlock[] => (isTextBlock(b) ? toLines(b) : [b])));
  });
  const [blocks, setBlocks] = useState(seed);
  const blocksRef = useRef(seed);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [toolbarStyle, setToolbarStyle] = useState<DiaryInlineStyle>({});
  const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null);
  const [activeMenu, setActiveMenu] = useState<ToolbarMenu | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [showDeletePrompt, setShowDeletePrompt] = useState(false);
  const [kbOverlap, setKbOverlap] = useState(0);
  const [width, setWidth] = useState(() => windowDims.width || 360);

  const past = useRef<DiaryBlock[][]>([]);
  const future = useRef<DiaryBlock[][]>([]);
  const lastTypedAt = useRef(0);
  const deletedToStartAt = useRef(0);
  const typed = useRef<{ id: string; signature: string } | null>(null);
  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [wrapHeights, setWrapHeights] = useState<Record<string, number>>({});
  const wrapRowLinesRef = useRef(new Map<string, Map<number, { text: string }[]>>());
  const lastOverflowKeyRef = useRef("");
  const inputs = useRef(new Map<string, InputHandle>());
  const selections = useRef(new Map<string, { start: number; end: number }>());
  const typingStyle = useRef<DiaryInlineStyle | null>(null);
  const pendingFocus = useRef<{ id: string; start: number; end: number } | null>(null);
  const overlayRef = useRef<ComponentRef<typeof View> | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const closing = useRef(false);
  const keyboardTopY = useRef<number | null>(null);
  const keyboardFrame = useRef<number | null>(null);
  const reveal = useSharedValue(0);

  const initialSerialized = useMemo(() => JSON.stringify(seed), [seed]);
  const isDirty = useMemo(() => JSON.stringify(blocks) !== initialSerialized, [blocks, initialSerialized]);

  /* ---------- State and history ---------- */

  const apply = (next: DiaryBlock[]) => {
    blocksRef.current = next;
    setBlocks(next);
  };

  /** Blocks are never mutated, so history can store the arrays themselves. */
  const commit = (next: DiaryBlock[], isTyping = false) => {
    const now = Date.now();
    if (!isTyping || now - lastTypedAt.current > 700) {
      past.current = [...past.current.slice(1 - MAX_HISTORY), blocksRef.current];
    }
    lastTypedAt.current = isTyping ? now : 0;
    future.current = [];
    apply(withTrailingLine(next));
  };

  const travel = (from: typeof past, to: typeof past) => {
    const snapshot = from.current.pop();
    if (!snapshot) return;
    to.current.push(blocksRef.current);
    lastTypedAt.current = 0;
    typed.current = null;
    typingStyle.current = null;
    setSelectedMediaId(null);
    apply(snapshot);
  };

  const updateBlock = (id: string, fn: (block: any) => DiaryBlock, isTyping = false) =>
    commit(blocksRef.current.map((b) => (b.id === id ? fn(b) : b)), isTyping);

  /** Lines shown by one input, found by the id of its first line. */
  const groupOf = (id: string | null) =>
    groupBlocks(blocksRef.current).find((item): item is DiaryTextBlock[] => Array.isArray(item) && item[0].id === id);

  const lastGroup = () => [...groupBlocks(blocksRef.current)].reverse().find(Array.isArray)!;

  /** Focuses a line by its id and column, optionally selecting through a second line. */
  const focusAt = (lineId: string, column: number, endId = lineId, endColumn = column) => {
    const groups = groupBlocks(blocksRef.current).filter(Array.isArray);
    const lines = groups.find((g) => g.some((l) => l.id === lineId));
    if (!lines) return;
    const start = offsetOf(lines, lines.findIndex((l) => l.id === lineId), column);
    const endIndex = lines.findIndex((l) => l.id === endId);
    const end = endIndex < 0 ? start : offsetOf(lines, endIndex, endColumn);
    selections.current.set(lines[0].id, { start, end });
    pendingFocus.current = { id: lines[0].id, start, end };
    setActiveId(lines[0].id);
  };

  // Runs after new rows mount, so focus moves directly between inputs and the keyboard stays open.
  useLayoutEffect(() => {
    const target = pendingFocus.current;
    const node = target && inputs.current.get(target.id);
    if (!target || !node) return;
    pendingFocus.current = null;
    node.focus();
    requestAnimationFrame(() => node.setSelection(target.start, target.end));
  }, [blocks]);

  /* ---------- Typing, Enter and Backspace ---------- */

  const stepOut = (block: DiaryTextBlock) =>
    updateBlock(block.id, () =>
      block.type !== "paragraph"
        ? { ...block, type: "paragraph", checked: undefined }
        : block.indent
          ? { ...block, indent: block.indent - 1 }
          : { ...block, style: { ...block.style, heading: undefined } },
    );

  const changeText = (id: string, raw: string) => {
    const lines = groupOf(id);
    if (!lines) return;
    const { text: old, runs: oldRuns } = joinLines(lines);
    if (raw === old) return;
    const min = Math.min(old.length, raw.length);
    let prefix = 0;
    while (prefix < min && old[prefix] === raw[prefix]) prefix += 1;
    let suffix = 0;
    while (suffix < min - prefix && old[old.length - 1 - suffix] === raw[raw.length - 1 - suffix]) suffix += 1;
    const caret = raw.length - suffix;
    if (caret === 0 && raw.length < old.length) deletedToStartAt.current = Date.now();

    const first = lines[0];
    const isList = first.type !== "paragraph" || Boolean(first.indent);
    // Where the caret was before this edit. Android may report the selection before or after the change.
    const known = selections.current.get(id)?.start ?? caret;
    // Enter on an empty list line, or Backspace at the start of one, steps out of the list.
    if (isList && raw.length === old.length + 1 && raw[caret - 1] === "\n") {
      const at = [known, known - 1].find((p) => p >= 0 && raw === `${old.slice(0, p)}\n${old.slice(p)}`) ?? caret - 1;
      const line = lines[locate(lines, at).index];
      if (!line.text) {
        stepOut(line);
        focusAt(line.id, 0);
        return;
      }
    }
    if (isList && raw.length === old.length - 1 && old[caret] === "\n") {
      const at = [known, known + 1].find((p) => old[p - 1] === "\n" && raw === old.slice(0, p - 1) + old.slice(p)) ?? caret + 1;
      const line = lines[locate(lines, at).index];
      stepOut(line);
      focusAt(line.id, 0);
      return;
    }

    const runs = updateRunsForTextChange(old, raw, oldRuns, typingStyle.current);
    const parts = splitText(raw, runs);
    // Lines that did not change keep their id and checkbox.
    const shared = Math.min(parts.length, lines.length);
    let head = 0;
    while (head < shared && parts[head].text === lines[head].text) head += 1;
    let tail = 0;
    while (tail < shared - head && parts[parts.length - 1 - tail].text === lines[lines.length - 1 - tail].text) tail += 1;
    let next: DiaryTextBlock[] = parts.map((part, i) => {
      const fromEnd = parts.length - 1 - i;
      const kept = fromEnd < tail ? lines[lines.length - 1 - fromEnd] : i < lines.length - tail ? lines[i] : null;
      if (kept) return { ...kept, ...part };
      return { ...first, ...part, id: makeId("p"), checked: undefined, style: { ...first.style, heading: undefined } };
    });

    // The first line keeps its id, so this input is never remounted while typing.
    if (next[0].id !== first.id) {
      const other = next.find((l) => l.id === first.id);
      if (other) other.id = next[0].id;
      next[0] = { ...next[0], id: first.id };
    }

    let { index, column } = locate(next, caret);
    let converted = false;
    const shortcut = SHORTCUTS[next[index].text.slice(0, column - 1)];
    if (shortcut && first.type === "paragraph" && raw[caret - 1] === " ") {
      const line = next[index];
      next[index] = {
        ...line,
        type: shortcut.type ?? line.type,
        style: { ...line.style, heading: shortcut.heading },
        text: line.text.slice(column),
        runs: splitRunsAt(line.runs, line.text.length, 0, column).afterRuns,
      };
      column = 0;
      converted = true;
    }

    const structural = parts.length !== lines.length || converted;
    const merged = blocksRef.current.flatMap((b): DiaryBlock[] => (b === first ? next : lines.includes(b as DiaryTextBlock) ? [] : [b]));
    selections.current.set(id, { start: caret, end: caret });
    commit(merged, !structural);

    // The input already shows the text unless code must restyle it.
    const natural = typingStyle.current ? updateRunsForTextChange(old, raw, oldRuns, null) : runs;
    const joined = joinLines(next);
    const restyle =
      JSON.stringify(natural) !== JSON.stringify(runs) || (structural && lines.some((l) => l.checked)) || converted;
    typed.current = restyle ? null : { id, signature: joined.text + JSON.stringify(joined.runs) };

    const group = groupOf(id);
    if (converted || !group?.some((l) => l.id === next[index].id)) focusAt(next[index].id, column);
  };

  const pressBackspace = (id: string) => {
    // Some Android keyboards report the key after the text change; do not act twice on one press.
    if (Date.now() - deletedToStartAt.current < 120) return;
    const lines = groupOf(id);
    const sel = selections.current.get(id);
    if (!lines || (sel ? sel.start > 0 || sel.end > 0 : joinLines(lines).text.length > 0)) return;
    const block = lines[0];
    if (block.type !== "paragraph" || block.indent || block.style.heading) {
      stepOut(block);
      focusAt(block.id, 0);
      return;
    }
    const list = blocksRef.current;
    const index = list.indexOf(block);
    const prev = list[index - 1];
    if (!prev) return;

    if (isTextBlock(prev)) {
      const offset = prev.text.length;
      const joined = joinLines([prev, block]);
      // The line break is removed, so later styles move back by one.
      const runs = joined.runs.map((r) => (r.start > offset ? { ...r, start: r.start - 1, end: r.end - 1 } : r));
      const merged = { ...prev, text: prev.text + block.text, runs };
      const above = groupBlocks(list).find((g): g is DiaryTextBlock[] => Array.isArray(g) && g.includes(prev))!;
      inputs.current.get(above[0].id)?.focus(); // before this input can unmount
      commit(list.flatMap((b): DiaryBlock[] => (b === prev ? [merged] : b === block ? [] : [b])));
      focusAt(prev.id, offset);
    } else if (!block.text) {
      commit(list.filter((b) => b !== block));
      setSelectedMediaId(prev.id);
      Keyboard.dismiss();
    } else {
      Keyboard.dismiss();
      setSelectedMediaId(prev.id);
    }
  };

  const select = (id: string, start: number, end: number) => {
    const last = selections.current.get(id);
    if (last && last.start === start && last.end === end) return;
    selections.current.set(id, { start, end });
    // Typing moves the caret one step; a selection or a jump drops the pending style.
    if (end > start || (last && Math.abs(start - last.start) > 1)) typingStyle.current = null;
    const lines = groupOf(id);
    if (!lines || typingStyle.current) return;
    const { text, runs } = joinLines(lines);
    const next = getStyleAtSelection(runs, text.length, start, end);
    setToolbarStyle((prev) => (sameInlineStyle(prev, next) ? prev : next));
  };

  const api = useRef<RowApi>(null as unknown as RowApi);
  api.current = {
    register: (id, node) => {
      if (node) inputs.current.set(id, node);
      else inputs.current.delete(id);
    },
    focus: (id) => {
      setActiveId(id);
      setFocusedId(id);
      setSelectedMediaId(null);
      typingStyle.current = null;
      const { text, runs } = joinLines(groupOf(id) ?? []);
      const sel = selections.current.get(id);
      setToolbarStyle(getStyleAtSelection(runs, text.length, sel?.start ?? text.length, sel?.end ?? text.length));
    },
    blur: (id) => setFocusedId((current) => (current === id ? null : current)),
    change: changeText,
    backspace: pressBackspace,
    select,
    isTyped: (id, signature) => typed.current?.id === id && typed.current.signature === signature,
    toggleCheck: (id) => updateBlock(id, (b) => ({ ...b, checked: !b.checked })),
  };

  /* ---------- Toolbar actions ---------- */

  const activeLines = groupOf(activeId) ?? lastGroup();
  const activeKey = activeLines[0].id;

  /** The selection as text offsets and as start and end line positions. */
  const selection = () => {
    const { text, runs } = joinLines(activeLines);
    const sel = selections.current.get(activeKey) ?? { start: text.length, end: text.length };
    const from = locate(activeLines, sel.start);
    const to = locate(activeLines, sel.end);
    if (to.column === 0 && to.index > from.index) {
      to.index -= 1;
      to.column = activeLines[to.index].text.length;
    }
    return { text, runs, sel, from, to };
  };
  const activeBlock = activeLines[selection().from.index];

  const patchLines = (fn: (b: DiaryTextBlock) => Partial<DiaryTextBlock>) => {
    const { from, to } = selection();
    const ids = activeLines.slice(from.index, to.index + 1).map((l) => l.id);
    commit(blocksRef.current.map((b) => (isTextBlock(b) && ids.includes(b.id) ? { ...b, ...fn(b) } : b)));
    typed.current = null;
    focusAt(ids[0], from.column, ids[ids.length - 1], to.column);
  };

  const patchStyle = (fn: (s: DiaryTextStyle) => Partial<DiaryTextStyle>) =>
    patchLines((b) => ({ style: { ...b.style, ...fn(b.style) } }));

  const currentInline = () => {
    const { text, runs, sel } = selection();
    return typingStyle.current ?? getStyleAtSelection(runs, text.length, sel.start, sel.end);
  };

  const patchInline = (patch: DiaryInlineStyle) => {
    const { text, runs, sel } = selection();
    if (sel.end > sel.start) {
      const nextRuns = applyStyleToRange(runs, text.length, sel.start, sel.end, patch);
      const parts = splitText(text, nextRuns);
      const ids = activeLines.map((l) => l.id);
      typingStyle.current = null;
      typed.current = null;
      commit(blocksRef.current.map((b) => (ids.includes(b.id) ? { ...b, runs: parts[ids.indexOf(b.id)].runs } : b)));
      pendingFocus.current = { id: activeKey, ...sel };
      setToolbarStyle(getStyleAtSelection(nextRuns, text.length, sel.start, sel.end));
    } else {
      typingStyle.current = { ...currentInline(), ...patch };
      setToolbarStyle(typingStyle.current);
    }
  };

  /* ---------- Media ---------- */

  const insertBlocks = (added: DiaryBlock[]) => {
    const list = blocksRef.current;
    const anchor = selectedMediaId ?? (activeId ? activeBlock.id : null);
    const index = list.findIndex((b) => b.id === anchor);
    const at = index < 0 ? list.length : index + 1;
    commit([...list.slice(0, at), ...added, ...list.slice(at)]);
    const last = added[added.length - 1];
    if (isTextBlock(last)) focusAt(last.id, last.text.length);
    else setSelectedMediaId(last.type === "divider" ? null : last.id);
  };
  const insertBlock = (block: DiaryBlock) => insertBlocks([block]);

  const addPhotos = async (fromCamera: boolean) => {
    try {
      const permission = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Permission needed", `Allow ${fromCamera ? "camera" : "photo library"} access to add images.`);
        return;
      }
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.9 })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            quality: 0.9,
            allowsMultipleSelection: true,
            selectionLimit: 8,
          });
      if (result.canceled || result.assets.length === 0) return;
      const added: DiaryBlock[] = result.assets.map((asset, i) => ({
        id: `${makeId("img")}-${i}`,
        type: "image",
        uri: asset.uri,
        originalUri: asset.uri,
        widthPercent: 44,
        aspectRatio: asset.width && asset.height ? asset.width / asset.height : 4 / 3,
        align: "right",
        wrap: "right",
        corner: "rounded",
        frame: "none",
      }));
      Keyboard.dismiss();
      insertBlocks(added);
      // A single photo opens in the editor straight away.
      if (added.length === 1) setEditingPhotoId(added[0].id);
    } catch {
      Alert.alert("Could not add image", "Please try again.");
    }
  };

  const insertTimestamp = () => {
    const stamp = new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
    const text = `${stamp}: `;
    insertBlock(newLine({ text, runs: [{ start: 0, end: text.length, bold: true, color: theme.muted }] }));
  };

  const removeBlock = (id: string) => {
    const list = blocksRef.current;
    const idx = list.findIndex((b) => b.id === id);
    const nextAfter = idx >= 0 ? list[idx + 1] : undefined;
    const cleared = list
      .filter((b) => b.id !== id)
      .map((b) => (nextAfter && b.id === nextAfter.id && isTextBlock(b) && b.belowWrap ? { ...b, belowWrap: undefined } : b));
    wrapRowLinesRef.current.delete(id);
    commit(cleared);
    setSelectedMediaId(null);
  };

  /** Flows overflow text past the bottom of a wrapped image into a full-width paragraph below it. */
  const handleWrapMeasure = useCallback(
    (
      imageId: string,
      sideGroup: DiaryTextBlock[],
      imgH: number,
      rowIndex: number,
      visualLines: { text: string }[],
      lh: number,
    ) => {
    if (imgH <= 0 || lh <= 0 || sideGroup.length === 0) return;
    let rowMap = wrapRowLinesRef.current.get(imageId);
    if (!rowMap) {
      rowMap = new Map();
      wrapRowLinesRef.current.set(imageId, rowMap);
    }
    rowMap.set(rowIndex, visualLines);

    const maxSideLines = Math.max(1, Math.floor((imgH + 2) / lh));
    let seenLines = 0;
    let keepLen = 0;
    let overflowed = false;

    for (let r = 0; r < sideGroup.length; r += 1) {
      const linesForRow = rowMap.get(r) ?? [{ text: sideGroup[r].text }];
      if (seenLines + linesForRow.length <= maxSideLines) {
        seenLines += linesForRow.length;
        keepLen += sideGroup[r].text.length + (r < sideGroup.length - 1 ? 1 : 0);
      } else {
        const take = maxSideLines - seenLines;
        if (take > 0) {
          const keptRaw = linesForRow
            .slice(0, take)
            .map((l) => l.text.replace(/\u200B/g, ""))
            .join("");
          keepLen += Math.min(sideGroup[r].text.length, keptRaw.length);
        }
        overflowed = true;
        break;
      }
    }

    if (!overflowed) {
      lastOverflowKeyRef.current = "";
      return;
    }

    const { text, runs } = joinLines(sideGroup);
    keepLen = Math.max(0, Math.min(text.length, keepLen));
    const skip = text[keepLen] === "\n" ? 1 : 0;
    const tailText = text.slice(keepLen + skip);
    if (keepLen <= 0 || tailText.length === 0) return;

    const overflowKey = `${imageId}:${sideGroup[0].id}:${keepLen}:${text.length}:${maxSideLines}`;
    if (lastOverflowKeyRef.current === overflowKey) return;
    lastOverflowKeyRef.current = overflowKey;

    const split = splitRunsAt(runs, text.length, keepLen, skip);
    const keepParts = splitText(text.slice(0, keepLen), split.beforeRuns);
    const tailParts = splitText(tailText, split.afterRuns);
    const base = sideGroup[0];

    const keepBlocks: DiaryTextBlock[] = keepParts.map((part, i) => ({
      ...(sideGroup[i] ?? { ...base, id: makeId("p"), checked: undefined }),
      ...part,
      belowWrap: undefined,
    }));
    const tailBlocks: DiaryTextBlock[] = tailParts.map((part, i) => ({
      ...base,
      ...part,
      id: makeId("p"),
      checked: undefined,
      belowWrap: i === 0 ? true : undefined,
    }));

    const list = blocksRef.current;
    const firstIdx = list.findIndex((b) => b.id === sideGroup[0].id);
    const lastIdx = list.findIndex((b) => b.id === sideGroup[sideGroup.length - 1].id);
    if (firstIdx < 0 || lastIdx < firstIdx) return;

    const after = list[lastIdx + 1];
    const updatedAfter =
      after && isTextBlock(after) && after.belowWrap ? [{ ...after, belowWrap: undefined }] : after ? [after] : [];
    const restStart = after ? lastIdx + 2 : lastIdx + 1;
    const nextList = [...list.slice(0, firstIdx), ...keepBlocks, ...tailBlocks, ...updatedAfter, ...list.slice(restStart)];

    const sel = selections.current.get(sideGroup[0].id);
    wrapRowLinesRef.current.delete(imageId);
    typed.current = null;
    apply(nextList);

    if (sel && sel.start >= keepLen) {
      const movedStart = Math.max(0, sel.start - keepLen - skip);
      const movedEnd = Math.max(movedStart, sel.end - keepLen - skip);
      selections.current.set(tailBlocks[0].id, { start: movedStart, end: movedEnd });
      pendingFocus.current = { id: tailBlocks[0].id, start: movedStart, end: movedEnd };
      setActiveId(tailBlocks[0].id);
    }
    },
    [],
  );

  const moveBlock = (id: string, delta: -1 | 1) => {
    const copy = blocksRef.current.slice();
    const index = copy.findIndex((b) => b.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= copy.length) return;
    [copy[index], copy[target]] = [copy[target], copy[index]];
    commit(copy);
  };

  const duplicateBlock = (id: string) =>
    commit(blocksRef.current.flatMap((b) => (b.id === id ? [b, { ...b, id: makeId("dup") }] : [b])));

  /* ---------- Open, close, save, keyboard ---------- */

  const animateClose = () => {
    if (closing.current) return;
    closing.current = true;
    setShowPrompt(false);
    Keyboard.dismiss();
    reveal.set(
      withTiming(0, { duration: 240, easing: Easing.in(Easing.cubic) }, (finished) => {
        if (finished) runOnJS(onClose)();
      }),
    );
  };

  const requestClose = () => {
    if (showDeletePrompt) setShowDeletePrompt(false);
    else if (readOnly) animateClose();
    else if (showPrompt) setShowPrompt(false);
    else if (editingPhotoId) setEditingPhotoId(null);
    else if (activeMenu) setActiveMenu(null);
    else if (selectedMediaId) setSelectedMediaId(null);
    else if (JSON.stringify(blocksRef.current) !== initialSerialized) {
      Keyboard.dismiss();
      setShowPrompt(true);
    } else animateClose();
  };

  const confirmDelete = () => {
    setShowDeletePrompt(false);
    onDelete?.(dateKey);
    animateClose();
  };

  const closeRef = useRef(requestClose);
  closeRef.current = requestClose;

  useEffect(() => {
    onRegisterCloseHandler?.(() => closeRef.current());
    return () => onRegisterCloseHandler?.(null);
  }, [onRegisterCloseHandler]);

  const save = () => {
    onSave({ date: dateKey, title: "", blocks: blocksRef.current, updatedAt: new Date().toISOString() });
    animateClose();
  };

  useEffect(() => {
    reveal.set(withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }));
    if (readOnly) return;
    const timer = setTimeout(() => {
      inputs.current.get(lastGroup()[0].id)?.focus();
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Padding equals only the part of the overlay the keyboard really covers:
  // 0 once the window has resized (adjustResize), the keyboard height in edge-to-edge builds.
  const measureKeyboardOverlap = useCallback(() => {
    if (keyboardTopY.current === null || !Keyboard.isVisible()) {
      keyboardTopY.current = null;
      setKbOverlap(0);
      return;
    }
    overlayRef.current?.measureInWindow((_x, y, _w, h) => {
      if (keyboardTopY.current === null || !Keyboard.isVisible()) {
        keyboardTopY.current = null;
        setKbOverlap(0);
        return;
      }
      const raw = Math.round(y + h - keyboardTopY.current);
      const next = raw > 2 ? raw : 0;
      setKbOverlap((prev) => (Math.abs(prev - next) <= 2 ? prev : next));
    });
  }, []);

  useEffect(() => {
    const cancelFrame = () => {
      if (keyboardFrame.current !== null) cancelAnimationFrame(keyboardFrame.current);
      keyboardFrame.current = null;
    };
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) => {
      keyboardTopY.current = e.endCoordinates.screenY;
      cancelFrame();
      keyboardFrame.current = requestAnimationFrame(measureKeyboardOverlap);
    });
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => {
      cancelFrame();
      keyboardTopY.current = null;
      setKbOverlap(0);
    });
    return () => {
      cancelFrame();
      show.remove();
      hide.remove();
    };
  }, [measureKeyboardOverlap]);

  const clipStyle = useAnimatedStyle(() => {
    const inset = (width / 2) * (1 - reveal.value);
    return { left: inset, right: inset, opacity: Math.min(1, reveal.value * 2) };
  });
  const frameStyle = useAnimatedStyle(() => ({
    width,
    transform: [{ translateX: -(width / 2) * (1 - reveal.value) }],
  }));

  /* ---------- Render ---------- */

  const headerDate = useMemo(() => formatDiaryHeaderDate(dateKey), [dateKey]);
  const counters: number[] = [];
  const canvasWidth = Math.max(200, width - 40);

  return (
    <View
      ref={overlayRef}
      collapsable={false}
      onLayout={(e) => {
        const nextW = e.nativeEvent.layout.width;
        if (nextW > 0) setWidth((prev) => (Math.abs(prev - nextW) <= 1 ? prev : nextW));
        // Defer overlap check one frame so keyboardDidHide can cancel a stale pre-hide measurement.
        if (keyboardFrame.current !== null) cancelAnimationFrame(keyboardFrame.current);
        keyboardFrame.current = requestAnimationFrame(measureKeyboardOverlap);
      }}
      style={{
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 60,
        elevation: 60,
      }}
    >
      <Animated.View
        style={[
          { position: "absolute", top: 0, bottom: 0, overflow: "hidden", backgroundColor: theme.surface },
          clipStyle,
        ]}
      >
        <Animated.View style={[{ flex: 1, backgroundColor: theme.surface }, frameStyle]}>
          <View style={{ flex: 1, paddingBottom: kbOverlap, backgroundColor: theme.surface }}>

          <View
            className="flex-row items-center justify-between px-3 pb-1 pt-2"
            style={{
              backgroundColor: "#FFFFFF",
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: hexToRgba(theme.slate, 0.2),
            }}
          >
            <Pressable
              onPress={requestClose}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Close diary entry"
              className="h-10 w-10 items-center justify-center rounded-xl active:opacity-60"
            >
              <Undo2 size={20} color={theme.ink} strokeWidth={2.2} />
            </Pressable>
            <View className="min-w-0 flex-1 px-2">
              <Text
                numberOfLines={1}
                className="text-[18px] font-bold leading-tight"
                style={{ color: theme.ink }}
              >
                {headerDate.weekday}
              </Text>
              <Text
                numberOfLines={1}
                className="mt-0.5 text-[12px] font-medium"
                style={{ color: theme.muted }}
              >
                {headerDate.dateLine}
              </Text>
            </View>
            {readOnly ? (
              <View className="flex-row items-center gap-2.5">
                <View
                  className="flex-row items-center gap-1.5 rounded-xl px-2.5 py-1.5"
                  style={{
                    backgroundColor: theme.mid,
                    borderWidth: 1,
                    borderColor: theme.slate,
                  }}
                >
                  <Eye size={13} color={theme.charcoal} strokeWidth={2.2} />
                  <Text className="text-[12px] font-bold" style={{ color: theme.charcoal }}>
                    Read-only
                  </Text>
                </View>
                {onDelete ? (
                  <Pressable
                    onPress={() => setShowDeletePrompt(true)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel="Delete diary entry"
                    className="h-10 w-10 items-center justify-center rounded-xl active:opacity-60"
                  >
                    <Trash2 size={18} color="#8F3D34" strokeWidth={2.1} />
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View className="flex-row items-center gap-3">
                <View className="flex-row items-center gap-1.5">
                  <Pressable
                    onPress={() => travel(past, future)}
                    disabled={past.current.length === 0}
                    hitSlop={2}
                    accessibilityRole="button"
                    accessibilityLabel="Undo"
                    className="h-10 w-10 items-center justify-center rounded-xl active:opacity-60 disabled:opacity-30"
                  >
                    <Undo size={18} color={theme.ink} strokeWidth={2} />
                  </Pressable>
                  <Pressable
                    onPress={() => travel(future, past)}
                    disabled={future.current.length === 0}
                    hitSlop={2}
                    accessibilityRole="button"
                    accessibilityLabel="Redo"
                    className="h-10 w-10 items-center justify-center rounded-xl active:opacity-60 disabled:opacity-30"
                  >
                    <Redo size={18} color={theme.ink} strokeWidth={2} />
                  </Pressable>
                </View>
                <Pressable
                  onPress={save}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel="Save diary entry"
                  className="h-9 items-center justify-center rounded-xl px-3.5 active:opacity-80"
                  style={{ backgroundColor: isDirty ? theme.charcoal : hexToRgba(theme.charcoal, 0.72) }}
                >
                  <Text className="text-[12.5px] font-bold" style={{ color: theme.surface }}>
                    Save
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          <ScrollView
            ref={scrollRef}
            className="flex-1"
            contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 16 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => {
              // Android follows the caret by itself; forcing a scroll there makes the page jump.
              if (Platform.OS !== "ios" || !focusedId) return;
              if (lastGroup()[0].id === focusedId) {
                scrollRef.current?.scrollToEnd({ animated: false });
              }
            }}
          >
            {(() => {
              const grouped = groupBlocks(blocks);
              const renderTextGroup = (
                group: DiaryTextBlock[],
                opts?: {
                  minHeight?: number;
                  wrapPlaceholder?: string;
                  onWrapMeasure?: (row: number, visualLines: { text: string }[], lh: number) => void;
                },
              ) => {
                const [line] = group;
                const level = line.indent ?? 0;
                let firstNumber = 0;
                if (line.type === "numbered") {
                  counters.length = level + 1;
                  firstNumber = (counters[level] ?? 0) + 1;
                  counters[level] = firstNumber + group.length - 1;
                } else counters.length = level;
                return (
                  <DiaryTextRow
                    key={line.id}
                    lines={group}
                    firstNumber={firstNumber}
                    fontsLoaded={fontsLoaded}
                    minHeight={opts?.minHeight}
                    readOnly={readOnly}
                    onWrapMeasure={opts?.onWrapMeasure}
                    placeholder={
                      readOnly
                        ? ""
                        : opts?.onWrapMeasure
                          ? (opts.wrapPlaceholder ?? "Write beside photo...")
                          : group.length > 1 || line.text
                            ? ""
                            : blocks.length === 1
                              ? "Write about your day..."
                              : focusedId === line.id
                                ? "Write something..."
                                : ""
                    }
                    theme={theme}
                    api={api}
                  />
                );
              };

              const rendered: React.ReactNode[] = [];
              for (let gi = 0; gi < grouped.length; gi += 1) {
                const item = grouped[gi];
                if (Array.isArray(item)) {
                  rendered.push(renderTextGroup(item));
                  continue;
                }
                const block = item;
                const i = blocks.indexOf(block);
                counters.length = 0;
                const selected = !readOnly && selectedMediaId === block.id;
                const toggle = () => {
                  Keyboard.dismiss();
                  setSelectedMediaId(selected ? null : block.id);
                };
                const shared = {
                  selected,
                  canMoveUp: i > 0,
                  canMoveDown: i < blocks.length - 1,
                  onSelect: toggle,
                  onMove: (delta: -1 | 1) => moveBlock(block.id, delta),
                  onDelete: () => removeBlock(block.id),
                  onAlign: (align: DiaryTextAlign) =>
                    updateBlock(block.id, (b) =>
                      b.type === "image"
                        ? {
                            ...b,
                            align,
                            wrap: align === "center" ? "block" : align === "justify" ? "block" : align,
                            widthPercent:
                              align === "left" || align === "right" ? Math.min(68, b.widthPercent) : b.widthPercent,
                          }
                        : b.type === "sticker"
                          ? {
                              ...b,
                              align,
                              wrap: align === "center" ? "block" : align === "justify" ? "block" : align,
                            }
                          : { ...b, align },
                    ),
                };

                if (block.type === "divider") {
                  rendered.push(
                    <View key={block.id} pointerEvents={readOnly ? "none" : "auto"}>
                      <DiaryDividerBlock
                        block={block}
                        selected={selected}
                        onSelect={toggle}
                        onChange={(patch) => updateBlock(block.id, (current) => ({ ...current, ...patch }))}
                        onDelete={shared.onDelete}
                      />
                    </View>,
                  );
                  continue;
                }
                if (block.type === "image") {
                  const isWrapped = block.wrap === "left" || block.wrap === "right";
                  const toggleWrap = () =>
                    updateBlock(block.id, (current) => {
                      if (current.type !== "image") return current;
                      const nextWrap =
                        current.wrap === "right" ? "left" : current.wrap === "left" ? "block" : "right";
                      return {
                        ...current,
                        wrap: nextWrap,
                        align: nextWrap === "block" ? "center" : nextWrap,
                        widthPercent:
                          nextWrap === "block" ? current.widthPercent : Math.min(68, current.widthPercent),
                      };
                    });

                  const nextItem = grouped[gi + 1];
                  if (isWrapped && Array.isArray(nextItem)) {
                    gi += 1;
                    const sideGroup = nextItem;
                    const estImgW = Math.round((canvasWidth * Math.min(68, block.widthPercent)) / 100);
                    const estImgH = Math.round(estImgW / Math.max(0.25, block.aspectRatio));
                    const imgH = wrapHeights[block.id] ?? estImgH;

                    rendered.push(
                      <View key={`wrap-${block.id}`} style={{ marginVertical: 6 }}>
                        <View
                          style={{
                            flexDirection: block.wrap === "left" ? "row" : "row-reverse",
                            alignItems: "flex-start",
                            gap: WRAP_GAP,
                          }}
                        >
                          <View pointerEvents={readOnly ? "none" : "auto"}>
                            <DiaryImageBlock
                              {...shared}
                              block={block}
                              canvasWidth={canvasWidth}
                              inWrapRow
                              hideToolbar
                              onToggleWrap={toggleWrap}
                              onFrameHeight={(h) =>
                                setWrapHeights((prev) =>
                                  prev[block.id] && Math.abs(prev[block.id] - h) <= 1
                                    ? prev
                                    : { ...prev, [block.id]: h },
                                )
                              }
                              onChange={(patch) => updateBlock(block.id, (current) => ({ ...current, ...patch }))}
                              onEdit={() => setEditingPhotoId(block.id)}
                            />
                          </View>
                          <View style={{ flex: 1, minHeight: imgH }}>
                            {renderTextGroup(sideGroup, {
                              minHeight: imgH,
                              onWrapMeasure: (row, visualLines, lh) =>
                                handleWrapMeasure(block.id, sideGroup, imgH, row, visualLines, lh),
                            })}
                          </View>
                        </View>
                        {selected ? (
                          <DiaryImageActionBar
                            block={block}
                            inWrapRow
                            canMoveUp={shared.canMoveUp}
                            canMoveDown={shared.canMoveDown}
                            onEdit={() => setEditingPhotoId(block.id)}
                            onResize={(delta) =>
                              updateBlock(block.id, (current) =>
                                current.type === "image"
                                  ? {
                                      ...current,
                                      widthPercent: Math.max(25, Math.min(68, current.widthPercent + delta)),
                                    }
                                  : current,
                              )
                            }
                            onAlign={shared.onAlign}
                            onToggleWrap={toggleWrap}
                            onMove={shared.onMove}
                            onDelete={shared.onDelete}
                          />
                        ) : null}
                      </View>,
                    );
                    continue;
                  }

                  rendered.push(
                    <View key={block.id} pointerEvents={readOnly ? "none" : "auto"}>
                      <DiaryImageBlock
                        {...shared}
                        block={block}
                        canvasWidth={canvasWidth}
                        onToggleWrap={toggleWrap}
                        onChange={(patch) => updateBlock(block.id, (current) => ({ ...current, ...patch }))}
                        onEdit={() => setEditingPhotoId(block.id)}
                      />
                    </View>,
                  );
                  continue;
                }
                if (block.type === "sticker") {
                  const isWrapped = block.wrap === "left" || block.wrap === "right";
                  const toggleWrap = () =>
                    updateBlock(block.id, (current) => {
                      if (current.type !== "sticker") return current;
                      const nextWrap =
                        current.wrap === "right" ? "left" : current.wrap === "left" ? "block" : "right";
                      return {
                        ...current,
                        wrap: nextWrap,
                        align: nextWrap === "block" ? "center" : nextWrap,
                      };
                    });
                  const resizeSticker = (delta: number) =>
                    updateBlock(block.id, (b) =>
                      b.type === "sticker" ? { ...b, size: Math.max(32, Math.min(96, b.size + delta)) } : b,
                    );
                  const duplicateSticker = () => duplicateBlock(block.id);

                  const nextItem = grouped[gi + 1];
                  if (isWrapped && Array.isArray(nextItem)) {
                    gi += 1;
                    const sideGroup = nextItem;
                    const estStickerH = Math.round(block.size * 1.18) + 12;
                    const stickerH = wrapHeights[block.id] ?? estStickerH;

                    rendered.push(
                      <View key={`wrap-${block.id}`} style={{ marginVertical: 6 }}>
                        <View
                          style={{
                            flexDirection: block.wrap === "left" ? "row" : "row-reverse",
                            alignItems: "flex-start",
                            gap: WRAP_GAP,
                          }}
                        >
                          <View pointerEvents={readOnly ? "none" : "auto"}>
                            <ResizableStickerBlock
                              {...shared}
                              value={block.value}
                              size={block.size}
                              align={block.align}
                              wrap={block.wrap}
                              inWrapRow
                              hideToolbar
                              onToggleWrap={toggleWrap}
                              onFrameHeight={(h) =>
                                setWrapHeights((prev) =>
                                  prev[block.id] && Math.abs(prev[block.id] - h) <= 1
                                    ? prev
                                    : { ...prev, [block.id]: h },
                                )
                              }
                              onDuplicate={duplicateSticker}
                              onResize={resizeSticker}
                            />
                          </View>
                          <View style={{ flex: 1, minHeight: stickerH }}>
                            {renderTextGroup(sideGroup, {
                              minHeight: stickerH,
                              wrapPlaceholder: "Write beside sticker...",
                              onWrapMeasure: (row, visualLines, lh) =>
                                handleWrapMeasure(block.id, sideGroup, stickerH, row, visualLines, lh),
                            })}
                          </View>
                        </View>
                        {selected ? (
                          <StickerActionBar
                            size={block.size}
                            align={block.align}
                            wrap={block.wrap}
                            canMoveUp={shared.canMoveUp}
                            canMoveDown={shared.canMoveDown}
                            onResize={resizeSticker}
                            onAlign={shared.onAlign}
                            onToggleWrap={toggleWrap}
                            onDuplicate={duplicateSticker}
                            onMove={shared.onMove}
                            onDelete={shared.onDelete}
                          />
                        ) : null}
                      </View>,
                    );
                    continue;
                  }

                  rendered.push(
                    <View key={block.id} pointerEvents={readOnly ? "none" : "auto"}>
                      <ResizableStickerBlock
                        {...shared}
                        value={block.value}
                        size={block.size}
                        align={block.align}
                        wrap={block.wrap}
                        onToggleWrap={toggleWrap}
                        onDuplicate={duplicateSticker}
                        onResize={resizeSticker}
                      />
                    </View>,
                  );
                }
              }
              return rendered;
            })()}

            {readOnly ? (
              <View style={{ height: 48 }} />
            ) : (
              <Pressable
                accessible={false}
                style={{ flexGrow: 1, minHeight: 120 }}
                onPress={() => {
                  inputs.current.get(lastGroup()[0].id)?.focus();
                }}
              />
            )}
          </ScrollView>

          {!readOnly ? (
            <DiaryToolbar
              activeMenu={activeMenu}
              onActiveMenuChange={setActiveMenu}
              activeStyle={{ ...activeBlock.style, ...toolbarStyle }}
              activeAlign={activeBlock.align}
              activeType={activeBlock.type}
              activeIndent={activeBlock.indent ?? 0}
              onToggleStyleFlag={(flag) => patchInline({ [flag]: !currentInline()[flag] })}
              onSetFontFamily={(fontFamily) =>
                patchStyle(() => ({ fontFamily: fontFamily === "default" ? undefined : fontFamily }))
              }
              fontsLoaded={fontsLoaded}
              onSetColor={(color) => patchInline({ color })}
              onSetHighlight={(highlight) => patchInline({ highlight })}
              onToggleHeading={(level) =>
                patchStyle((s) => ({ heading: level === undefined || s.heading === level ? undefined : level }))
              }
              onSetLineSpacing={(lineHeightMultiplier) => patchStyle(() => ({ lineHeightMultiplier }))}
              onToggleBlockType={(type) => {
                const { from, to } = selection();
                const all = activeLines.slice(from.index, to.index + 1).every((l) => l.type === type);
                const next = all ? "paragraph" : type;
                patchLines(() => ({ type: next, checked: next === "checklist" ? false : undefined }));
              }}
              onChangeIndent={(delta) =>
                patchLines((b) => ({ indent: Math.max(0, Math.min(4, (b.indent ?? 0) + delta)) }))
              }
              onSetAlign={(align) => patchLines(() => ({ align }))}
              onPickGallery={() => void addPhotos(false)}
              onPickCamera={() => void addPhotos(true)}
              onInsertSticker={(value) =>
                insertBlock({
                  id: makeId("stk"),
                  type: "sticker",
                  value,
                  size: 52,
                  align: "center",
                  wrap: "block",
                })
              }
              onInsertDivider={() => insertBlock({ id: makeId("div"), type: "divider" })}
              onInsertTimestamp={insertTimestamp}
            />
          ) : null}

          {!readOnly
            ? (() => {
                const photo = blocks.find((b) => b.id === editingPhotoId);
                return photo?.type === "image" ? (
                  <DiaryPhotoEditor
                    block={photo}
                    onCancel={() => setEditingPhotoId(null)}
                    onDone={(patch) => {
                      updateBlock(photo.id, (current) => ({ ...current, ...patch }));
                      setEditingPhotoId(null);
                    }}
                  />
                ) : null;
              })()
            : null}

          {showDeletePrompt ? (
            <View
              className="absolute inset-0 items-center justify-center px-6"
              style={{ backgroundColor: "rgba(18, 18, 18, 0.45)", zIndex: 80 }}
            >
              <View className="w-full max-w-[320px] gap-2 rounded-[24px] p-5" style={{ backgroundColor: theme.surface }}>
                <Text className="text-[18px] font-extrabold" style={{ color: theme.ink }}>
                  Delete this entry?
                </Text>
                <Text className="mb-2 text-[13px] leading-5" style={{ color: theme.muted }}>
                  This permanently removes your saved page for {headerDate.dateLine}.
                </Text>
                <Pressable onPress={confirmDelete} className="items-center rounded-xl py-3" style={{ backgroundColor: "#F2D7D5" }}>
                  <Text className="text-[13px] font-bold" style={{ color: "#8F3D34" }}>
                    Delete entry
                  </Text>
                </Pressable>
                <Pressable onPress={() => setShowDeletePrompt(false)} className="items-center py-2.5">
                  <Text className="text-[13px] font-semibold" style={{ color: theme.muted }}>
                    Cancel
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {showPrompt ? (
            <View
              className="absolute inset-0 items-center justify-center px-6"
              style={{ backgroundColor: "rgba(18, 18, 18, 0.45)", zIndex: 80 }}
            >
              <Pressable
                className="absolute inset-0"
                onPress={() => setShowPrompt(false)}
                accessibilityRole="button"
                accessibilityLabel="Close save prompt"
              />
              <View className="w-full max-w-[320px] rounded-[24px] p-5" style={{ backgroundColor: theme.surface }}>
                <View className="flex-row items-center justify-between gap-3">
                  <Text className="flex-1 text-[18px] font-extrabold" style={{ color: theme.ink }}>
                    Save changes?
                  </Text>
                  <Pressable
                    onPress={() => setShowPrompt(false)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel="Close and keep editing"
                    className="h-9 w-9 shrink-0 items-center justify-center rounded-xl active:opacity-70"
                    style={{ backgroundColor: theme.mid }}
                  >
                    <X size={18} color={theme.charcoal} strokeWidth={2.2} />
                  </Pressable>
                </View>
                <Text className="mt-2.5 text-[13px] leading-5" style={{ color: theme.muted }}>
                  You have unsaved edits on today&apos;s diary page.
                </Text>
                <View className="mt-5 flex-row gap-2.5">
                  <Pressable
                    onPress={animateClose}
                    className="flex-1 items-center rounded-xl py-3 active:opacity-80"
                    style={{ backgroundColor: "#F2D7D5" }}
                  >
                    <Text className="text-[13px] font-bold" style={{ color: "#8F3D34" }}>
                      Don&apos;t save
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={save}
                    className="flex-1 items-center rounded-xl py-3 active:opacity-85"
                    style={{ backgroundColor: theme.charcoal }}
                  >
                    <Text className="text-[13px] font-bold" style={{ color: theme.surface }}>
                      Save
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}