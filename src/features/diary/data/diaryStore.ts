import { Image } from "react-native";
import { DiaryBlock, DiaryEntry, DiaryInlineStyle, DiaryTextRun } from "../types/diary";

function spanRun(text: string, phrase: string, style: DiaryInlineStyle): DiaryTextRun {
  const start = text.indexOf(phrase);
  if (start < 0) return { start: 0, end: 0, ...style };
  return { start, end: start + phrase.length, ...style };
}

function getSampleImageUri(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const asset = require("../../../../assets/icon.png");
    return Image.resolveAssetSource(asset)?.uri ?? "";
  } catch {
    return "";
  }
}

// Temporary in-memory store partitioned by ownerId. Entries are cleared when the app process exits.
const entriesByOwner = new Map<string, Map<string, DiaryEntry>>();
const seededOwners = new Set<string>();
// Optional in-memory session privacy passcode per owner (salted digest, NOT disk encryption).
const passcodeByOwner = new Map<string, { salt: string; digest: string; length: 4 | 6 }>();
let activeOwnerId = "guest";

function relativeDateKey(offsetDays: number): { dateKey: string; isoAt: (h: number, m: number) => string } {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return {
    dateKey,
    isoAt: (h: number, m: number) =>
      new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0).toISOString(),
  };
}

