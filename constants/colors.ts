/**
 * Static dark palette — prefer `useTheme().colors` in components.
 * @deprecated Import from useTheme() for theme-aware UI.
 */
import { DARK_COLORS } from "@/shared/themes";

export type { AppColors, ThemeMode } from "@/shared/themes";
export { DARK_COLORS, LIGHT_COLORS, colorsForMode } from "@/shared/themes";

export default DARK_COLORS;
