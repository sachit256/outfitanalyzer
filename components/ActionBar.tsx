import React from "react";
import { View, Text, StyleSheet, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppIcon from "@/components/AppIcon";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";
import { ThemedStatusBarOverride } from "@/components/ThemedStatusBar";

interface ActionBarProps {
  title: string;
  subtitle?: string;
  rightContent?: React.ReactNode;
  /** Tighter vertical spacing (e.g. Wardrobe with filter chips below). */
  dense?: boolean;
}

export default function ActionBar({ title, subtitle, rightContent, dense }: ActionBarProps) {
  const styles = useThemedStyles(createstylesStyles);
  const insets = useSafeAreaInsets();
  // RN SafeAreaView does not inset the top on Android; iOS tabs already sit below the status bar.
  const topPad = Platform.OS === "android" ? Math.max(insets.top, 8) : 0;

  return (
    <View style={[styles.container, dense && styles.containerDense, { paddingTop: topPad }]}>
      <ThemedStatusBarOverride />
      <View style={[styles.accentLine, dense && styles.accentLineDense]} />
      <View style={styles.row}>
        <View style={styles.left}>
          <AppIcon size={32} borderRadius={10} style={styles.logoMark} />
          <View style={styles.textBlock}>
            <Text style={styles.appName}>StyleSense AI</Text>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
        </View>
        {rightContent ? <View style={styles.right}>{rightContent}</View> : null}
      </View>
    </View>
  );
}

function createstylesStyles(colors: AppColors) {
  return StyleSheet.create({
  container: {
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
    paddingBottom: 10,
  },
  containerDense: {
    paddingBottom: 6,
  },
  accentLine: {
    height: 2,
    backgroundColor: colors.primary,
    width: 40,
    marginLeft: 20,
    marginBottom: 10,
    borderRadius: 2,
    opacity: 0.7,
  },
  accentLineDense: {
    marginBottom: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  left: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoMark: {
    borderWidth: 1,
    borderColor: colors.primary + "33",
  },
  textBlock: {
    gap: 1,
  },
  appName: {
    fontSize: 10,
    fontWeight: "700" as const,
    color: colors.primary,
    letterSpacing: 1.2,
    textTransform: "uppercase",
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
    marginLeft: 12,
  },
});
}