// Temporary demo entries for the past two days so reading, dots, and delete can be previewed immediately.
function seedSampleEntries(map: Map<string, DiaryEntry>): void {
  const yesterday = relativeDateKey(-1);
  const twoDaysAgo = relativeDateKey(-2);
  const threeDaysAgo = relativeDateKey(-3);
  const fourDaysAgo = relativeDateKey(-4);
  const sampleImageUri = getSampleImageUri();

  map.set(yesterday.dateKey, {
    date: yesterday.dateKey,
    title: "",
    updatedAt: yesterday.isoAt(21, 42),
    blocks: [
      {
        id: "demo-y-h1",
        type: "paragraph",
        text: "Quiet wrap-up",
        align: "left",
        style: { heading: 2, fontSize: 16 },
      },
      {
        id: "demo-y-p1",
        type: "paragraph",
        text: "Wrapped up the week calmly. Spent an hour reading before dinner and felt clear-headed.",
        runs: [
          { start: 0, end: 24, bold: true },
          { start: 34, end: 49, highlight: "#F5E6A3" },
        ],
        align: "left",
        style: { fontSize: 14 },
      },
      {
        id: "demo-y-b1",
        type: "bullet",
        text: "Evening walk around the block",
        align: "left",
        style: { fontSize: 14 },
      },
      {
        id: "demo-y-b2",
        type: "bullet",
        text: "Finished two chapters of my book",
        align: "left",
        style: { fontSize: 14 },
      },
      {
        id: "demo-y-div",
        type: "divider",
        style: "dashed",
        thickness: 1.5,
      },
      {
        id: "demo-y-q1",
        type: "quote",
        text: "Small steady days add up faster than rushed ones.",
        align: "left",
        style: { fontSize: 14, italic: true },
      },
      {
        id: "demo-y-stk",
        type: "sticker",
        value: "🌿",
        size: 48,
        align: "left",
        wrap: "block",
      },
    ],
  });

  map.set(twoDaysAgo.dateKey, {
    date: twoDaysAgo.dateKey,
    title: "",
    updatedAt: twoDaysAgo.isoAt(20, 15),
    blocks: [
      {
        id: "demo-2d-h1",
        type: "paragraph",
        text: "Midweek notes",
        align: "left",
        style: { heading: 2, fontSize: 16 },
      },
      {
        id: "demo-2d-p1",
        type: "paragraph",
        text: "Focused morning without notifications. Kept the afternoon lighter so nothing felt piled up.",
        runs: [{ start: 0, end: 15, bold: true }],
        align: "left",
        style: { fontSize: 14 },
      },
      {
        id: "demo-2d-c1",
        type: "checklist",
        text: "Morning coffee outside",
        checked: true,
        align: "left",
        style: { fontSize: 14 },
      },
      {
        id: "demo-2d-c2",
        type: "checklist",
        text: "Cleared inbox and desk",
        checked: true,
        align: "left",
        style: { fontSize: 14 },
      },
      {
        id: "demo-2d-c3",
        type: "checklist",
        text: "Plan next week's reading list",
        checked: false,
        align: "left",
        style: { fontSize: 14 },
      },
    ],
  });

  const inlineText = "Bold, italic, underline, strike, code, colored text, highlighted text.";
  const scriptText = "Subscript: H2O · Superscript: E = mc2";
  map.set(threeDaysAgo.dateKey, {
    date: threeDaysAgo.dateKey,
    title: "",
    updatedAt: threeDaysAgo.isoAt(18, 5),
    blocks: [
      {
        id: "demo-3d-ts",
        type: "paragraph",
        text: "6:05 PM · Toolbar showcase",
        runs: [{ start: 0, end: 26, italic: true, color: "#50605a" }],
        align: "left",
        style: { fontSize: 14 },
      },
      { id: "demo-3d-h1", type: "paragraph", text: "Heading 1 — Main title", align: "left", style: { heading: 1, fontSize: 16 } },
      { id: "demo-3d-h2", type: "paragraph", text: "Heading 2 — Section", align: "left", style: { heading: 2, fontSize: 16 } },
      { id: "demo-3d-h3", type: "paragraph", text: "Heading 3 — Sub-section", align: "left", style: { heading: 3, fontSize: 14 } },
      { id: "demo-3d-h4", type: "paragraph", text: "Heading 4 — Topic", align: "left", style: { heading: 4, fontSize: 14 } },
      { id: "demo-3d-h5", type: "paragraph", text: "Heading 5 — Sub-topic", align: "left", style: { heading: 5, fontSize: 14 } },
      { id: "demo-3d-h6", type: "paragraph", text: "Heading 6 — Small note", align: "left", style: { heading: 6, fontSize: 14 } },
      { id: "demo-3d-div1", type: "divider", style: "solid", thickness: 1.5, color: "#50605a" },
      {
        id: "demo-3d-inline",
        type: "paragraph",
        text: inlineText,
        runs: [
          spanRun(inlineText, "Bold", { bold: true }),
          spanRun(inlineText, "italic", { italic: true }),
          spanRun(inlineText, "underline", { underline: true }),
          spanRun(inlineText, "strike", { strike: true }),
          spanRun(inlineText, "code", { code: true }),
          spanRun(inlineText, "colored text", { color: "#B24C43" }),
          spanRun(inlineText, "highlighted text", { highlight: "#F5E6A3" }),
        ],
        align: "left",
        style: { fontSize: 14 },
      },
      {
        id: "demo-3d-script",
        type: "paragraph",
        text: scriptText,
        runs: [
          spanRun(scriptText, "2", { script: "sub" }),
          { start: scriptText.lastIndexOf("2"), end: scriptText.lastIndexOf("2") + 1, script: "sup" },
        ],
        align: "left",
        style: { fontSize: 14 },
      },
      {
        id: "demo-3d-color2",
        type: "paragraph",
        text: "Extra inks: forest green and slate blue with mint highlight.",
        runs: [
          { start: 12, end: 24, color: "#2E9E5B", bold: true },
          { start: 29, end: 39, color: "#2F5D8A", bold: true },
          { start: 45, end: 59, highlight: "#CDE7D8" },
        ],
        align: "left",
        style: { fontSize: 14 },
      },
      { id: "demo-3d-div2", type: "divider", style: "dashed", thickness: 1.5, color: "#81938a" },
      { id: "demo-3d-f-lora", type: "paragraph", text: "Lora serif font sample", align: "left", style: { fontSize: 16, fontFamily: "lora" } },
      { id: "demo-3d-f-dancing", type: "paragraph", text: "Dancing Script font sample", align: "left", style: { fontSize: 16, fontFamily: "dancing" } },
      { id: "demo-3d-f-caveat", type: "paragraph", text: "Caveat handwriting sample", align: "left", style: { fontSize: 16, fontFamily: "caveat" } },
      { id: "demo-3d-f-kalam", type: "paragraph", text: "Kalam notebook font sample", align: "left", style: { fontSize: 16, fontFamily: "kalam" } },
      { id: "demo-3d-f-indie", type: "paragraph", text: "Indie Flower font sample", align: "left", style: { fontSize: 16, fontFamily: "indie" } },
      { id: "demo-3d-f-mono", type: "paragraph", text: "Monospace font sample: 12345", align: "left", style: { fontSize: 14, fontFamily: "mono" } },
      { id: "demo-3d-div3", type: "divider", style: "dotted", thickness: 2, color: "#2d2e2b" },
      { id: "demo-3d-al-l", type: "paragraph", text: "Left aligned paragraph (default).", align: "left", style: { fontSize: 14 } },
      { id: "demo-3d-al-c", type: "paragraph", text: "Center aligned paragraph.", align: "center", style: { fontSize: 14 } },
      { id: "demo-3d-al-r", type: "paragraph", text: "Right aligned paragraph.", align: "right", style: { fontSize: 14 } },
      {
        id: "demo-3d-al-j",
        type: "paragraph",
        text: "Justified paragraph with wide line spacing (1.8x) so you can preview how longer body text flows across both edges of the page.",
        align: "justify",
        style: { fontSize: 14, lineHeightMultiplier: 1.8 },
      },
      { id: "demo-3d-b1", type: "bullet", text: "First bullet item", align: "left", style: { fontSize: 14 } },
      { id: "demo-3d-b2", type: "bullet", text: "Indented nested bullet item", indent: 1, align: "left", style: { fontSize: 14 } },
      { id: "demo-3d-n1", type: "numbered", text: "First numbered step", align: "left", style: { fontSize: 14 } },
      { id: "demo-3d-n2", type: "numbered", text: "Indented nested step", indent: 1, align: "left", style: { fontSize: 14 } },
      { id: "demo-3d-n3", type: "numbered", text: "Final numbered step", align: "left", style: { fontSize: 14 } },
      { id: "demo-3d-c1", type: "checklist", text: "Checked task example", checked: true, align: "left", style: { fontSize: 14 } },
      { id: "demo-3d-c2", type: "checklist", text: "Unchecked task example", checked: false, align: "left", style: { fontSize: 14 } },
      { id: "demo-3d-q1", type: "quote", text: "A calm page makes room for honest reflection.", align: "left", style: { fontSize: 14, italic: true } },
      ...(sampleImageUri
        ? [
            {
              id: "demo-3d-img",
              type: "image" as const,
              uri: sampleImageUri,
              widthPercent: 52,
              aspectRatio: 1,
              align: "center" as const,
              corner: "rounded" as const,
              frame: "polaroid" as const,
              wrap: "block" as const,
              caption: "Sample polaroid photo block",
            },
          ]
        : []),
      {
        id: "demo-3d-stk",
        type: "sticker",
        value: "✨",
        size: 56,
        align: "center",
        wrap: "block",
      },
    ],
  });

  const storyP1 =
    "It started on a rainy Tuesday at the bus stop. She was trying to hold her umbrella, two library books, and a paper cup of tea all at once, and somehow still laughed when the wind turned the umbrella inside out.";
  const storyP2 =
    "I offered mine without thinking. She said thank you in a quiet voice, glanced at the cover of my sketchbook, and asked if I drew the rain too. I told her I mostly drew corners of cafés, though I secretly wanted to draw the way she tucked a stray lock of hair behind her ear when she smiled.";
  const storyP3 =
    "Now I catch the 8:15 bus even on days I could sleep in. She always saves the window seat beside her, hums songs she forgets the lyrics to, and shares half her headphones before we reach the corner by the bakery. Nothing big has happened yet, and somehow it is already my favorite part of every day.";
  map.set(fourDaysAgo.dateKey, {
    date: fourDaysAgo.dateKey,
    title: "",
    updatedAt: fourDaysAgo.isoAt(22, 10),
    blocks: [
      {
        id: "demo-4d-ts",
        type: "paragraph",
        text: "10:10 PM",
        runs: [{ start: 0, end: 8, italic: true, color: "#50605a" }],
        align: "left",
        style: { fontSize: 14 },
      },
      {
        id: "demo-4d-h1",
        type: "paragraph",
        text: "The 8:15 bus",
        align: "left",
        style: { heading: 2, fontSize: 16, fontFamily: "lora" },
      },
      {
        id: "demo-4d-p1",
        type: "paragraph",
        text: storyP1,
        runs: [spanRun(storyP1, "still laughed when the wind turned the umbrella inside out", { highlight: "#F5E6A3" })],
        align: "left",
        style: { fontSize: 14, lineHeightMultiplier: 1.6 },
      },
      {
        id: "demo-4d-p2",
        type: "paragraph",
        text: storyP2,
        runs: [spanRun(storyP2, "tucked a stray lock of hair behind her ear when she smiled", { italic: true, color: "#8F3D34" })],
        align: "left",
        style: { fontSize: 14, lineHeightMultiplier: 1.6 },
      },
      {
        id: "demo-4d-p3",
        type: "paragraph",
        text: storyP3,
        runs: [spanRun(storyP3, "already my favorite part of every day", { bold: true })],
        align: "left",
        style: { fontSize: 14, lineHeightMultiplier: 1.6 },
      },
      { id: "demo-4d-div", type: "divider", style: "dotted", thickness: 1.5, color: "#81938a" },
      {
        id: "demo-4d-q1",
        type: "quote",
        text: "Maybe tomorrow I will finally ask if she wants coffee after the stop.",
        align: "left",
        style: { fontSize: 14, italic: true, fontFamily: "caveat" },
      },
      {
        id: "demo-4d-stk",
        type: "sticker",
        value: "☔",
        size: 46,
        align: "center",
        wrap: "block",
      },
    ],
  });
}

