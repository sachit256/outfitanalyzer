import React, { useRef } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated, Platform } from "react-native";
import { useRouter, usePathname } from "expo-router";
import { Sparkles, Fingerprint, Shirt } from "lucide-react-native";
import colors from "@/constants/colors";

const ND = Platform.OS !== "web";

const TABS = [
  { route: "/(tabs)/",        label: "Analyze",   Icon: Sparkles    },
  { route: "/(tabs)/dna",     label: "Style DNA", Icon: Fingerprint },
  { route: "/(tabs)/wardrobe",label: "Wardrobe",  Icon: Shirt       },
];

export default function BottomNav({ activeTab }: { activeTab?: "analyze" | "dna" | "wardrobe" }) {
  const router = useRouter();
  const pathname = usePathname();
  const scales = useRef(TABS.map(() => new Animated.Value(1))).current;

  const pressIn  = (i: number) => Animated.spring(scales[i], { toValue: 0.82, useNativeDriver: ND, speed: 40, bounciness: 4  }).start();
  const pressOut = (i: number) => Animated.spring(scales[i], { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 10 }).start();

  const isFocused = (i: number) => {
    if (activeTab) {
      return (activeTab === "analyze" && i === 0) ||
             (activeTab === "dna"     && i === 1) ||
             (activeTab === "wardrobe"&& i === 2);
    }
    if (i === 0) return pathname === "/" || pathname.includes("/(tabs)") && !pathname.includes("dna") && !pathname.includes("wardrobe");
    if (i === 1) return pathname.includes("dna");
    if (i === 2) return pathname.includes("wardrobe");
    return false;
  };

  return (
    <View style={styles.bar}>
      <View style={styles.barInner}>
        {TABS.map((tab, i) => {
          const focused = isFocused(i);
          const { Icon } = tab;
          return (
            <TouchableOpacity
              key={tab.route}
              style={styles.tab}
              onPress={() => router.push(tab.route as any)}
              onPressIn={() => pressIn(i)}
              onPressOut={() => pressOut(i)}
              activeOpacity={1}
            >
              <Animated.View style={[styles.tabContent, { transform: [{ scale: scales[i] }] }]}>
                {focused && <View style={styles.activeBar} />}
                <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
                  <Icon size={22} color={focused ? colors.primary : colors.textMuted} strokeWidth={focused ? 2 : 1.5} />
                </View>
                <Text style={[styles.label, focused && styles.labelActive]}>{tab.label}</Text>
              </Animated.View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: "#0C0C0C",
    borderTopWidth: 1,
    borderTopColor: colors.separator,
    paddingBottom: Platform.OS === "ios" ? 20 : 6,
    paddingTop: 4,
  },
  barInner: { flexDirection: "row", paddingHorizontal: 8 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 4 },
  tabContent: { alignItems: "center", gap: 4, paddingTop: 6 },
  activeBar: {
    position: "absolute", top: -10,
    width: 28, height: 2.5, borderRadius: 2,
    backgroundColor: colors.primary,
  },
  iconWrap: {
    width: 42, height: 34, alignItems: "center",
    justifyContent: "center", borderRadius: 10,
  },
  iconWrapActive: { backgroundColor: colors.primary + "14" },
  label: { fontSize: 10, fontWeight: "600" as const, color: colors.textMuted, letterSpacing: 0.3 },
  labelActive: { color: colors.primary, fontWeight: "700" as const },
});
