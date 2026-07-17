import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
import { InteractionManager, Platform } from "react-native";
import {
  ADS_ENABLED,
  getAdUnitId,
  MONETIZATION_POLICY,
  type AdUnitType,
} from "@/lib/ads/config";
import { isAdFormatEnabled } from "@/lib/ads/monetizationPolicy";
import { rewardedAdService } from "@/lib/ads/RewardedAdService";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";

interface AdContextValue {
  /** True after Mobile Ads SDK initialize() settles (or skips on web). */
  isInitialized: boolean;
  /** Master switch from config. */
  adsEnabled: boolean;
  /** Resolve a unit ID (test IDs only until production is enabled). */
  getUnitId: (type: AdUnitType) => string;
}

const AdContext = createContext<AdContextValue>({
  isInitialized: false,
  adsEnabled: ADS_ENABLED,
  getUnitId: getAdUnitId,
});

export function useAds() {
  return useContext(AdContext);
}

/**
 * Initializes the Google Mobile Ads SDK in the background.
 * Defers fullscreen preload so first paint isn't competing with ad network I/O.
 * Never blocks the existing app tree / navigation flow.
 */
export function AdProvider({ children }: { children: React.ReactNode }) {
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    if (!ADS_ENABLED) {
      setIsInitialized(true);
      return;
    }
    if (Platform.OS !== "ios" && Platform.OS !== "android") {
      setIsInitialized(true);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        // Lazy require so web / Expo Go without native module still boot.
        const mobileAds =
          require("react-native-google-mobile-ads").default as {
            (): { initialize: () => Promise<unknown> };
          };
        await mobileAds().initialize();
      } catch (error) {
        // Native module missing (e.g. Expo Go) or init failure — non-fatal.
        if (__DEV__) {
          console.warn("[AdMob] SDK initialize skipped/failed:", error);
        }
      } finally {
        if (!cancelled) setIsInitialized(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isInitialized || !ADS_ENABLED) return;
    if (Platform.OS !== "ios" && Platform.OS !== "android") return;

    let cancelled = false;
    let delayTimer: ReturnType<typeof setTimeout> | null = null;

    const handle = InteractionManager.runAfterInteractions(() => {
      delayTimer = setTimeout(() => {
        if (cancelled) return;
        if (isAdFormatEnabled("rewarded")) rewardedAdService.start();
        if (isAdFormatEnabled("interstitial")) interstitialAdService.start();
      }, MONETIZATION_POLICY.fullscreenPreloadDelayMs);
    });

    return () => {
      cancelled = true;
      handle.cancel?.();
      if (delayTimer) clearTimeout(delayTimer);
      rewardedAdService.stop();
      interstitialAdService.stop();
    };
  }, [isInitialized]);

  return (
    <AdContext.Provider
      value={{
        isInitialized,
        adsEnabled: ADS_ENABLED,
        getUnitId: getAdUnitId,
      }}
    >
      {children}
    </AdContext.Provider>
  );
}
