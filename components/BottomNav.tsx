import React, { useRef } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, Animated, Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter, usePathname } from "expo-router";
import { ScanLine, Fingerprint, Shirt, Crown, MessageCircle } from "lucide-react-native";
import StyleMuse, { StyleMuseRef } from "@/components/StyleMuse";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const ND = Platform.OS !== "web";

const LEFT_TABS = [
  { route: "/(tabs)/",          label: "Analyze",   Icon: ScanLine,    key: "analyze"   },
  { route: "/(tabs)/dna",       label: "DNA",        Icon: Fingerprint, key: "dna"       },
];
const RIGHT_TABS = [
  { route: "/(tabs)/wardrobe",  label: "Wardrobe",  Icon: Shirt,       key: "wardrobe"  },
  { route: "/celebrity",        label: "Celebrity", Icon: Crown,       key: "celebrity" },
];

type TabKey = "analyze" | "dna" | "wardrobe" | "celebrity";

const BTN_SZ = 58;
const MUSE_WRAP_BOTTOM_BASE = Platform.OS === "ios" ? 30 : 16;

export default function BottomNav({ activeTab }: { activeTab?: TabKey }) {
  const styles = useThemedStyles(createstylesStyles);
  const { colors } = useTheme();
  const router   = useRouter();
  const pathname = usePathname();
  const museRef  = useRef<StyleMuseRef>(null);
  const insets   = useSafeAreaInsets();
  const museBottom = MUSE_WRAP_BOTTOM_BASE + insets.bottom;

  const scales = useRef([...LEFT_TABS, ...RIGHT_TABS].map(() => new Animated.Value(1))).current;
  const pressIn  = (i: number) => Animated.spring(scales[i], { toValue: 0.82, useNativeDriver: ND, speed: 40, bounciness: 4  }).start();
  const pressOut = (i: number) => Animated.spring(scales[i], { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 10 }).start();

  const ALL_TABS = [...LEFT_TABS, ...RIGHT_TABS];

  const isFocused = (key: string) => {
    if (activeTab) return key === activeTab;
    const p = pathname;
    if (key === "analyze")   return p === "/" || (p.includes("(tabs)") && !p.includes("dna") && !p.includes("wardrobe") && !p.includes("celebrity"));
    if (key === "dna")       return p.includes("dna");
    if (key === "wardrobe")  return p.includes("wardrobe");
    if (key === "celebrity") return p.includes("celebrity");
    return false;
  };

  const TabBtn = ({ route, label, Icon, key: tKey }: typeof ALL_TABS[0], scaleIdx: number) => {
    const active = isFocused(tKey);
    return (
      <TouchableOpacity
        key={route}
        style={styles.tab}
        onPress={() => router.push(route as any)}
        onPressIn={() => pressIn(scaleIdx)}
        onPressOut={() => pressOut(scaleIdx)}
        activeOpacity={1}
      >
        <Animated.View style={[styles.tabContent, { transform: [{ scale: scales[scaleIdx] }] }]}>
          <View style={[styles.iconBox, active && styles.iconBoxActive]}>
            <Icon size={20} color={active ? colors.primary : colors.textMuted} strokeWidth={active ? 2 : 1.5} />
          </View>
          <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>
        </Animated.View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      {/* Tab bar */}
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, Platform.OS === "ios" ? 20 : 10) }]}>
        {LEFT_TABS.map((t, i)  => TabBtn(t, i))}
        <View style={styles.centerGap} />
        {RIGHT_TABS.map((t, i) => TabBtn(t, i + LEFT_TABS.length))}
      </View>

      {/* Muse floating button — same position as in _layout.tsx */}
      <View style={[styles.museWrap, { bottom: museBottom }]} pointerEvents="box-none">
        <TouchableOpacity style={styles.museBtn} onPress={() => museRef.current?.open()} activeOpacity={0.85}>
          <MessageCircle size={22} color={colors.bg} strokeWidth={2.2} />
        </TouchableOpacity>
        <Text style={styles.museLabel}>MUSE</Text>
      </View>

      <StyleMuse ref={museRef} />
    </View>
  );
}

function createstylesStyles(colors: AppColors) {
  return StyleSheet.create({
  wrapper: {
    position: "relative",
  },
  bar: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: colors.tabBar,
    borderTopWidth: 1,
    borderTopColor: colors.separator,
    paddingTop: 8,
    paddingHorizontal: 6,
  },
  tab:      { flex: 1, alignItems: "center", gap: 3 },
  tabContent: { alignItems: "center", gap: 3 },
  centerGap: { width: BTN_SZ + 16 },
  iconBox: {
    width: 38, height: 30,
    alignItems: "center", justifyContent: "center",
    borderRadius: 10,
  },
  iconBoxActive: { backgroundColor: colors.primary + "14" },
  label:       { fontSize: 9, fontWeight: "600" as const, color: colors.textMuted, letterSpacing: 0.3 },
  labelActive: { color: colors.primary, fontWeight: "700" as const },

  museWrap: {
    position: "absolute",
    bottom: MUSE_WRAP_BOTTOM_BASE,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 100,
  },
  museBtn: {
    width: BTN_SZ,
    height: BTN_SZ,
    borderRadius: BTN_SZ / 2,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    elevation: 14,
    borderWidth: 3,
    borderColor: colors.tabBar,
  },
  museLabel: {
    marginTop: 3,
    fontSize: 8,
    fontWeight: "800" as const,
    color: colors.primary,
    letterSpacing: 2,
  },
});
}