function digestPasscode(passcode: string, salt: string): string {
  const input = `${salt}:${passcode}`;
  let h1 = 0x811c9dc5;
  let h2 = 5381;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 = (Math.imul(h2, 33) ^ ch) >>> 0;
  }
  return `${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
}

export function hasDiaryPasscode(ownerId = activeOwnerId): boolean {
  return passcodeByOwner.has(ownerId || "guest");
}

export function getDiaryPasscodeLength(ownerId = activeOwnerId): 4 | 6 {
  return passcodeByOwner.get(ownerId || "guest")?.length ?? 4;
}

export function setDiaryPasscode(passcode: string, ownerId = activeOwnerId): void {
  const key = ownerId || "guest";
  const trimmed = passcode.trim();
  if (!trimmed) {
    passcodeByOwner.delete(key);
    return;
  }
  const length: 4 | 6 = trimmed.length === 6 ? 6 : 4;
  const salt = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  passcodeByOwner.set(key, { salt, digest: digestPasscode(trimmed, salt), length });
}

export function verifyDiaryPasscode(passcode: string, ownerId = activeOwnerId): boolean {
  const record = passcodeByOwner.get(ownerId || "guest");
  if (!record) return true;
  return digestPasscode(passcode.trim(), record.salt) === record.digest;
}

export function clearDiaryPasscode(ownerId = activeOwnerId): void {
  passcodeByOwner.delete(ownerId || "guest");
}

export function setDiaryOwner(ownerId: string): void {
  activeOwnerId = ownerId || "guest";
}

function getOwnerMap(ownerId = activeOwnerId): Map<string, DiaryEntry> {
  const key = ownerId || "guest";
  let map = entriesByOwner.get(key);
  if (!map) {
    map = new Map<string, DiaryEntry>();
    entriesByOwner.set(key, map);
  }
  if (!seededOwners.has(key)) {
    seededOwners.add(key);
    seedSampleEntries(map);
  }
  return map;
}

export function cloneDiaryBlock(block: DiaryBlock): DiaryBlock {
  if (
    block.type === "paragraph" ||
    block.type === "bullet" ||
    block.type === "numbered" ||
    block.type === "checklist" ||
    block.type === "quote"
  ) {
    return {
      ...block,
      style: { ...block.style },
      runs: block.runs ? block.runs.map((r) => ({ ...r })) : undefined,
    };
  }
  return { ...block };
}

export function cloneDiaryEntry(entry: DiaryEntry): DiaryEntry {
  return {
    ...entry,
    blocks: entry.blocks.map(cloneDiaryBlock),
  };
}

export function entryHasMeaningfulContent(entry: Pick<DiaryEntry, "title" | "blocks">): boolean {
  if (entry.title.trim().length > 0) return true;
  return entry.blocks.some((block) => {
    if (
      block.type === "paragraph" ||
      block.type === "bullet" ||
      block.type === "numbered" ||
      block.type === "checklist" ||
      block.type === "quote"
    ) {
      return block.text.trim().length > 0;
    }
    return block.type === "image" || block.type === "sticker";
  });
}

export function getDiaryEntry(dateKey: string, ownerId = activeOwnerId): DiaryEntry | null {
  const entry = getOwnerMap(ownerId).get(dateKey);
  return entry ? cloneDiaryEntry(entry) : null;
}

export function hasDiaryEntry(dateKey: string, ownerId = activeOwnerId): boolean {
  const entry = getOwnerMap(ownerId).get(dateKey);
  return entry ? entryHasMeaningfulContent(entry) : false;
}

function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatEntryDate(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).toLocaleDateString(
    "en-IN",
    { day: "numeric", month: "short", year: "numeric" },
  );
}

export function listDiaryEntryDates(ownerId = activeOwnerId): string[] {
  const result: string[] = [];
  getOwnerMap(ownerId).forEach((entry, key) => {
    if (entryHasMeaningfulContent(entry)) result.push(key);
  });
  return result;
}

export function getDiaryActivitySummary(ownerId = activeOwnerId) {
  const todayKey = toLocalDateKey(new Date());
  const validEntries: DiaryEntry[] = [];
  getOwnerMap(ownerId).forEach((entry) => {
    if (entryHasMeaningfulContent(entry)) validEntries.push(entry);
  });
  validEntries.sort(
    (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt),
  );
  const writtenToday = validEntries.some((entry) => entry.date === todayKey);
  const entries = validEntries.map((entry) => ({
    date: entry.date,
    title: formatEntryDate(entry.date),
  }));
  const recent = entries.slice(0, 5).map((entry) => ({
    id: entry.date,
    title: entry.title,
    meta: "Entry saved",
  }));
  return { totalEntries: validEntries.length, writtenToday, entries, recent };
}

export function hasGuestDiaryEntries(): boolean {
  for (const entry of getOwnerMap("guest").values()) {
    if (entryHasMeaningfulContent(entry)) return true;
  }
  return false;
}

export function migrateGuestDiaryEntriesToOwner(targetOwnerId: string): number {
  if (!targetOwnerId || targetOwnerId === "guest") return 0;
  const guestMap = getOwnerMap("guest");
  const targetMap = getOwnerMap(targetOwnerId);
  let copied = 0;
  guestMap.forEach((entry, dateKey) => {
    if (!entryHasMeaningfulContent(entry) || targetMap.has(dateKey)) return;
    targetMap.set(dateKey, cloneDiaryEntry(entry));
    copied += 1;
  });
  return copied;
}

export function saveDiaryEntry(entry: DiaryEntry, ownerId = activeOwnerId): void {
  const map = getOwnerMap(ownerId);
  if (!entryHasMeaningfulContent(entry)) {
    map.delete(entry.date);
    return;
  }
  map.set(entry.date, cloneDiaryEntry(entry));
}

export function deleteDiaryEntry(dateKey: string, ownerId = activeOwnerId): void {
  getOwnerMap(ownerId).delete(dateKey);
}

export interface DiaryEntryMeta {
  date: string;
  updatedAt: string;
  photoCount: number;
  stickerCount: number;
}

/** Non-sensitive metadata only; never exposes diary text, image URIs, or sticker values. */
export function getDiaryEntryMeta(dateKey: string, ownerId = activeOwnerId): DiaryEntryMeta | null {
  const entry = getOwnerMap(ownerId).get(dateKey);
  if (!entry || !entryHasMeaningfulContent(entry)) return null;
  let photoCount = 0;
  let stickerCount = 0;
  for (const block of entry.blocks) {
    if (block.type === "image") photoCount += 1;
    else if (block.type === "sticker") stickerCount += 1;
  }
  return {
    date: entry.date,
    updatedAt: entry.updatedAt,
    photoCount,
    stickerCount,
  };
}

/** Returns non-sensitive metadata for all saved entries, newest first. */
export function listDiaryEntryMetas(ownerId = activeOwnerId): DiaryEntryMeta[] {
  const list: DiaryEntryMeta[] = [];
  getOwnerMap(ownerId).forEach((entry) => {
    if (!entryHasMeaningfulContent(entry)) return;
    let photoCount = 0;
    let stickerCount = 0;
    for (const block of entry.blocks) {
      if (block.type === "image") photoCount += 1;
      else if (block.type === "sticker") stickerCount += 1;
    }
    list.push({
      date: entry.date,
      updatedAt: entry.updatedAt,
      photoCount,
      stickerCount,
    });
  });
  list.sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
  return list;
}
