import dataByEmoji from "unicode-emoji-json/data-by-emoji.json";

export interface DiaryEmojiItem {
  e: string;
  k: string;
}

interface RawEmojiMeta {
  name: string;
  slug: string;
  group: string;
}

const rawEntries = Object.entries(dataByEmoji as Record<string, RawEmojiMeta>);

/** Complete standard Unicode / Android emoji catalog (1,914 emojis) with searchable names and groups. */
export const DIARY_EMOJIS: readonly DiaryEmojiItem[] = rawEntries.map(([emoji, meta]) => ({
  e: emoji,
  k: `${meta.name} ${meta.slug.replace(/_/g, " ")} ${meta.group}`.toLowerCase(),
}));
