import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from "react-native";
import { Crown } from "lucide-react-native";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

type Props = {
  title?: string;
  subtitle?: string;
  onUnlock: () => void;
};

export default function PremiumLockedScreen({
  title = "Premium Feature",
  subtitle = "Subscribe to StyleSense Premium to unlock this tool.",
  onUnlock,
}: Props) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  return (
    <View style={s.center}>
      <View style={s.lockIconWrap}>
        <Crown size={36} color={colors.primary} strokeWidth={1.5} />
      </View>
      <Text style={s.lockTitle}>{title}</Text>
      <Text style={s.lockSub}>{subtitle}</Text>
      <TouchableOpacity style={s.unlockBtn} onPress={onUnlock} activeOpacity={0.85}>
        <Crown size={16} color={colors.onPrimary} strokeWidth={2} />
        <Text style={s.unlockBtnTxt}>Unlock Premium</Text>
      </TouchableOpacity>
    </View>
  );
}

export function PremiumLoadingScreen() {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  return (
    <View style={s.center}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, gap: 14 },
  lockIconWrap: {
    width: 80, height: 80, borderRadius: 24,
    backgroundColor: colors.primary + "15",
    borderWidth: 1, borderColor: colors.primary + "40",
    alignItems: "center", justifyContent: "center",
  },
  lockTitle: { fontSize: 20, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center" },
  lockSub: { fontSize: 14, color: colors.textMuted, textAlign: "center", lineHeight: 20 },
  unlockBtn: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: colors.primary, borderRadius: 14,
    paddingHorizontal: 22, paddingVertical: 14, marginTop: 8,
  },
  unlockBtnTxt: { fontSize: 15, fontWeight: "800" as const, color: colors.onPrimary },
});
}