import { DiaryInlineStyle, DiaryTextRun } from "../types/diary";

const INLINE_KEYS: readonly (keyof DiaryInlineStyle)[] = [
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
  "script",
  "color",
  "highlight",
];

function cleanInlineStyle(raw: DiaryInlineStyle): DiaryInlineStyle {
  const out: DiaryInlineStyle = {};
  if (raw.bold) out.bold = true;
  if (raw.italic) out.italic = true;
  if (raw.underline) out.underline = true;
  if (raw.strike) out.strike = true;
  if (raw.code) out.code = true;
  if (raw.script) out.script = raw.script;
  if (raw.color) out.color = raw.color;
  if (raw.highlight) out.highlight = raw.highlight;
  return out;
}

export function extractInlineStyle(raw: DiaryInlineStyle): DiaryInlineStyle {
  return cleanInlineStyle(raw);
}

export function hasAnyInlineStyle(style: DiaryInlineStyle): boolean {
  return INLINE_KEYS.some((k) => Boolean(style[k]));
}

export function sameInlineStyle(a: DiaryInlineStyle, b: DiaryInlineStyle): boolean {
  for (const key of INLINE_KEYS) {
    if ((a[key] ?? undefined) !== (b[key] ?? undefined)) return false;
  }
  return true;
}

export function cloneRuns(runs?: DiaryTextRun[]): DiaryTextRun[] {
  return (runs ?? []).map((r) => ({ ...r }));
}

/** Ensures runs stay sorted, clamped within [0, textLen], non-empty, and merged when adjacent styles match. */
export function normalizeRuns(runs: DiaryTextRun[], textLen: number): DiaryTextRun[] {
  if (textLen <= 0 || runs.length === 0) return [];
  const boundaries = new Set<number>([0, textLen]);
  for (const r of runs) {
    const s = Math.max(0, Math.min(textLen, r.start));
    const e = Math.max(0, Math.min(textLen, r.end));
    if (e > s) {
      boundaries.add(s);
      boundaries.add(e);
    }
  }
  const sorted = Array.from(boundaries).sort((a, b) => a - b);
  const result: DiaryTextRun[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (end <= start) continue;
    let merged: DiaryInlineStyle = {};
    for (const r of runs) {
      if (r.start <= start && r.end >= end) {
        merged = { ...merged, ...cleanInlineStyle(r) };
      }
    }
    const last = result[result.length - 1];
    if (last && last.end === start && sameInlineStyle(last, merged)) {
      last.end = end;
    } else {
      result.push({ start, end, ...merged });
    }
  }
  return result.filter((r) => r.end > r.start && hasAnyInlineStyle(r));
}

/** Returns the exact inline style active at a cursor position or across a selection range. */
export function getStyleAtSelection(
  runs: DiaryTextRun[] | undefined,
  textLen: number,
  selStart: number,
  selEnd: number,
): DiaryInlineStyle {
  if (!runs || runs.length === 0 || textLen === 0) return {};
  const lo = Math.max(0, Math.min(textLen, Math.min(selStart, selEnd)));
  const hi = Math.max(0, Math.min(textLen, Math.max(selStart, selEnd)));
  if (lo === hi) {
    // Collapsed cursor inherits from character directly before cursor (or after at index 0)
    const probe = lo > 0 ? lo - 1 : 0;
    const hit = runs.find((r) => r.start <= probe && probe < r.end);
    return hit ? cleanInlineStyle(hit) : {};
  }
  // Range selection: mark a property active only if the entire selected range covers it
  const normalized = normalizeRuns(runs, textLen);
  const common: DiaryInlineStyle = {};
  for (const key of INLINE_KEYS) {
    let allMatch = true;
    let firstVal: string | boolean | undefined;
    for (let i = lo; i < hi; i++) {
      const hit = normalized.find((r) => r.start <= i && i < r.end);
      const val = hit ? hit[key] : undefined;
      if (i === lo) {
        firstVal = val;
        if (!val) {
          allMatch = false;
          break;
        }
      } else if (val !== firstVal) {
        allMatch = false;
        break;
      }
    }
    if (allMatch && firstVal !== undefined) {
      (common as Record<string, unknown>)[key] = firstVal;
    }
  }
  return cleanInlineStyle(common);
}

/** Applies an inline style patch ONLY to [selStart, selEnd). */
export function applyStyleToRange(
  runs: DiaryTextRun[] | undefined,
  textLen: number,
  selStart: number,
  selEnd: number,
  patch: DiaryInlineStyle,
): DiaryTextRun[] {
  const lo = Math.max(0, Math.min(textLen, Math.min(selStart, selEnd)));
  const hi = Math.max(0, Math.min(textLen, Math.max(selStart, selEnd)));
  if (hi <= lo) return normalizeRuns(runs ?? [], textLen);

  const base = normalizeRuns(runs ?? [], textLen);
  const boundaries = new Set<number>([0, textLen, lo, hi]);
  for (const r of base) {
    boundaries.add(Math.max(0, Math.min(textLen, r.start)));
    boundaries.add(Math.max(0, Math.min(textLen, r.end)));
  }
  const pts = Array.from(boundaries).sort((a, b) => a - b);
  const next: DiaryTextRun[] = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const start = pts[i];
    const end = pts[i + 1];
    if (end <= start) continue;
    const hit = base.find((r) => r.start <= start && r.end >= end);
    let style: DiaryInlineStyle = hit ? cleanInlineStyle(hit) : {};
    if (start >= lo && end <= hi) {
      for (const key of INLINE_KEYS) {
        if (key in patch) {
          const v = patch[key];
          if (v === undefined || v === false) {
            delete style[key];
          } else {
            (style as Record<string, unknown>)[key] = v;
          }
        }
      }
    }
    if (hasAnyInlineStyle(style)) {
      next.push({ start, end, ...style });
    }
  }

  return normalizeRuns(next, textLen);
}

