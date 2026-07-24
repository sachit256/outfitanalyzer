/**
 * Centralized AdMob configuration for StyleSense AI.
 *
 * - Dev / Expo Go: Google test App + unit IDs
 * - Production release (`!__DEV__` or EXPO_PUBLIC_USE_PRODUCTION_ADS=true):
 *   unit IDs from EXPO_PUBLIC_ADMOB_* env (baked by EAS)
 */

export type AdUnitType =
  | "banner"
  | "interstitial"
  | "rewarded"
  | "rewardedInterstitial"
  | "native"
  | "appOpen";

/** Official Google sample App IDs — safe for development / test builds */
export const ADMOB_TEST_APP_IDS = {
  android: "ca-app-pub-3940256099942544~3347511713",
  ios: "ca-app-pub-3940256099942544~1458002511",
} as const;

/** Official Google test ad unit IDs */
export const ADMOB_TEST_UNIT_IDS: Record<AdUnitType, string> = {
  banner: "ca-app-pub-3940256099942544/6300978111",
  interstitial: "ca-app-pub-3940256099942544/1033173712",
  rewarded: "ca-app-pub-3940256099942544/5224354917",
  rewardedInterstitial: "ca-app-pub-3940256099942544/5354046379",
  native: "ca-app-pub-3940256099942544/2247696110",
  appOpen: "ca-app-pub-3940256099942544/9257395921",
};

/** Production App IDs from environment */
export const ADMOB_PRODUCTION_APP_IDS = {
  android: process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID ?? "",
  ios: process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID ?? "",
} as const;

/** Production unit IDs from environment */
export const ADMOB_PRODUCTION_UNIT_IDS: Record<AdUnitType, string> = {
  banner: process.env.EXPO_PUBLIC_ADMOB_BANNER_UNIT_ID ?? "",
  interstitial: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_UNIT_ID ?? "",
  rewarded: process.env.EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID ?? "",
  rewardedInterstitial:
    process.env.EXPO_PUBLIC_ADMOB_REWARDED_INTERSTITIAL_UNIT_ID ?? "",
  native: process.env.EXPO_PUBLIC_ADMOB_NATIVE_UNIT_ID ?? "",
  appOpen: process.env.EXPO_PUBLIC_ADMOB_APP_OPEN_UNIT_ID ?? "",
};

/**
 * Master switch — when false, no ad format loads or shows
 * (hooks, services, and Banner/Native UI all respect this).
 */
export const ADS_ENABLED = true;

/**
 * Production ads ON for release builds and when EAS sets the explicit flag.
 * Dev clients keep Google test unit IDs (!__DEV__).
 */
export const USE_PRODUCTION_AD_IDS =
  process.env.EXPO_PUBLIC_USE_PRODUCTION_ADS === "true" || !__DEV__;

export function getAdUnitId(type: AdUnitType): string {
  if (USE_PRODUCTION_AD_IDS) {
    const productionId = ADMOB_PRODUCTION_UNIT_IDS[type];
    if (productionId) return productionId;
    // Critical units must be configured for store builds.
    if (type === "banner" || type === "interstitial" || type === "rewarded" || type === "native") {
      console.error(
        `[AdMob] Missing EXPO_PUBLIC_ADMOB_${type.toUpperCase()}_UNIT_ID in production build`,
      );
    }
  }
  return ADMOB_TEST_UNIT_IDS[type];
}

export function getAdmobAppId(platform: "android" | "ios"): string {
  if (USE_PRODUCTION_AD_IDS) {
    const productionId = ADMOB_PRODUCTION_APP_IDS[platform];
    if (productionId) return productionId;
  }
  return ADMOB_TEST_APP_IDS[platform];
}

/** Rewarded-ad preload / retry tuning */
export const REWARDED_AD_CONFIG = {
  /** Max consecutive load failures before cooling down */
  maxLoadRetries: 3,
  /** Base delay (ms) before the first retry; doubles each attempt */
  retryBaseDelayMs: 2_000,
  /** Cap for exponential backoff */
  retryMaxDelayMs: 30_000,
  /** After a cooldown, try loading again automatically */
  cooldownDelayMs: 60_000,
} as const;

/** Interstitial discovery ads (post AI completion only). */
export const INTERSTITIAL_ADS_ENABLED = true;

/** Minimum time between interstitial impressions. */
export const INTERSTITIAL_MIN_INTERVAL_MS = 8 * 60 * 1000;

export const INTERSTITIAL_AD_CONFIG = {
  maxLoadRetries: 3,
  retryBaseDelayMs: 2_000,
  retryMaxDelayMs: 30_000,
  cooldownDelayMs: 60_000,
  /** Let result UI settle before showing so generation never feels interrupted */
  postCompletionDelayMs: 600,
} as const;

/**
 * Retention-first monetization rules (session budgets, grace, cooldowns).
 * Enforced by {@link ./monetizationPolicy}.
 */
export const MONETIZATION_POLICY = {
  /** Max discovery interstitials per cold-start session */
  sessionInterstitialMax: 2,
  /** After a rewarded completion, mute interstitials this long */
  postRewardedInterstitialCooldownMs: 20 * 60 * 1000,
  /** Skip interstitial on the user's first success for these placements */
  firstRunGracePlacements: [
    "outfit_analysis",
    "ai_image_generation",
    "celebrity_look",
  ] as const,
  /**
   * Banner placements that already run native discovery ads —
   * banners are suppressed there (one ad surface per screen).
   */
  nativeFeedPlacements: ["dna", "wardrobe", "studio"] as const,
  /** Delay AdMob fullscreen preload until after first paint settles */
  fullscreenPreloadDelayMs: 2_500,
} as const;

export type InterstitialPlacement =
  | "ai_image_generation"
  | "ai_video_export"
  | "outfit_analysis"
  | "celebrity_look";

/** Route segments where interstitials must never appear. */
export const INTERSTITIAL_BLOCKED_SEGMENTS = [
  "onboarding",
  "auth",
  "premium",
] as const;

/** Banner ads — low-engagement surfaces only. */
export const BANNER_ADS_ENABLED = true;


/**
 * Explicit allowlist. Anything not listed never shows a banner
 * (Home / Analyze, chat, camera, AI gen, outfit analysis, premium, etc.).
 */
export type BannerPlacement =
  | "profile"
  | "dna"
  | "wardrobe"
  | "studio"
  | "notifications"
  | "notification_settings"
  | "help_faq"
  | "privacy_policy"
  | "terms_of_use";

export const BANNER_ALLOWED_PLACEMENTS: readonly BannerPlacement[] = [
  "profile",
  "dna",
  "wardrobe",
  "studio",
  "notifications",
  "notification_settings",
  "help_faq",
  "privacy_policy",
  "terms_of_use",
] as const;

/**
 * Hard deny for high-engagement / conversion surfaces.
 * Defense in depth alongside the placement allowlist.
 */
export const BANNER_BLOCKED_SEGMENTS = [
  "index", // Home / Analyze
  "auth",
  "onboarding",
  "premium",
  "celebrity",
  "results",
  "enhancements",
  "analyze",
  "hair",
  "hair-color",
  "outfit",
  "facial-report",
  "skin-analysis",
] as const;

