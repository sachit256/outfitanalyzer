import { Tabs } from "expo-router";
import React, { useRef } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Sparkles, Fingerprint, Shirt, Crown, Wand2 } from "lucide-react-native";
import colors from "@/constants/colors";
import StyleMuse, { StyleMuseRef } from "@/components/StyleMuse";

const ND = Platform.OS !== "web";

const LEFT_TABS  = [
  { name: "index",     label: "Analyze",  Icon: Sparkles,    idx: 0 },
  { name: "dna",       label: "DNA",      Icon: Fingerprint, idx: 1 },
];
const RIGHT_TABS = [
  { name: "wardrobe",  label: "Wardrobe",  Icon: Shirt,  idx: 2 },
  { name: "celebrity", label: "Celebrity", Icon: Crown,  idx: 3 },
];
const TAB_ORDER = ["index", "dna", "wardrobe", "celebrity"];

const BTN_SZ = 58;

// Muse button bottom edge sits inside the bar, top protrudes ~25px above bar (before system inset)
const MUSE_WRAP_BOTTOM_BASE = Platform.OS === "ios" ? 30 : 16;

function CustomTabBar({ state, navigation }: any) {
  const insets = useSafeAreaInsets();
  const focused = (name: string) => TAB_ORDER[state.index] === name;

  const Tab = ({ name, label, Icon }: typeof LEFT_TABS[0]) => {
    const active = focused(name);
    return (
      <TouchableOpacity
        style={tb.tab}
        onPress={() => navigation.navigate(name)}
        activeOpacity={0.7}
      >
        <View style={[tb.iconBox, active && tb.iconBoxActive]}>
          <Icon size={20} color={active ? colors.primary : colors.textMuted} strokeWidth={active ? 2 : 1.5} />
        </View>
        <Text style={[tb.label, active && tb.labelActive]}>{label}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[tb.bar, { paddingBottom: Math.max(insets.bottom, Platform.OS === "ios" ? 20 : 10) }]}>
      {LEFT_TABS.map(t  => <Tab key={t.name} {...t} />)}
      <View style={tb.centerGap} />
      {RIGHT_TABS.map(t => <Tab key={t.name} {...t} />)}
    </View>
  );
}

export default function TabLayout() {
  const museRef = useRef<StyleMuseRef>(null);
  const openMuse = () => museRef.current?.open();
  const insets = useSafeAreaInsets();
  const museBottom = MUSE_WRAP_BOTTOM_BASE + insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Tabs
        tabBar={(props) => <CustomTabBar {...props} />}
        screenOptions={{ headerShown: false }}
      >
        <Tabs.Screen name="index"     options={{ title: "Analyze"   }} />
        <Tabs.Screen name="dna"       options={{ title: "Style DNA" }} />
        <Tabs.Screen name="wardrobe"  options={{ title: "Wardrobe"  }} />
        <Tabs.Screen name="celebrity" options={{ title: "Celebrity" }} />
        <Tabs.Screen name="profile"   options={{ href: null }}         />
      </Tabs>

      {/* Muse button — rendered at root level so it's never clipped */}
      <View style={[ms.wrap, { bottom: museBottom }]}>
        <TouchableOpacity style={ms.btn} onPress={openMuse} activeOpacity={0.85}>
          <Wand2 size={22} color={colors.bg} strokeWidth={2.2} />
        </TouchableOpacity>
        <Text style={ms.label}>MUSE</Text>
      </View>

      <StyleMuse ref={museRef} />
    </View>
  );
}

// ── Muse button (root-level) ─────────────────────────────────────────────────

const ms = StyleSheet.create({
  wrap: {
    position: "absolute",
    bottom: MUSE_WRAP_BOTTOM_BASE,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 100,
    pointerEvents: "box-none",
  },
  btn: {
    width: BTN_SZ,
    height: BTN_SZ,
    borderRadius: BTN_SZ / 2,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    elevation: 14,
    borderWidth: 3,
    borderColor: "#0C0C0C",
  },
  label: {
    marginTop: 3,
    fontSize: 8,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 2,
  },
});

// ── Tab bar ──────────────────────────────────────────────────────────────────

const tb = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#0C0C0C",
    borderTopWidth: 1,
    borderTopColor: colors.separator,
    paddingTop: 8,
    paddingHorizontal: 6,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    gap: 3,
  },
  centerGap: {
    width: BTN_SZ + 16,
  },
  iconBox: {
    width: 38,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  iconBoxActive: {
    backgroundColor: colors.primary + "14",
  },
  label: {
    fontSize: 9,
    fontWeight: "600",
    color: colors.textMuted,
    letterSpacing: 0.3,
  },
  labelActive: {
    color: colors.primary,
    fontWeight: "700",
  },
});
