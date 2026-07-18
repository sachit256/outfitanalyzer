import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Crown, Palette, Sparkles } from "lucide-react-native";
import colors from "@/constants/colors";
import { useProfile } from "@/context/ProfileContext";
import { useAiCredits } from "@/context/CreditsContext";
import { useMaybeShowInterstitial } from "@/lib/ads/useMaybeShowInterstitial";
import ScreenHeader from "@/components/ScreenHeader";
import HairColorCarousel from "@/components/HairColorCarousel";
import {
  HAIR_COLOR_FAMILY_KEY,
  colorsForFamily,
  type HairColorFamily,
} from "@/lib/hairColor";

export default function HairColorScreen() {
  const { referencePhoto } = useProfile();
  const {
    balance,
    unlimited,
    ensureCreditsForGeneration,
    commitGenerationCredit,
    refundGenerationCredit,
  } = useAiCredits();
  const maybeShowInterstitial = useMaybeShowInterstitial();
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

  const guardGenerate = useCallback(async () => {
    return ensureCreditsForGeneration();
  }, [ensureCreditsForGeneration]);

  const onGenerated = useCallback(() => {
    commitGenerationCredit();
    void maybeShowInterstitial("ai_image_generation");
  }, [commitGenerationCredit, maybeShowInterstitial]);

  const onGenerateFailed = useCallback(() => {
    void refundGenerationCredit();
  }, [refundGenerationCredit]);

  const activeColors = useMemo(() => colorsForFamily(family), [family]);

  return (
    <SafeAreaView style={s.container}>
      <ScreenHeader
        kicker="STUDIO"
        title="Hair Color"
        subtitle="Pick a shade, then tap Try on"
        dense
      />

      {!unlimited && (
        <View style={s.trialBanner}>
          <Sparkles size={13} color={colors.primary} strokeWidth={2} />
          <Text style={s.trialBannerTxt}>
            {balance} AI credit{balance === 1 ? "" : "s"} left today
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/premium" as never)}
            hitSlop={8}
          >
            <Crown size={13} color={colors.primary} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      )}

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
            onBeforeGenerate={guardGenerate}
            onGenerated={onGenerated}
            onGenerateFailed={onGenerateFailed}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1, paddingHorizontal: 16 },
  trialBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 5,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  trialBannerTxt: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "500",
  },
  emptyCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  emptySub: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: "center",
  },
  emptyBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  emptyBtnTxt: {
    color: colors.black,
    fontWeight: "700",
    fontSize: 13,
  },
});
