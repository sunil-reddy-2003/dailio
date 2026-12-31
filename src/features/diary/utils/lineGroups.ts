import { DiaryBlock, DiaryTextBlock, DiaryTextRun } from "../types/diary";
import { splitRunsAt } from "./richText";

/** Neighbouring lines that look alike share one native input, so selection can span them. */
export type DiaryItem = DiaryBlock | DiaryTextBlock[];

export function isTextBlock(block: DiaryBlock | undefined): block is DiaryTextBlock {
  return Boolean(block) && !["image", "sticker", "divider"].includes(block!.type);
}

function sameLook(a: DiaryTextBlock, b: DiaryTextBlock): boolean {
  return (
    !b.belowWrap &&
    a.type === b.type &&
    !a.style.heading &&
    !b.style.heading &&
    (a.indent ?? 0) === (b.indent ?? 0) &&
    a.align === b.align &&
    a.style.fontSize === b.style.fontSize &&
    (a.style.fontFamily ?? "default") === (b.style.fontFamily ?? "default") &&
    a.style.lineHeightMultiplier === b.style.lineHeightMultiplier
  );
}

export function groupBlocks(blocks: DiaryBlock[]): DiaryItem[] {
  const items: DiaryItem[] = [];
  for (const block of blocks) {
    const last = items[items.length - 1];
    if (!isTextBlock(block)) items.push(block);
    else if (Array.isArray(last) && sameLook(last[0], block)) last.push(block);
    else items.push([block]);
  }
  return items;
}

export function joinLines(lines: DiaryTextBlock[]): { text: string; runs: DiaryTextRun[] } {
  const runs: DiaryTextRun[] = [];
  let offset = 0;
  for (const line of lines) {
    for (const r of line.runs ?? []) runs.push({ ...r, start: r.start + offset, end: r.end + offset });
    offset += line.text.length + 1;
  }
  return { text: lines.map((l) => l.text).join("\n"), runs };
}

export function splitText(text: string, runs: DiaryTextRun[]): { text: string; runs: DiaryTextRun[] }[] {
  const parts = text.split("\n");
  let rest = runs;
  let length = text.length;
  return parts.map((part, i) => {
    if (i === parts.length - 1) return { text: part, runs: rest };
    const split = splitRunsAt(rest, length, part.length, 1);
    rest = split.afterRuns;
    length -= part.length + 1;
    return { text: part, runs: split.beforeRuns };
  });
}

/** Position in the joined text to line number and column. */
export function locate(lines: DiaryTextBlock[], offset: number): { index: number; column: number } {
  let index = 0;
  let column = Math.max(0, offset);
  while (index < lines.length - 1 && column > lines[index].text.length) {
    column -= lines[index].text.length + 1;
    index += 1;
  }
  return { index, column: Math.min(column, lines[index].text.length) };
}

export function offsetOf(lines: DiaryTextBlock[], index: number, column: number): number {
  return lines.slice(0, index).reduce((sum, l) => sum + l.text.length + 1, 0) + column;
}