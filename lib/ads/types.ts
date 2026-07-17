/**
 * Shared AdMob / rewarded-ad types used by the service and hooks.
 */

export type RewardedAdStatus =
  | "idle"
  | "loading"
  | "ready"
  | "showing"
  | "error";

export interface RewardedAdReward {
  type: string;
  amount: number;
}

export interface RewardedAdSnapshot {
  status: RewardedAdStatus;
  isReady: boolean;
  isLoading: boolean;
  isShowing: boolean;
  error: string | null;
  lastReward: RewardedAdReward | null;
}

export type ShowRewardedResult =
  | {
      status: "rewarded";
      reward: RewardedAdReward;
    }
  | {
      status: "dismissed";
      reward?: undefined;
    }
  | {
      status: "unavailable" | "error" | "already_showing";
      error: string;
      reward?: undefined;
    };

export type RewardedAdListener = (snapshot: RewardedAdSnapshot) => void;
export type RewardedAdRewardListener = (reward: RewardedAdReward) => void;
