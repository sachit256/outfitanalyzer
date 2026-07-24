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
import {
  getGoogleMobileAdsModule,
  isGoogleMobileAdsAvailable,
} from "@/lib/ads/nativeModule";
import { rewardedAdService } from "@/lib/ads/RewardedAdService";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";

interface AdContextValue {
  /** True after Mobile Ads SDK initialize() settles (or skips when unavailable). */
  isInitialized: boolean;
  /** Master switch from config AND native module presence. */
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
 * Safe in Expo Go / simulators without the native AdMob binary — ads simply stay off.
 */
export function AdProvider({ children }: { children: React.ReactNode }) {
  const [isInitialized, setIsInitialized] = useState(false);
  const [nativeReady, setNativeReady] = useState(false);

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
        if (!isGoogleMobileAdsAvailable()) {
          if (__DEV__) {
            console.warn(
              "[AdMob] Native module missing — ads disabled for this build (use a dev client / EAS build for ads).",
            );
          }
          return;
        }

        const mod = getGoogleMobileAdsModule();
        if (!mod?.default) {
          if (__DEV__) {
            console.warn("[AdMob] JS module loaded without default export — ads disabled.");
          }
          return;
        }

        await mod.default().initialize();
        if (!cancelled) setNativeReady(true);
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
    if (!isInitialized || !ADS_ENABLED || !nativeReady) return;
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
  }, [isInitialized, nativeReady]);

  const adsEnabled = ADS_ENABLED && nativeReady;

  return (
    <AdContext.Provider
      value={{
        isInitialized,
        adsEnabled,
        getUnitId: getAdUnitId,
      }}
    >
      {children}
    </AdContext.Provider>
  );
}
