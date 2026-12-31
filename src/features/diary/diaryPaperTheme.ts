import { resolveTheme, ResolvedTheme } from "../../theme/useTheme";

/** Fixed neutral white paper theme used across the entire diary editor regardless of app theme. */
export const DIARY_PAPER_THEME: ResolvedTheme = resolveTheme({
  id: "sage",
  name: "Sage",
  gradientTop: "#FFFFFF",
  gradientMid: "#F3F4F6",
  gradientBottom: "#D1D5DB",
  muted: "#6B7280",
  charcoal: "#18181B",
  ink: "#111111",
  swatches: ["#FFFFFF", "#F3F4F6", "#D1D5DB", "#6B7280", "#18181B", "#111111"],
});
