import AsyncStorage from "@react-native-async-storage/async-storage";
import { InteractionManager, Platform } from "react-native";
import {
  getAdUnitId,
  INTERSTITIAL_AD_CONFIG,
  INTERSTITIAL_MIN_INTERVAL_MS,
  type InterstitialPlacement,
} from "@/lib/ads/config";
import {
  evaluateInterstitialPolicy,
  isAdFormatEnabled,
  recordInterstitialShown,
} from "@/lib/ads/monetizationPolicy";
import { getGoogleMobileAdsModule } from "@/lib/ads/nativeModule";

type NativeInterstitialAd = {
  load: () => void;
  show: () => Promise<void>;
  addAdEventListener: (
    type: string,
    listener: (payload?: unknown) => void,
  ) => () => void;
};

type NativeAdsModule = {
  InterstitialAd: {
    createForAdRequest: (
      unitId: string,
      options?: Record<string, unknown>,
    ) => NativeInterstitialAd;
  };
  AdEventType: {
    LOADED: string;
    ERROR: string;
    OPENED: string;
    CLOSED: string;
  };
};

export type InterstitialShowResult =
  | "shown"
  | "skipped_premium"
  | "skipped_frequency"
  | "skipped_blocked"
  | "skipped_generating"
  | "skipped_disabled"
  | "skipped_session_budget"
  | "skipped_post_rewarded"
  | "skipped_first_run"
  | "unavailable"
  | "error";

export type InterstitialBlockReason =
  | "onboarding"
  | "login"
  | "camera"
  | "checkout"
  | "generation";

const LAST_SHOWN_KEY = "interstitial_last_shown_at_v1";

/**
 * Singleton interstitial controller.
 * Preloads in the background; only shows after allowed AI completions,
 * with an 8-minute frequency cap and hard surface blocks.
 */
class InterstitialAdService {
  private ad: NativeInterstitialAd | null = null;
  private unsubscribers: Array<() => void> = [];
  private started = false;
  private ready = false;
  private showing = false;
  private loadRetryCount = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private blocks = new Set<InterstitialBlockReason>();
  private lastShownAt = 0;
  private lastShownHydrated = false;

  start(): void {
    if (this.started) return;
    if (Platform.OS !== "ios" && Platform.OS !== "android") return;
    if (!isAdFormatEnabled("interstitial")) return;
    this.started = true;
    void this.hydrateLastShown();
    this.preload();
  }

  stop(): void {
    this.started = false;
    this.clearRetryTimer();
    this.detachListeners();
    this.ad = null;
    this.ready = false;
    this.showing = false;
  }

  /** Soft surface locks (camera picker, checkout, onboarding, generation). */
  setBlocked(reason: InterstitialBlockReason, blocked: boolean): void {
    if (blocked) this.blocks.add(reason);
    else this.blocks.delete(reason);
  }

  beginGeneration(): void {
    this.setBlocked("generation", true);
  }

  endGeneration(): void {
    this.setBlocked("generation", false);
  }

  isBlocked(): boolean {
    return this.blocks.size > 0;
  }

