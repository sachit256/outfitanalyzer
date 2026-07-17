import { useMemo } from "react";
import { Platform } from "react-native";
import { usePremium } from "@/context/PremiumContext";
import { useAds } from "@/context/AdProvider";
import { isAdFormatEnabled } from "@/lib/ads/monetizationPolicy";

/**
 * Native discovery ads: on for free users on native builds only.
 * Premium never sees them.
 */
export function useNativeAdsEnabled(): boolean {
  const { isPremium, loading } = usePremium();
  const { isInitialized, adsEnabled } = useAds();

  return useMemo(() => {
    if (!adsEnabled || !isAdFormatEnabled("native")) return false;
    if (Platform.OS !== "ios" && Platform.OS !== "android") return false;
    if (loading || isPremium) return false;
    if (!isInitialized) return false;
    return true;
  }, [adsEnabled, isInitialized, isPremium, loading]);
}
