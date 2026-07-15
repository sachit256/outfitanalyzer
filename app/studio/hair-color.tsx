import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Crown, Palette } from "lucide-react-native";
import colors from "@/constants/colors";
import { useProfile } from "@/context/ProfileContext";
import { usePremium } from "@/context/PremiumContext";
import ScreenHeader from "@/components/ScreenHeader";
import HairColorCarousel from "@/components/HairColorCarousel";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import { hasUsedFreeTrial, markFreeTrialUsed } from "@/lib/freeTrials";
import {
  HAIR_COLOR_FAMILY_KEY,
  colorsForFamily,
  type HairColorFamily,
} from "@/lib/hairColor";

export default function HairColorScreen() {
  const { referencePhoto } = useProfile();
  const { isPremium } = usePremium();
  const [family, setFamilyState] = useState<HairColorFamily>("natural");
  const [trialUsed, setTrialUsed] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const trialUsedRef = useRef(trialUsed);
  trialUsedRef.current = trialUsed;

  useEffect(() => {
    void AsyncStorage.getItem(HAIR_COLOR_FAMILY_KEY).then((f) => {
      if (f === "natural" || f === "fashion") setFamilyState(f);
    });
    void hasUsedFreeTrial("hair-color").then(setTrialUsed);
  }, []);

  const setFamily = async (f: HairColorFamily) => {
    setFamilyState(f);
    await AsyncStorage.setItem(HAIR_COLOR_FAMILY_KEY, f);
  };

  const guardGenerate = useCallback(async () => {
    if (isPremium) return true;
    if (trialUsedRef.current || (await hasUsedFreeTrial("hair-color"))) {
      setShowPaywall(true);
      return false;
    }
    return true;
  }, [isPremium]);

  const onGenerated = useCallback(() => {
    if (isPremium) return;
    setTrialUsed(true);
    void markFreeTrialUsed("hair-color");
  }, [isPremium]);

  const activeColors = useMemo(() => colorsForFamily(family), [family]);

  return (
    <SafeAreaView style={s.container}>
      <ScreenHeader
        kicker="STUDIO"
        title="Hair Color"
        subtitle="Pick a shade, then tap Try on"
        dense
      />

      {!isPremium && (
        <TouchableOpacity style={s.trialBanner} onPress={() => setShowPaywall(true)} activeOpacity={0.8}>
          <Crown size={13} color={colors.primary} strokeWidth={2} />
          <Text style={s.trialBannerTxt}>
            {trialUsed
              ? "Free try used — go Premium for unlimited shades"
              : "1 free try included · Premium unlocks unlimited"}
          </Text>
        </TouchableOpacity>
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
          />
        )}
      </View>

      <PremiumPaywallModal
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onSuccess={() => setShowPaywall(false)}
      />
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
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: colors.primary + "12",
    borderWidth: 1,
    borderColor: colors.primary + "33",
  },
  trialBannerTxt: { fontSize: 12, fontWeight: "600", color: colors.primary, flex: 1 },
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
