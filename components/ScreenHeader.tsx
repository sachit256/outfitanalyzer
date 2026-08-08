import React from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft } from "lucide-react-native";
import { router } from "expo-router";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";
import { ThemedStatusBarOverride } from "@/components/ThemedStatusBar";

interface ScreenHeaderProps {
  /** Main title shown large under the app label. */
  title: string;
  /** Optional one-line caption shown below the title. */
  subtitle?: string;
  /** Optional small kicker label (defaults to "STYLESENSE AI"). */
  kicker?: string;
  /** Optional right-aligned slot (badge, action). */
  rightContent?: React.ReactNode;
  /** Hide the back button (default false). */
  hideBack?: boolean;
  /** Custom back handler (default: router.back()). */
  onBack?: () => void;
  /** Tighter vertical spacing. */
  dense?: boolean;
}

/**
 * Stack-style screen header. Visually consistent with the Notifications
 * screen and ActionBar — small accent bar, kicker, title, optional subtitle,
 * back button on the left, right slot on the right.
 */
export default function ScreenHeader({
  title,
  subtitle,
  kicker = "STYLESENSE AI",
  rightContent,
  hideBack,
  onBack,
  dense,
}: ScreenHeaderProps) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // Own the status-bar inset so stack screens can use SafeAreaView edges={["bottom"]} only.
  const topPad = Math.max(insets.top, Platform.OS === "android" ? 8 : 0);

  const handleBack = onBack ?? (() => router.back());

  return (
    <View style={[s.container, dense && s.containerDense, { paddingTop: topPad }]}>
      <ThemedStatusBarOverride />
      <View style={[s.accent, dense && s.accentDense]} />
      <View style={s.row}>
        {!hideBack ? (
          <TouchableOpacity
            style={s.backBtn}
            onPress={handleBack}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <ArrowLeft size={18} color={colors.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
        ) : null}
        <View style={s.textBlock}>
          <Text style={s.kicker} numberOfLines={1}>{kicker}</Text>
          <Text style={s.title} numberOfLines={1}>{title}</Text>
          {subtitle ? (
            <Text style={s.subtitle} numberOfLines={1}>{subtitle}</Text>
          ) : null}
        </View>
        {rightContent ? <View style={s.right}>{rightContent}</View> : null}
      </View>
    </View>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: {
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
    paddingBottom: 10,
  },
  containerDense: { paddingBottom: 6 },
  accent: {
    height: 2,
    width: 40,
    backgroundColor: colors.primary,
    marginLeft: 20,
    marginBottom: 10,
    borderRadius: 2,
    opacity: 0.7,
  },
  accentDense: { marginBottom: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 12,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  textBlock: { flex: 1, gap: 1, minWidth: 0 },
  kicker: {
    fontSize: 10,
    fontWeight: "700" as const,
    color: colors.primary,
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 18,
    fontWeight: "800" as const,
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 1,
  },
  right: {
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
});
}