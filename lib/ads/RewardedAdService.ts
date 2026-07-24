import { Platform } from "react-native";
import { getAdUnitId, REWARDED_AD_CONFIG } from "@/lib/ads/config";
import { isAdFormatEnabled } from "@/lib/ads/monetizationPolicy";
import { getGoogleMobileAdsModule } from "@/lib/ads/nativeModule";
import type {
  RewardedAdListener,
  RewardedAdReward,
  RewardedAdRewardListener,
  RewardedAdSnapshot,
  RewardedAdStatus,
  ShowRewardedResult,
} from "@/lib/ads/types";

export type RewardedSsvOptions = {
  userId: string;
  /** Backend claim UUID — sent as AdMob custom_data */
  customData: string;
};

type NativeRewardedAd = {
  load: () => void;
  show: () => Promise<void>;
  addAdEventListener: (
    type: string,
    listener: (payload?: unknown) => void,
  ) => () => void;
};

type NativeAdsModule = {
  RewardedAd: {
    createForAdRequest: (
      unitId: string,
      options?: Record<string, unknown>,
    ) => NativeRewardedAd;
  };
  RewardedAdEventType: {
    LOADED: string;
    EARNED_REWARD: string;
  };
  AdEventType: {
    ERROR: string;
    OPENED: string;
    CLOSED: string;
  };
};

/**
 * Singleton service that owns the rewarded-ad lifecycle:
 * preload → ready → show → reward/dismiss → preload again.
 *
 * Does not grant credits or touch product logic — callers decide
 * what to do with a successful ShowRewardedResult.
 */
class RewardedAdService {
  private ad: NativeRewardedAd | null = null;
  private unsubscribers: Array<() => void> = [];
  private status: RewardedAdStatus = "idle";
  private error: string | null = null;
  private lastReward: RewardedAdReward | null = null;
  private started = false;
  private loadRetryCount = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private showToken = 0;
  private rewardTokenDelivered: number | null = null;
  private pendingShow:
    | {
        token: number;
        resolve: (result: ShowRewardedResult) => void;
      }
    | null = null;
  private loadWaiters: Array<{
    resolve: (ok: boolean) => void;
    reject: (err: Error) => void;
  }> = [];
  private snapshotListeners = new Set<RewardedAdListener>();
  private rewardListeners = new Set<RewardedAdRewardListener>();
  private pendingSsv: RewardedSsvOptions | null = null;

  start(): void {
    if (this.started) return;
    if (Platform.OS !== "ios" && Platform.OS !== "android") {
      this.setStatus("idle");
      return;
    }
    if (!isAdFormatEnabled("rewarded")) {
      this.setStatus("idle");
      return;
    }
    this.started = true;
    this.preload();
  }

  stop(): void {
    this.started = false;
    this.clearRetryTimer();
    this.rejectLoadWaiters(new Error("Rewarded ad service stopped"));
    this.detachListeners();
    this.ad = null;
    this.pendingSsv = null;
    if (this.pendingShow) {
      this.pendingShow.resolve({
        status: "error",
        error: "Rewarded ad service stopped",
      });
      this.pendingShow = null;
    }
    this.setStatus("idle");
  }

  getSnapshot(): RewardedAdSnapshot {
    return {
      status: this.status,
      isReady: this.status === "ready",
      isLoading: this.status === "loading",
      isShowing: this.status === "showing",
      error: this.error,
      lastReward: this.lastReward,
    };
  }

  subscribe(listener: RewardedAdListener): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  onReward(listener: RewardedAdRewardListener): () => void {
    this.rewardListeners.add(listener);
    return () => {
      this.rewardListeners.delete(listener);
    };
  }

  isReady(): boolean {
    return this.status === "ready";
  }

