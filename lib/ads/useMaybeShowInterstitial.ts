import { useCallback } from "react";
import { useSegments } from "expo-router";
import { usePremium } from "@/context/PremiumContext";
import { useAds } from "@/context/AdProvider";
import {
  INTERSTITIAL_BLOCKED_SEGMENTS,
  type InterstitialPlacement,
} from "@/lib/ads/config";
import {
  interstitialAdService,
  type InterstitialShowResult,
} from "@/lib/ads/InterstitialAdService";

function routeIsBlocked(segments: string[]): boolean {
  return segments.some((seg) =>
    (INTERSTITIAL_BLOCKED_SEGMENTS as readonly string[]).includes(seg),
  );
}

/**
 * Safe interstitial trigger for post-AI-completion moments.
 * Premium users and blocked surfaces are skipped automatically.
 */
export function useMaybeShowInterstitial() {
  const { isPremium } = usePremium();
  const { isInitialized, adsEnabled } = useAds();
  const segments = useSegments();

  return useCallback(
    async (placement: InterstitialPlacement): Promise<InterstitialShowResult> => {
      if (!adsEnabled) return "skipped_disabled";
      if (!isInitialized) return "unavailable";
      if (isPremium) return "skipped_premium";
      if (routeIsBlocked(segments.map(String))) return "skipped_blocked";
      return interstitialAdService.maybeShow(placement, { isPremium });
    },
    [adsEnabled, isInitialized, isPremium, segments],
  );
}

/** Mark generation in-flight so interstitials cannot fire mid-request. */
export function useInterstitialGenerationGuard() {
  return {
    begin: () => interstitialAdService.beginGeneration(),
    end: () => interstitialAdService.endGeneration(),
  };
}

/**
 * Call after an AI video export successfully finishes.
 * No in-app video export yet — wire this when that feature ships.
 */
export function useNotifyAiVideoExportComplete() {
  const maybeShow = useMaybeShowInterstitial();
  return useCallback(() => maybeShow("ai_video_export"), [maybeShow]);
}
