import React from "react";
import { Platform, StatusBar as RNStatusBar } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useTheme } from "@/context/ThemeContext";

/** Global status bar — use once at app root. */
export default function ThemedStatusBar() {
  const { isDark, colors } = useTheme();
  const barStyle = isDark ? "light-content" : "dark-content";

  return (
    <>
      <RNStatusBar
        barStyle={barStyle}
        backgroundColor={colors.bg}
        translucent={Platform.OS === "android"}
      />
      <StatusBar style={isDark ? "light" : "dark"} backgroundColor={colors.bg} />
    </>
  );
}

/** Per-screen override so stack routes win over mounted tab screens. */
export function ThemedStatusBarOverride() {
  const { isDark, colors } = useTheme();
  const barStyle = isDark ? "light-content" : "dark-content";

  return (
    <RNStatusBar
      barStyle={barStyle}
      backgroundColor={colors.bg}
      translucent={Platform.OS === "android"}
    />
  );
}
