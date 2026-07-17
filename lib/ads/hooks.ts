import { useCallback, useEffect, useRef, useState } from "react";
import { useAds } from "@/context/AdProvider";
import { rewardedAdService } from "@/lib/ads/RewardedAdService";
import type {
  RewardedAdReward,
  RewardedAdSnapshot,
  ShowRewardedResult,
} from "@/lib/ads/types";

const IDLE_SNAPSHOT: RewardedAdSnapshot = {
  status: "idle",
  isReady: false,
  isLoading: false,
  isShowing: false,
  error: null,
  lastReward: null,
};

/**
 * Subscribe to rewarded-ad lifecycle state and trigger shows.
 * Auto-starts preload once the Mobile Ads SDK is initialized.
 */
export function useRewardedAd() {
  const { isInitialized } = useAds();
  const [snapshot, setSnapshot] = useState<RewardedAdSnapshot>(
    () => rewardedAdService.getSnapshot(),
  );

  useEffect(() => {
    return rewardedAdService.subscribe(setSnapshot);
  }, []);

  useEffect(() => {
    if (!isInitialized) return;
    rewardedAdService.start();
  }, [isInitialized]);

  const show = useCallback((): Promise<ShowRewardedResult> => {
    return rewardedAdService.show();
  }, []);

  const preload = useCallback((): void => {
    rewardedAdService.preload();
  }, []);

  return {
    ...snapshot,
    show,
    preload,
  };
}

/**
 * Boolean convenience hook — true when a rewarded ad can be shown now.
 */
export function useRewardedAdReady(): boolean {
  const { isReady } = useRewardedAd();
  return isReady;
}

/**
 * Fire a callback once per earned reward (deduped inside the service).
 * Does not grant credits — wire that later at the call site.
 */
export function useRewardedAdReward(
  onReward: (reward: RewardedAdReward) => void,
): void {
  const onRewardRef = useRef(onReward);
  onRewardRef.current = onReward;

  useEffect(() => {
    return rewardedAdService.onReward((reward) => {
      onRewardRef.current(reward);
    });
  }, []);
}

/**
 * Imperative helper when you only need to show and await the result.
 * Safe no-op path when ads aren't ready.
 */
export function useShowRewardedAd(): () => Promise<ShowRewardedResult> {
  const { show } = useRewardedAd();
  return show;
}

export { IDLE_SNAPSHOT };
