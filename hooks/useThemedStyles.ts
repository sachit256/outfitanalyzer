import { useMemo } from "react";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

/**
 * Rebuild StyleSheets when the active theme changes.
 * Pass a factory: `(colors) => StyleSheet.create({ ... })`
 */
export function useThemedStyles<T extends Record<string, unknown>>(
  factory: (colors: AppColors) => T,
): T {
  const { colors } = useTheme();
  return useMemo(() => factory(colors), [colors, factory]);
}
