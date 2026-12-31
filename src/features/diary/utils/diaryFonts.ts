import { Platform } from "react-native";
import { useFonts } from "expo-font";
import {
  Lora_400Regular,
  Lora_400Regular_Italic,
  Lora_700Bold,
  Lora_700Bold_Italic,
} from "@expo-google-fonts/lora";
import { DancingScript_400Regular, DancingScript_700Bold } from "@expo-google-fonts/dancing-script";
import { Caveat_400Regular, Caveat_700Bold } from "@expo-google-fonts/caveat";
import { Kalam_400Regular, Kalam_700Bold } from "@expo-google-fonts/kalam";
import { IndieFlower_400Regular } from "@expo-google-fonts/indie-flower";
import { DiaryFontId } from "../types/diary";

const MONO_FONT = Platform.OS === "ios" ? "Menlo" : "monospace";

export interface DiaryFontOption {
  id: DiaryFontId;
  label: string;
  subtitle: string;
  previewFamily?: string;
  sizeScale: number;
}

export const DIARY_FONTS: readonly DiaryFontOption[] = [
  { id: "default", label: "Default", subtitle: "Clean sans", sizeScale: 1 },
  { id: "lora", label: "Lora", subtitle: "Literary serif", previewFamily: "Lora_400Regular", sizeScale: 1 },
  {
    id: "dancing",
    label: "Dancing Script",
    subtitle: "Cursive",
    previewFamily: "DancingScript_400Regular",
    sizeScale: 1.18,
  },
  {
    id: "caveat",
    label: "Caveat",
    subtitle: "Handwritten",
    previewFamily: "Caveat_400Regular",
    sizeScale: 1.24,
  },
  {
    id: "kalam",
    label: "Kalam",
    subtitle: "Notebook pen",
    previewFamily: "Kalam_400Regular",
    sizeScale: 1.06,
  },
  {
    id: "indie",
    label: "Indie Flower",
    subtitle: "Diary script",
    previewFamily: "IndieFlower_400Regular",
    sizeScale: 1.1,
  },
  { id: "mono", label: "Typewriter", subtitle: "Monospace", previewFamily: MONO_FONT, sizeScale: 0.96 },
];

export function useDiaryFonts(): boolean {
  const [loaded] = useFonts({
    Lora_400Regular,
    Lora_700Bold,
    Lora_400Regular_Italic,
    Lora_700Bold_Italic,
    DancingScript_400Regular,
    DancingScript_700Bold,
    Caveat_400Regular,
    Caveat_700Bold,
    Kalam_400Regular,
    Kalam_700Bold,
    IndieFlower_400Regular,
  });
  return loaded;
}

export interface ResolvedDiaryFont {
  fontFamily: string | undefined;
  fontWeight: "400" | "700" | undefined;
  fontStyle: "normal" | "italic" | undefined;
  sizeScale: number;
}

/** Maps a diary font id + bold/italic flags to the exact loaded font face so Android never fakes bold. */
export function resolveDiaryFont(
  id: DiaryFontId | undefined,
  bold: boolean,
  italic: boolean,
  loaded: boolean,
): ResolvedDiaryFont {
  if (!id || id === "default") {
    return {
      fontFamily: undefined,
      fontWeight: bold ? "700" : "400",
      fontStyle: italic ? "italic" : "normal",
      sizeScale: 1,
    };
  }
  if (id === "mono") {
    return {
      fontFamily: MONO_FONT,
      fontWeight: bold ? "700" : "400",
      fontStyle: italic ? "italic" : "normal",
      sizeScale: 0.96,
    };
  }
  if (!loaded) {
    return {
      fontFamily: undefined,
      fontWeight: bold ? "700" : "400",
      fontStyle: italic ? "italic" : "normal",
      sizeScale: 1,
    };
  }
  switch (id) {
    case "lora":
      return {
        fontFamily: bold
          ? italic
            ? "Lora_700Bold_Italic"
            : "Lora_700Bold"
          : italic
            ? "Lora_400Regular_Italic"
            : "Lora_400Regular",
        fontWeight: undefined,
        fontStyle: undefined,
        sizeScale: 1,
      };
    case "dancing":
      return {
        fontFamily: bold ? "DancingScript_700Bold" : "DancingScript_400Regular",
        fontWeight: undefined,
        fontStyle: italic ? "italic" : "normal",
        sizeScale: 1.18,
      };
    case "caveat":
      return {
        fontFamily: bold ? "Caveat_700Bold" : "Caveat_400Regular",
        fontWeight: undefined,
        fontStyle: italic ? "italic" : "normal",
        sizeScale: 1.24,
      };
    case "kalam":
      return {
        fontFamily: bold ? "Kalam_700Bold" : "Kalam_400Regular",
        fontWeight: undefined,
        fontStyle: italic ? "italic" : "normal",
        sizeScale: 1.06,
      };
    case "indie":
      return {
        fontFamily: "IndieFlower_400Regular",
        fontWeight: bold ? "700" : undefined,
        fontStyle: italic ? "italic" : "normal",
        sizeScale: 1.1,
      };
  }
}
