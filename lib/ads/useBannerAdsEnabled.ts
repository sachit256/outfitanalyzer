import { useMemo } from "react";
import { Platform } from "react-native";
import { usePremium } from "@/context/PremiumContext";
import { useAds } from "@/context/AdProvider";
import { isAdFormatEnabled } from "@/lib/ads/monetizationPolicy";

/**
 * Banner ads: free users on native builds only.
 * Premium never sees them. High-engagement surfaces are gated by placement allowlist.
 */
export function useBannerAdsEnabled(): boolean {
  const { isPremium, loading } = usePremium();
  const { isInitialized, adsEnabled } = useAds();

  return useMemo(() => {
    if (!adsEnabled || !isAdFormatEnabled("banner")) return false;
    if (Platform.OS !== "ios" && Platform.OS !== "android") return false;
    if (loading || isPremium) return false;
    if (!isInitialized) return false;
    return true;
  }, [adsEnabled, isInitialized, isPremium, loading]);
}
