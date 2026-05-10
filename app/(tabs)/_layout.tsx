import { Tabs } from "expo-router";
import React, { useRef } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, Platform,
} from "react-native";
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

function CustomTabBar({ state, navigation, onMusePress }: any) {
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
    <View style={tb.wrapper}>
      {/* Muse raised button — positioned above the bar */}
      <View style={tb.museRaisedWrap} pointerEvents="box-none">
        <TouchableOpacity style={tb.museBtn} onPress={onMusePress} activeOpacity={0.85}>
          <Wand2 size={22} color={colors.bg} strokeWidth={2.2} />
        </TouchableOpacity>
        <Text style={tb.museLabel}>MUSE</Text>
      </View>

      {/* The actual bar */}
      <View style={tb.bar}>
        {LEFT_TABS.map(t => <Tab key={t.name} {...t} />)}

        {/* Center spacer for Muse button gap */}
        <View style={tb.centerGap} />

        {RIGHT_TABS.map(t => <Tab key={t.name} {...t} />)}
      </View>
    </View>
  );
}

export default function TabLayout() {
  const museRef = useRef<StyleMuseRef>(null);
  const openMuse = () => museRef.current?.open();

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <CustomTabBar {...props} onMusePress={openMuse} />}
        screenOptions={{ headerShown: false }}
      >
        <Tabs.Screen name="index"     options={{ title: "Analyze"   }} />
        <Tabs.Screen name="dna"       options={{ title: "Style DNA" }} />
        <Tabs.Screen name="wardrobe"  options={{ title: "Wardrobe"  }} />
        <Tabs.Screen name="celebrity" options={{ title: "Celebrity" }} />
        <Tabs.Screen name="profile"   options={{ href: null }}         />
      </Tabs>
      <StyleMuse ref={museRef} />
    </View>
  );
}

const BAR_H  = Platform.OS === "ios" ? 78 : 64;
const BTN_SZ = 58;
const LIFT   = 26;

const tb = StyleSheet.create({
  wrapper: {
    position: "relative",
    backgroundColor: "transparent",
    height: BAR_H + LIFT,
  },
  museRaisedWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 10,
  },
  museBtn: {
    width: BTN_SZ,
    height: BTN_SZ,
    borderRadius: BTN_SZ / 2,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.6,
    shadowRadius: 14,
    elevation: 12,
    borderWidth: 3,
    borderColor: "#0C0C0C",
  },
  museLabel: {
    marginTop: 3,
    fontSize: 8,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 2,
  },
  bar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: BAR_H,
    backgroundColor: "#0C0C0C",
    borderTopWidth: 1,
    borderTopColor: colors.separator,
    flexDirection: "row",
    alignItems: "flex-start",
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 20 : 6,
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
