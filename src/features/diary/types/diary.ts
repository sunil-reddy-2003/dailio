export type DiaryTextAlign = "left" | "center" | "right" | "justify";
export type DiaryFontSize = 14 | 16 | 19 | 23;
export type DiaryFontId =
  | "default"
  | "lora"
  | "dancing"
  | "caveat"
  | "kalam"
  | "indie"
  | "mono";
export type DiaryHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type DiaryScriptMode = "sub" | "sup";

export interface DiaryTextStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  script?: DiaryScriptMode;
  color?: string;
  highlight?: string;
  heading?: DiaryHeadingLevel;
  lineHeightMultiplier?: number;
  fontSize?: DiaryFontSize;
  fontFamily?: DiaryFontId;
}

export type DiaryTextBlockType = "paragraph" | "bullet" | "numbered" | "checklist" | "quote";

export interface DiaryInlineStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  script?: DiaryScriptMode;
  color?: string;
  highlight?: string;
}

export interface DiaryTextRun extends DiaryInlineStyle {
  start: number;
  end: number;
}

export type DiaryTextBlock = {
  id: string;
  type: DiaryTextBlockType;
  text: string;
  runs?: DiaryTextRun[];
  checked?: boolean;
  indent?: number;
  align: DiaryTextAlign;
  style: DiaryTextStyle;
  /** Starts a full-width paragraph directly below a wrapped image instead of merging beside it. */
  belowWrap?: boolean;
};

export type DiaryImageCorner = "square" | "rounded" | "round";
export type DiaryImageFrame = "none" | "border" | "polaroid";
export type DiaryImageWrap = "block" | "left" | "right";

/** Crop is stored as fractions (0 to 1) of the rotated and flipped original. */
export interface DiaryImageEdit {
  rotate: 0 | 90 | 180 | 270;
  flip: boolean;
  crop: { x: number; y: number; width: number; height: number };
}

export type DiaryImageBlock = {
  id: string;
  type: "image";
  uri: string;
  widthPercent: number;
  aspectRatio: number;
  align: DiaryTextAlign;
  /** Untouched source, so a crop can be changed or undone later. */
  originalUri?: string;
  edit?: DiaryImageEdit;
  corner?: DiaryImageCorner;
  frame?: DiaryImageFrame;
  wrap?: DiaryImageWrap;
  caption?: string;
};

export type DiaryStickerBlock = {
  id: string;
  type: "sticker";
  value: string;
  size: number;
  align: DiaryTextAlign;
  wrap?: DiaryImageWrap;
};

export type DiaryDividerStyle = "solid" | "dashed" | "dotted";

export type DiaryDividerBlock = {
  id: string;
  type: "divider";
  style?: DiaryDividerStyle;
  thickness?: number;
  color?: string;
};

export type DiaryBlock = DiaryTextBlock | DiaryImageBlock | DiaryStickerBlock | DiaryDividerBlock;

export interface DiaryEntry {
  date: string;
  title: string;
  blocks: DiaryBlock[];
  updatedAt: string;
}