import { DiaryBlock, DiaryEntry } from "../types/diary";

// Temporary in-memory store partitioned by ownerId. Entries are cleared when the app process exits.
const entriesByOwner = new Map<string, Map<string, DiaryEntry>>();
let activeOwnerId = "guest";

export function setDiaryOwner(ownerId: string): void {
  activeOwnerId = ownerId || "guest";
}

function getOwnerMap(ownerId = activeOwnerId): Map<string, DiaryEntry> {
  let map = entriesByOwner.get(ownerId);
  if (!map) {
    map = new Map<string, DiaryEntry>();
    entriesByOwner.set(ownerId, map);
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
  const recent = validEntries.slice(0, 5).map((entry) => ({
    id: entry.date,
    title: formatEntryDate(entry.date),
    meta: "Entry saved",
  }));
  return { totalEntries: validEntries.length, writtenToday, recent };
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
