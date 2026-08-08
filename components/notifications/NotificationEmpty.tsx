import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Bell } from "lucide-react-native";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

export default function NotificationEmpty() {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  return (
    <View style={s.center}>
      <View style={s.iconWrap}>
        <View style={s.glow} />
        <Bell size={36} color={colors.primary} strokeWidth={1.5} />
      </View>
      <Text style={s.title}>No notifications yet</Text>
      <Text style={s.sub}>
        Muse will notify you about outfit picks, wardrobe insights, weekly reports, and more.
      </Text>
    </View>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 40, gap: 14 },
  iconWrap: {
    width: 90, height: 90, borderRadius: 28,
    backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.primary + "33",
    alignItems: "center", justifyContent: "center",
  },
  glow: { ...StyleSheet.absoluteFillObject, borderRadius: 28, backgroundColor: colors.primary, opacity: 0.07 },
  title: { fontSize: 20, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.3 },
  sub: { fontSize: 14, color: colors.textMuted, textAlign: "center", lineHeight: 22 },
});
}