  preload(ssv?: RewardedSsvOptions | null): void {
    if (!this.started) return;
    if (Platform.OS !== "ios" && Platform.OS !== "android") return;
    if (
      !ssv &&
      (this.status === "loading" ||
        this.status === "ready" ||
        this.status === "showing")
    ) {
      return;
    }

    const mod = this.getNativeModule();
    if (!mod) {
      this.error = "AdMob native module unavailable";
      this.setStatus("error");
      this.rejectLoadWaiters(new Error(this.error));
      this.scheduleRetry(true);
      return;
    }

    this.clearRetryTimer();
    this.detachListeners();
    this.error = null;
    this.pendingSsv = ssv ?? null;
    this.setStatus("loading");

    try {
      const unitId = getAdUnitId("rewarded");
      const requestOptions: Record<string, unknown> = {
        requestNonPersonalizedAdsOnly: false,
      };
      if (ssv?.userId && ssv?.customData) {
        requestOptions.serverSideVerificationOptions = {
          userId: ssv.userId,
          customData: ssv.customData,
        };
      }
      this.ad = mod.RewardedAd.createForAdRequest(unitId, requestOptions);
      this.attachListeners(mod);
      this.ad.load();
    } catch (err) {
      this.error = err instanceof Error ? err.message : "Failed to create rewarded ad";
      this.setStatus("error");
      this.rejectLoadWaiters(new Error(this.error));
      this.scheduleRetry();
    }
  }

  /**
   * Load (or reload) a rewarded ad bound to a backend claim via AdMob SSV,
   * then show it. Required for secure credit grants.
   */
  async showForClaim(ssv: RewardedSsvOptions): Promise<ShowRewardedResult> {
    if (!isAdFormatEnabled("rewarded")) {
      return { status: "unavailable", error: "Rewarded ads are disabled" };
    }
    if (this.status === "showing" || this.pendingShow) {
      return { status: "already_showing", error: "A rewarded ad is already showing" };
    }

    this.start();

    try {
      await this.loadWithSsv(ssv, 15_000);
    } catch (err) {
      return {
        status: "unavailable",
        error: err instanceof Error ? err.message : "Rewarded ad failed to load",
      };
    }

    return this.show();
  }

  async show(): Promise<ShowRewardedResult> {
    if (!isAdFormatEnabled("rewarded")) {
      return { status: "unavailable", error: "Rewarded ads are disabled" };
    }
    if (this.status === "showing" || this.pendingShow) {
      return { status: "already_showing", error: "A rewarded ad is already showing" };
    }

    if (this.status !== "ready" || !this.ad) {
      if (this.status === "idle" || this.status === "error") {
        this.preload(this.pendingSsv);
      }
      return {
        status: "unavailable",
        error: this.error ?? "Rewarded ad is not ready yet",
      };
    }

    const token = ++this.showToken;
    this.rewardTokenDelivered = null;
    this.lastReward = null;
    this.error = null;
    this.setStatus("showing");

    return new Promise<ShowRewardedResult>((resolve) => {
      this.pendingShow = { token, resolve };
      this.ad!.show().catch((err: unknown) => {
        if (this.pendingShow?.token !== token) return;
        this.pendingShow = null;
        this.error = err instanceof Error ? err.message : "Failed to show rewarded ad";
        this.setStatus("error");
        resolve({ status: "error", error: this.error });
        this.scheduleRetry();
      });
    });
  }

