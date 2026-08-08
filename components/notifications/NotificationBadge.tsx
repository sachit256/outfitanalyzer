import React from "react";
import { View, Text, StyleSheet, ViewStyle } from "react-native";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

type BadgeSize = "sm" | "md" | "lg";

const SIZES: Record<BadgeSize, { minW: number; h: number; font: number; padH: number }> = {
  sm: { minW: 16, h: 16, font: 9, padH: 4 },
  md: { minW: 20, h: 20, font: 11, padH: 6 },
  lg: { minW: 24, h: 24, font: 12, padH: 8 },
};

export function formatBadgeCount(count: number): string {
  if (count <= 0) return "";
  return count > 99 ? "99+" : String(count);
}

/** Pill badge — e.g. next to menu row label */
export default function NotificationBadge({
  count,
  size = "md",
  style,
}: {
  count: number;
  size?: BadgeSize;
  style?: ViewStyle;
}) {
  const s = useThemedStyles(createsStyles);
  if (count <= 0) return null;
  const dim = SIZES[size];
  return (
    <View
      style={[
        s.pill,
        {
          minWidth: dim.minW,
          height: dim.h,
          paddingHorizontal: dim.padH,
        },
        style,
      ]}
    >
      <Text style={[s.pillTxt, { fontSize: dim.font }]}>{formatBadgeCount(count)}</Text>
    </View>
  );
}

/** Dot + optional count on icon corner */
export function NotificationIconBadge({
  count,
  children,
  size = "md",
}: {
  count: number;
  children: React.ReactNode;
  size?: BadgeSize;
}) {
  const s = useThemedStyles(createsStyles);
  if (count <= 0) return <>{children}</>;

  const dim = SIZES[size];
  const showCount = count > 0;
  const dotOnly = count > 0 && size === "sm" && count < 10;

  return (
    <View style={s.iconWrap}>
      {children}
      <View
        style={[
          s.iconBadge,
          dotOnly
            ? { width: 10, height: 10, minWidth: 10, borderRadius: 5, paddingHorizontal: 0 }
            : { minWidth: dim.minW, height: dim.h, paddingHorizontal: dim.padH },
        ]}
      >
        {!dotOnly && showCount ? (
          <Text style={[s.pillTxt, { fontSize: dim.font }]}>{formatBadgeCount(count)}</Text>
        ) : null}
      </View>
    </View>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  pill: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.bg,
  },
  pillTxt: {
    color: "#fff",
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  iconWrap: {
    position: "relative",
  },
  iconBadge: {
    position: "absolute",
    top: -5,
    right: -7,
    backgroundColor: colors.accent,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.bg,
  },
});
}