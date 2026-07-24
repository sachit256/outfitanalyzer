import { NativeModules, Platform, TurboModuleRegistry } from "react-native";

/**
 * Soft-check that AdMob's native TurboModule is linked.
 * Never call require("react-native-google-mobile-ads") before this —
 * that package calls TurboModuleRegistry.getEnforcing at import time and
 * will crash Expo Go / simulators without a custom native build.
 */
export function isGoogleMobileAdsAvailable(): boolean {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return false;

  try {
    const turbo = TurboModuleRegistry.get("RNGoogleMobileAdsModule");
    if (turbo != null) return true;
  } catch {
    // Soft get should not throw; ignore if the API is unavailable.
  }

  return NativeModules.RNGoogleMobileAdsModule != null;
}

type GoogleMobileAdsModule = typeof import("react-native-google-mobile-ads");

let cached: GoogleMobileAdsModule | null | undefined;

/**
 * Lazily load the AdMob JS package only when the native module exists.
 * Returns null (never throws) when ads cannot run in this binary.
 */
export function getGoogleMobileAdsModule(): GoogleMobileAdsModule | null {
  if (cached !== undefined) return cached;

  if (!isGoogleMobileAdsAvailable()) {
    cached = null;
    return null;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require("react-native-google-mobile-ads") as GoogleMobileAdsModule;
    return cached;
  } catch (error) {
    if (__DEV__) {
      console.warn("[AdMob] Failed to load react-native-google-mobile-ads:", error);
    }
    cached = null;
    return null;
  }
}