  private loadWithSsv(ssv: RewardedSsvOptions, timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("Timed out loading rewarded ad"));
      }, timeoutMs);

      const waiter = {
        resolve: (ok: boolean) => {
          cleanup();
          if (ok) resolve();
          else reject(new Error(this.error ?? "Rewarded ad failed to load"));
        },
        reject: (err: Error) => {
          cleanup();
          reject(err);
        },
      };

      const cleanup = () => {
        clearTimeout(timer);
        this.loadWaiters = this.loadWaiters.filter((w) => w !== waiter);
      };

      this.loadWaiters.push(waiter);
      this.preload(ssv);
    });
  }

  private resolveLoadWaiters(ok: boolean): void {
    const waiters = this.loadWaiters.splice(0);
    for (const w of waiters) w.resolve(ok);
  }

  private rejectLoadWaiters(err: Error): void {
    const waiters = this.loadWaiters.splice(0);
    for (const w of waiters) w.reject(err);
  }

  private attachListeners(mod: NativeAdsModule): void {
    if (!this.ad) return;

    this.unsubscribers.push(
      this.ad.addAdEventListener(mod.RewardedAdEventType.LOADED, () => {
        this.loadRetryCount = 0;
        this.error = null;
        this.setStatus("ready");
        this.resolveLoadWaiters(true);
      }),
    );

    this.unsubscribers.push(
      this.ad.addAdEventListener(mod.AdEventType.ERROR, (payload) => {
        const message =
          payload instanceof Error
            ? payload.message
            : typeof payload === "object" &&
                payload &&
                "message" in payload &&
                typeof (payload as { message: unknown }).message === "string"
              ? (payload as { message: string }).message
              : "Rewarded ad failed to load";

        if (this.status === "showing" && this.pendingShow) {
          const pending = this.pendingShow;
          this.pendingShow = null;
          this.error = message;
          this.setStatus("error");
          pending.resolve({ status: "error", error: message });
          this.scheduleRetry();
          return;
        }

        this.error = message;
        this.setStatus("error");
        this.resolveLoadWaiters(false);
        this.scheduleRetry();
      }),
    );

    this.unsubscribers.push(
      this.ad.addAdEventListener(mod.RewardedAdEventType.EARNED_REWARD, (payload) => {
        this.handleEarnedReward(payload);
      }),
    );

    this.unsubscribers.push(
      this.ad.addAdEventListener(mod.AdEventType.CLOSED, () => {
        this.handleClosed();
      }),
    );
  }

  /**
   * Only the first EARNED_REWARD for a given show token is accepted.
   * Prevents duplicate credit/reward side effects if the SDK double-fires.
   */
  private handleEarnedReward(payload: unknown): void {
    const token = this.pendingShow?.token ?? this.showToken;
    if (this.rewardTokenDelivered === token) {
      return;
    }

    const reward = this.normalizeReward(payload);
    if (!reward) return;

    this.rewardTokenDelivered = token;
    this.lastReward = reward;

    for (const listener of this.rewardListeners) {
      try {
        listener(reward);
      } catch (err) {
        if (__DEV__) {
          console.warn("[RewardedAd] reward listener error:", err);
        }
      }
    }

    this.emitSnapshot();
  }

  private handleClosed(): void {
    const pending = this.pendingShow;
    this.pendingShow = null;
    this.pendingSsv = null;

    if (pending) {
      if (
        this.rewardTokenDelivered === pending.token &&
        this.lastReward
      ) {
        pending.resolve({ status: "rewarded", reward: this.lastReward });
      } else {
        pending.resolve({ status: "dismissed" });
      }
    }

    // Ad instance is consumed after close — load the next one (no SSV until next claim).
    this.ad = null;
    this.detachListeners();
    this.setStatus("idle");
    this.preload();
  }

  private normalizeReward(payload: unknown): RewardedAdReward | null {
    if (!payload || typeof payload !== "object") return null;
    const { type, amount } = payload as { type?: unknown; amount?: unknown };
    if (typeof type !== "string" || typeof amount !== "number") return null;
    return { type, amount };
  }

  private scheduleRetry(forceCooldown = false): void {
    if (!this.started) return;
    this.clearRetryTimer();

    this.loadRetryCount += 1;
    const useCooldown =
      forceCooldown || this.loadRetryCount > REWARDED_AD_CONFIG.maxLoadRetries;

    const delay = useCooldown
      ? REWARDED_AD_CONFIG.cooldownDelayMs
      : Math.min(
          REWARDED_AD_CONFIG.retryBaseDelayMs *
            2 ** Math.max(0, this.loadRetryCount - 1),
          REWARDED_AD_CONFIG.retryMaxDelayMs,
        );

    if (useCooldown) {
      this.loadRetryCount = 0;
    }

    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.started) return;
      if (this.status === "ready" || this.status === "showing" || this.status === "loading") {
        return;
      }
      this.setStatus("idle");
      this.preload(this.pendingSsv);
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

  private setStatus(status: RewardedAdStatus): void {
    this.status = status;
    this.emitSnapshot();
  }

  private emitSnapshot(): void {
    const snapshot = this.getSnapshot();
    for (const listener of this.snapshotListeners) {
      try {
        listener(snapshot);
      } catch (err) {
        if (__DEV__) {
          console.warn("[RewardedAd] snapshot listener error:", err);
        }
      }
    }
  }

  private getNativeModule(): NativeAdsModule | null {
    return getGoogleMobileAdsModule() as NativeAdsModule | null;
  }
}

export const rewardedAdService = new RewardedAdService();