/** Shifts existing inline runs after a text edit, stamping newly inserted characters with typingStyle. */
export function updateRunsForTextChange(
  oldText: string,
  newText: string,
  oldRuns: DiaryTextRun[] | undefined,
  typingStyle?: DiaryInlineStyle | null,
): DiaryTextRun[] {
  const oldLen = oldText.length;
  const newLen = newText.length;
  if (newLen === 0) return [];

  // Common prefix
  let prefix = 0;
  const minLen = Math.min(oldLen, newLen);
  while (prefix < minLen && oldText[prefix] === newText[prefix]) {
    prefix += 1;
  }
  // Common suffix (non-overlapping with prefix)
  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    oldText[oldLen - 1 - suffix] === newText[newLen - 1 - suffix]
  ) {
    suffix += 1;
  }

  const removeStart = prefix;
  const removeEnd = oldLen - suffix;
  const insertEnd = newLen - suffix;
  const delta = newLen - oldLen;

  const base = normalizeRuns(oldRuns ?? [], oldLen);
  const shifted: DiaryTextRun[] = [];

  for (const r of base) {
    // Entirely before edited span
    if (r.end <= removeStart) {
      shifted.push({ ...r });
    } else if (r.start >= removeEnd) {
      // Entirely after edited span -> shift by delta
      shifted.push({ ...r, start: r.start + delta, end: r.end + delta });
    } else {
      // Overlaps removed span -> keep untouched parts on left/right
      if (r.start < removeStart) {
        shifted.push({ ...r, start: r.start, end: removeStart });
      }
      if (r.end > removeEnd) {
        shifted.push({ ...r, start: insertEnd, end: r.end + delta });
      }
    }
  }

  // Stamp newly inserted characters with explicit pending typingStyle, or inherit from left neighbor
  if (insertEnd > removeStart) {
    let styleToApply: DiaryInlineStyle | null = null;
    if (typingStyle !== undefined && typingStyle !== null) {
      styleToApply = cleanInlineStyle(typingStyle);
    } else if (removeStart > 0) {
      const probe = removeStart - 1;
      const leftRun = base.find((r) => r.start <= probe && probe < r.end);
      if (leftRun) styleToApply = cleanInlineStyle(leftRun);
    }
    if (styleToApply && hasAnyInlineStyle(styleToApply)) {
      shifted.push({ start: removeStart, end: insertEnd, ...styleToApply });
    }
  }

  return normalizeRuns(shifted, newLen);
}

/** Splits inline runs cleanly at index `splitAt` when pressing Enter inside a list/quote block. */
export function splitRunsAt(
  runs: DiaryTextRun[] | undefined,
  textLen: number,
  splitAt: number,
  skipAfterLen = 1,
): { beforeRuns: DiaryTextRun[]; afterRuns: DiaryTextRun[] } {
  const base = normalizeRuns(runs ?? [], textLen);
  const beforeRuns: DiaryTextRun[] = [];
  const afterRuns: DiaryTextRun[] = [];
  const afterStart = splitAt + skipAfterLen;
  const afterLen = Math.max(0, textLen - afterStart);

  for (const r of base) {
    if (r.start < splitAt) {
      beforeRuns.push({ ...r, end: Math.min(r.end, splitAt) });
    }
    if (r.end > afterStart) {
      afterRuns.push({
        ...r,
        start: Math.max(0, r.start - afterStart),
        end: r.end - afterStart,
      });
    }
  }

  return {
    beforeRuns: normalizeRuns(beforeRuns, splitAt),
    afterRuns: normalizeRuns(afterRuns, afterLen),
  };
}

/** Breaks a block's text + runs into contiguous segments for rendering nested `<Text>` spans. */
export function buildTextSegments(
  text: string,
  runs: DiaryTextRun[] | undefined,
): { text: string; style: DiaryInlineStyle }[] {
  if (text.length === 0) return [];
  const normalized = normalizeRuns(runs ?? [], text.length);
  if (normalized.length === 0) return [{ text, style: {} }];

  const segments: { text: string; style: DiaryInlineStyle }[] = [];
  let cursor = 0;
  for (const r of normalized) {
    if (r.start > cursor) {
      segments.push({ text: text.slice(cursor, r.start), style: {} });
    }
    segments.push({ text: text.slice(r.start, r.end), style: cleanInlineStyle(r) });
    cursor = r.end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), style: {} });
  }
  return segments;
}
