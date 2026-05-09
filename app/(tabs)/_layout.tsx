import { Tabs } from "expo-router";
import React, { useRef } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated, Platform } from "react-native";
import { Sparkles, Fingerprint, Shirt, Crown } from "lucide-react-native";
import colors from "@/constants/colors";
import StyleMuse from "@/components/StyleMuse";

const ND = Platform.OS !== "web";

const TAB_CONFIG = [
  { name: "index",     label: "Analyze",   Icon: Sparkles    },
  { name: "dna",       label: "Style DNA", Icon: Fingerprint },
  { name: "wardrobe",  label: "Wardrobe",  Icon: Shirt       },
  { name: "celebrity", label: "Celebrity", Icon: Crown       },
];

function CustomTabBar({ state, navigation }: any) {
  const scales = useRef(TAB_CONFIG.map(() => new Animated.Value(1))).current;

  const pressIn  = (i: number) =>
    Animated.spring(scales[i], { toValue: 0.82, useNativeDriver: ND, speed: 40, bounciness: 4 }).start();
  const pressOut = (i: number) =>
    Animated.spring(scales[i], { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 10 }).start();

  return (
    <View style={styles.bar}>
      <View style={styles.barInner}>
        {TAB_CONFIG.map((tab, i) => {
          const focused = state.index === i;
          const { Icon } = tab;
          return (
            <TouchableOpacity
              key={tab.name}
              style={styles.tab}
              onPress={() => navigation.navigate(tab.name)}
              onPressIn={() => pressIn(i)}
              onPressOut={() => pressOut(i)}
              activeOpacity={1}
            >
              <Animated.View style={[styles.tabContent, { transform: [{ scale: scales[i] }] }]}>
                {focused && <View style={styles.activeBar} />}
                <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
                  <Icon
                    size={20}
                    color={focused ? colors.primary : colors.textMuted}
                    strokeWidth={focused ? 2 : 1.5}
                  />
                </View>
                <Text style={[styles.label, focused && styles.labelActive]}>
                  {tab.label}
                </Text>
              </Animated.View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function TabLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs tabBar={(props) => <CustomTabBar {...props} />} screenOptions={{ headerShown: false }}>
        <Tabs.Screen name="index"     options={{ title: "Analyze"   }} />
        <Tabs.Screen name="dna"       options={{ title: "Style DNA" }} />
        <Tabs.Screen name="wardrobe"  options={{ title: "Wardrobe"  }} />
        <Tabs.Screen name="celebrity" options={{ title: "Celebrity" }} />
        <Tabs.Screen name="profile"   options={{ href: null }}         />
      </Tabs>
      <StyleMuse />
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
  barInner: {
    flexDirection: "row",
    paddingHorizontal: 8,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 4,
  },
  tabContent: {
    alignItems: "center",
    gap: 3,
    paddingTop: 6,
  },
  activeBar: {
    position: "absolute",
    top: -10,
    width: 20,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
  iconWrap: {
    width: 38,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  iconWrapActive: {
    backgroundColor: colors.primary + "14",
  },
  label: {
    fontSize: 9,
    fontWeight: "600" as const,
    color: colors.textMuted,
    letterSpacing: 0.3,
  },
  labelActive: {
    color: colors.primary,
    fontWeight: "700" as const,
  },
});
