import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ADS_ENABLED,
  BANNER_ADS_ENABLED,
  INTERSTITIAL_ADS_ENABLED,
  MONETIZATION_POLICY,
  type InterstitialPlacement,
} from "@/lib/ads/config";
import { NATIVE_ADS_ENABLED } from "@/lib/ads/nativeAds";

export type AdFormat = "banner" | "native" | "interstitial" | "rewarded";

export type InterstitialPolicyResult =
  | { allow: true }
  | {
      allow: false;
      reason:
        | "disabled"
        | "session_budget"
        | "post_rewarded_cooldown"
        | "first_run_grace";
    };

const GRACE_KEY_PREFIX = "monetization_grace_v1:";
const SESSION_ID = `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/** In-memory session counters — reset on cold start. */
let sessionInterstitialsShown = 0;
let lastRewardedCompletedAt = 0;

function graceKey(placement: InterstitialPlacement): string {
  return `${GRACE_KEY_PREFIX}${placement}`;
}

/** Master × format — single decision point for all ad surfaces. */
export function isAdFormatEnabled(format: AdFormat): boolean {
  if (!ADS_ENABLED) return false;
  switch (format) {
    case "banner":
      return BANNER_ADS_ENABLED;
    case "native":
      return NATIVE_ADS_ENABLED;
    case "interstitial":
      return INTERSTITIAL_ADS_ENABLED;
    case "rewarded":
      return true; // credits refill — always allowed when master on
    default:
      return false;
  }
}

/**
 * Screens that already show native discovery ads should not also show banners.
 * Profile / notifications / docs stay banner-only.
 */
export function screenUsesNativeAds(
  placement: string,
): boolean {
  return (MONETIZATION_POLICY.nativeFeedPlacements as readonly string[]).includes(
    placement,
  );
}

export function getSessionId(): string {
  return SESSION_ID;
}

export function getSessionInterstitialCount(): number {
  return sessionInterstitialsShown;
}

/**
 * Decide whether an interstitial may show for this placement.
 * First-run grace is reserved (and marked consumed) here so callers
 * only skip once per placement lifetime.
 */
export async function evaluateInterstitialPolicy(
  placement: InterstitialPlacement,
): Promise<InterstitialPolicyResult> {
  if (!isAdFormatEnabled("interstitial")) {
    return { allow: false, reason: "disabled" };
  }

  if (
    (MONETIZATION_POLICY.firstRunGracePlacements as readonly string[]).includes(
      placement,
    )
  ) {
    const consumed = await isFirstRunGraceConsumed(placement);
    if (!consumed) {
      await markFirstRunGraceConsumed(placement);
      return { allow: false, reason: "first_run_grace" };
    }
  }

  if (sessionInterstitialsShown >= MONETIZATION_POLICY.sessionInterstitialMax) {
    return { allow: false, reason: "session_budget" };
  }

  if (
    lastRewardedCompletedAt > 0 &&
    Date.now() - lastRewardedCompletedAt <
      MONETIZATION_POLICY.postRewardedInterstitialCooldownMs
  ) {
    return { allow: false, reason: "post_rewarded_cooldown" };
  }

  return { allow: true };
}

export function recordInterstitialShown(): void {
  sessionInterstitialsShown += 1;
}

/**
 * Rewarded does not burn session interstitial budget (user opted in),
 * but it mutes upcoming interstitials so we never stack full-screens.
 */
export function recordRewardedCompleted(): void {
  lastRewardedCompletedAt = Date.now();
}

async function isFirstRunGraceConsumed(
  placement: InterstitialPlacement,
): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(graceKey(placement))) === "1";
  } catch {
    return true; // fail closed — don't spam if storage broken
  }
}

async function markFirstRunGraceConsumed(
  placement: InterstitialPlacement,
): Promise<void> {
  try {
    await AsyncStorage.setItem(graceKey(placement), "1");
  } catch {
    // non-fatal
  }
}