  /**
   * Attempt to show an interstitial after an allowed completion.
   * Never throws into product flow — failures are soft-skipped.
   */
  async maybeShow(
    placement: InterstitialPlacement,
    opts?: { isPremium?: boolean },
  ): Promise<InterstitialShowResult> {
    if (!isAdFormatEnabled("interstitial")) return "skipped_disabled";
    if (Platform.OS !== "ios" && Platform.OS !== "android") return "skipped_disabled";
    if (opts?.isPremium) return "skipped_premium";
    if (this.blocks.has("generation")) return "skipped_generating";
    if (this.isBlocked()) return "skipped_blocked";

    const policy = await evaluateInterstitialPolicy(placement);
    if (!policy.allow) {
      switch (policy.reason) {
        case "session_budget":
          return "skipped_session_budget";
        case "post_rewarded_cooldown":
          return "skipped_post_rewarded";
        case "first_run_grace":
          return "skipped_first_run";
        default:
          return "skipped_disabled";
      }
    }

    await this.hydrateLastShown();
    const now = Date.now();
    if (
      this.lastShownAt > 0 &&
      now - this.lastShownAt < INTERSTITIAL_MIN_INTERVAL_MS
    ) {
      return "skipped_frequency";
    }

    // Never interrupt AI — wait for UI to settle after completion.
    await new Promise<void>((resolve) => {
      InteractionManager.runAfterInteractions(() => {
        setTimeout(resolve, INTERSTITIAL_AD_CONFIG.postCompletionDelayMs);
      });
    });

    // Re-check blocks after delay (user may have opened camera/checkout).
    if (this.blocks.has("generation")) return "skipped_generating";
    if (this.isBlocked()) return "skipped_blocked";

    if (!this.started) this.start();
    if (!this.ready || !this.ad) {
      this.preload();
      return "unavailable";
    }
    if (this.showing) return "unavailable";

    this.showing = true;
    try {
      await this.ad.show();
      this.lastShownAt = Date.now();
      recordInterstitialShown();
      await AsyncStorage.setItem(LAST_SHOWN_KEY, String(this.lastShownAt));
      if (__DEV__) {
        console.log(`[Interstitial] shown for ${placement}`);
      }
      return "shown";
    } catch (err) {
      if (__DEV__) {
        console.warn("[Interstitial] show failed:", err);
      }
      this.showing = false;
      this.ready = false;
      this.preload();
      return "error";
    }
  }

  private async hydrateLastShown(): Promise<void> {
    if (this.lastShownHydrated) return;
    this.lastShownHydrated = true;
    try {
      const raw = await AsyncStorage.getItem(LAST_SHOWN_KEY);
      const n = raw ? Number(raw) : 0;
      if (Number.isFinite(n) && n > 0) this.lastShownAt = n;
    } catch {
      // ignore
    }
  }

  private preload(): void {
    if (!this.started) return;
    if (this.ready || this.showing) return;

    const mod = this.getNativeModule();
    if (!mod) return;

    this.clearRetryTimer();
    this.detachListeners();

    try {
      this.ad = mod.InterstitialAd.createForAdRequest(getAdUnitId("interstitial"), {
        requestNonPersonalizedAdsOnly: false,
      });
      this.attachListeners(mod);
      this.ad.load();
    } catch (err) {
      if (__DEV__) console.warn("[Interstitial] create failed:", err);
      this.scheduleRetry();
    }
  }

  private attachListeners(mod: NativeAdsModule): void {
    if (!this.ad) return;

    this.unsubscribers.push(
      this.ad.addAdEventListener(mod.AdEventType.LOADED, () => {
        this.loadRetryCount = 0;
        this.ready = true;
      }),
    );

    this.unsubscribers.push(
      this.ad.addAdEventListener(mod.AdEventType.ERROR, () => {
        this.ready = false;
        this.showing = false;
        this.scheduleRetry();
      }),
    );

    this.unsubscribers.push(
      this.ad.addAdEventListener(mod.AdEventType.CLOSED, () => {
        this.showing = false;
        this.ready = false;
        this.ad = null;
        this.detachListeners();
        this.preload();
      }),
    );
  }

  private scheduleRetry(): void {
    if (!this.started) return;
    this.clearRetryTimer();
    this.loadRetryCount += 1;
    const useCooldown =
      this.loadRetryCount > INTERSTITIAL_AD_CONFIG.maxLoadRetries;
    const delay = useCooldown
      ? INTERSTITIAL_AD_CONFIG.cooldownDelayMs
      : Math.min(
          INTERSTITIAL_AD_CONFIG.retryBaseDelayMs *
            2 ** Math.max(0, this.loadRetryCount - 1),
          INTERSTITIAL_AD_CONFIG.retryMaxDelayMs,
        );
    if (useCooldown) this.loadRetryCount = 0;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.preload();
    }, delay);
  }

  private clearRetryTimer(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private detachListeners(): void {
    for (const unsub of this.unsubscribers) {
      try {
        unsub();
      } catch {
        // ignore
      }
    }
    this.unsubscribers = [];
  }

  private getNativeModule(): NativeAdsModule | null {
    return getGoogleMobileAdsModule() as NativeAdsModule | null;
  }
}

export const interstitialAdService = new InterstitialAdService();
