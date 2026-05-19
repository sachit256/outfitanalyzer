import React from "react";
import { View, Text, StyleSheet, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Sparkles } from "lucide-react-native";
import colors from "@/constants/colors";

interface ActionBarProps {
  title: string;
  subtitle?: string;
  rightContent?: React.ReactNode;
  /** Tighter vertical spacing (e.g. Wardrobe with filter chips below). */
  dense?: boolean;
}

export default function ActionBar({ title, subtitle, rightContent, dense }: ActionBarProps) {
  const insets = useSafeAreaInsets();
  // RN SafeAreaView does not inset the top on Android; iOS tabs already sit below the status bar.
  const topPad = Platform.OS === "android" ? Math.max(insets.top, 8) : 0;

  return (
    <View style={[styles.container, dense && styles.containerDense, { paddingTop: topPad }]}>
      <View style={[styles.accentLine, dense && styles.accentLineDense]} />
      <View style={styles.row}>
        <View style={styles.left}>
          <View style={styles.logoMark}>
            <Sparkles size={13} color={colors.primary} strokeWidth={2} />
          </View>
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

const styles = StyleSheet.create({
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
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.primary + "18",
    borderWidth: 1,
    borderColor: colors.primary + "33",
    alignItems: "center",
    justifyContent: "center",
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
