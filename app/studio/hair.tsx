import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Scissors } from "lucide-react-native";
import colors from "@/constants/colors";
import { useProfile } from "@/context/ProfileContext";
import ScreenHeader from "@/components/ScreenHeader";
import HairTryOnCarousel from "@/components/HairTryOnCarousel";
import {
  HAIR_GENDER_KEY,
  stylesForGender,
  type HairGender,
} from "@/lib/hairTryOn";

export default function HairTryOnScreen() {
  const { referencePhoto } = useProfile();
  const [hairGender, setHairGender] = useState<HairGender>("female");

  useEffect(() => {
    void AsyncStorage.getItem(HAIR_GENDER_KEY).then((g) => {
      if (g === "male" || g === "female") setHairGender(g);
    });
  }, []);

  const setGender = async (g: HairGender) => {
    setHairGender(g);
    await AsyncStorage.setItem(HAIR_GENDER_KEY, g);
  };

  const activeStyles = stylesForGender(hairGender);

  return (
    <SafeAreaView style={s.container} edges={["top", "bottom"]}>
      <ScreenHeader
        kicker="STUDIO"
        title="Hair Try-On"
        subtitle="Tap sides or swipe styles below"
        dense
      />

      <View style={s.body}>
        {!referencePhoto ? (
          <View style={s.emptyCard}>
            <Scissors size={28} color={colors.primary} strokeWidth={1.5} />
            <Text style={s.emptyTitle}>Add your AI Reference photo</Text>
            <Text style={s.emptySub}>
              Profile → My Photos → AI Reference
            </Text>
            <TouchableOpacity style={s.emptyBtn} onPress={() => router.push("/(tabs)/profile" as never)}>
              <Text style={s.emptyBtnTxt}>Go to Profile</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <HairTryOnCarousel
            referencePhoto={referencePhoto}
            gender={hairGender}
            styles={activeStyles}
            onGenderChange={setGender}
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
