import React, { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Palette } from "lucide-react-native";
import colors from "@/constants/colors";
import { useProfile } from "@/context/ProfileContext";
import ScreenHeader from "@/components/ScreenHeader";
import HairColorCarousel from "@/components/HairColorCarousel";
import {
  HAIR_COLOR_FAMILY_KEY,
  colorsForFamily,
  type HairColorFamily,
} from "@/lib/hairColor";

export default function HairColorScreen() {
  const { referencePhoto } = useProfile();
  const [family, setFamilyState] = useState<HairColorFamily>("natural");

  useEffect(() => {
    void AsyncStorage.getItem(HAIR_COLOR_FAMILY_KEY).then((f) => {
      if (f === "natural" || f === "fashion") setFamilyState(f);
    });
  }, []);

  const setFamily = async (f: HairColorFamily) => {
    setFamilyState(f);
    await AsyncStorage.setItem(HAIR_COLOR_FAMILY_KEY, f);
  };

  const activeColors = useMemo(() => colorsForFamily(family), [family]);

  return (
    <SafeAreaView style={s.container} edges={["top", "bottom"]}>
      <ScreenHeader
        kicker="STUDIO"
        title="Hair Color"
        subtitle="Tap sides or swipe shades below"
        dense
      />

      <View style={s.body}>
        {!referencePhoto ? (
          <View style={s.emptyCard}>
            <Palette size={28} color={colors.primary} strokeWidth={1.5} />
            <Text style={s.emptyTitle}>Add your AI Reference photo</Text>
            <Text style={s.emptySub}>Profile → My Photos → AI Reference</Text>
            <TouchableOpacity style={s.emptyBtn} onPress={() => router.push("/(tabs)/profile" as never)}>
              <Text style={s.emptyBtnTxt}>Go to Profile</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <HairColorCarousel
            referencePhoto={referencePhoto}
            family={family}
            colorList={activeColors}
            onFamilyChange={setFamily}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1, paddingHorizontal: 16, paddingBottom: 8 },
  emptyCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  emptyTitle: { fontSize: 17, fontWeight: "800", color: colors.textPrimary },
  emptySub: { fontSize: 13, color: colors.textMuted, textAlign: "center" },
  emptyBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  emptyBtnTxt: { fontSize: 14, fontWeight: "800", color: colors.bg },
});
