/** Shared color tokens — dark (default) and light palettes. */

export type AppColors = {
  bg: string;
  surface: string;
  card: string;
  cardBorder: string;
  primary: string;
  primaryLight: string;
  primaryDark: string;
  accent: string;
  accentSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  purple: string;
  purpleSoft: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  white: string;
  black: string;
  separator: string;
  /** Tab bar background */
  tabBar: string;
  /** Icon/text on gold primary buttons */
  onPrimary: string;
  /** Photo / thumb placeholders */
  imagePlaceholder: string;
  /** Bottom sheets & modals */
  modalSheet: string;
  /** Scrim behind modals */
  overlayScrim: string;
  /** Text on image overlays (score chips) */
  onImageOverlay: string;
};

export type ThemeMode = "light" | "dark";

export const DARK_COLORS: AppColors = {
  bg: "#080808",
  surface: "#111111",
  card: "#181818",
  cardBorder: "#272727",
  primary: "#C9A84C",
  primaryLight: "#E8CB7A",
  primaryDark: "#A07830",
  accent: "#FF3A5C",
  accentSoft: "#FF3A5C22",
  success: "#3DDC84",
  successSoft: "#3DDC8422",
  warning: "#FF9F0A",
  warningSoft: "#FF9F0A22",
  purple: "#BF5AF2",
  purpleSoft: "#BF5AF222",
  textPrimary: "#F2F2F2",
  textSecondary: "#BDBDBD",
  textMuted: "#9A9A9A",
  white: "#FFFFFF",
  black: "#000000",
  separator: "#1E1E1E",
  tabBar: "#0C0C0C",
  onPrimary: "#080808",
  imagePlaceholder: "#0C0C0C",
  modalSheet: "#0E0E0E",
  overlayScrim: "rgba(0,0,0,0.55)",
  onImageOverlay: "#BDBDBD",
};

export const LIGHT_COLORS: AppColors = {
  bg: "#F5F3EE",
  surface: "#FFFFFF",
  card: "#FFFFFF",
  cardBorder: "#E3DDD2",
  primary: "#A07830",
  primaryLight: "#C9A84C",
  primaryDark: "#7A5A22",
  accent: "#E6294D",
  accentSoft: "#E6294D18",
  success: "#1F9D55",
  successSoft: "#1F9D5518",
  warning: "#D97706",
  warningSoft: "#D9770618",
  purple: "#9333EA",
  purpleSoft: "#9333EA18",
  textPrimary: "#141414",
  textSecondary: "#3D3D3D",
  textMuted: "#6B6560",
  white: "#FFFFFF",
  black: "#000000",
  separator: "#E8E4DC",
  tabBar: "#FFFFFF",
  onPrimary: "#FFFFFF",
  imagePlaceholder: "#ECE8E0",
  modalSheet: "#FFFFFF",
  overlayScrim: "rgba(20,20,20,0.45)",
  onImageOverlay: "#FFFFFF",
};

export function colorsForMode(mode: ThemeMode): AppColors {
  return mode === "light" ? LIGHT_COLORS : DARK_COLORS;
}
