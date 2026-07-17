import { supabase } from "@/supabase";
import {
  applyLocalDailyReset,
  createDefaultCreditsState,
  writeCreditsCache,
  type AiCreditsState,
} from "@/lib/aiCredits";

export type EntitlementSnapshot = {
  isPremium: boolean;
  unlimitedAi: boolean;
  balance: number;
  dailyAllowance: number;
  periodDate: string;
  rewardedGrantedToday: number;
  rewardedRemainingToday: number;
  serverTime: string | null;
};

/**
 * Authoritative entitlement + credits snapshot from Postgres RPCs.
 * Client cache is display-only — never grant premium/credits from local state.
 */
export async function fetchEntitlementSnapshot(
  userId: string,
): Promise<EntitlementSnapshot | null> {
  try {
    const { data, error } = await supabase.rpc("get_entitlement_snapshot");
    if (error) throw error;

    const payload = data as {
      ok?: boolean;
      is_premium?: boolean;
      unlimited_ai?: boolean;
      balance?: number;
      daily_allowance?: number;
      period_date?: string;
      rewarded_granted_today?: number;
      rewarded_remaining_today?: number;
      server_time?: string;
    };

    if (!payload?.ok) return null;

    const credits: AiCreditsState = applyLocalDailyReset({
      balance: payload.balance ?? 0,
      dailyAllowance: payload.daily_allowance ?? 5,
      periodDate: payload.period_date ?? createDefaultCreditsState().periodDate,
      rewardedGrantedToday: payload.rewarded_granted_today ?? 0,
      updatedAt: new Date().toISOString(),
    });
    await writeCreditsCache(userId, credits);

    return {
      isPremium: Boolean(payload.is_premium),
      unlimitedAi: Boolean(payload.unlimited_ai ?? payload.is_premium),
      balance: credits.balance,
      dailyAllowance: credits.dailyAllowance,
      periodDate: credits.periodDate,
      rewardedGrantedToday: credits.rewardedGrantedToday,
      rewardedRemainingToday: payload.rewarded_remaining_today ?? 0,
      serverTime: payload.server_time ?? null,
    };
  } catch {
    return null;
  }
}

export async function getRewardClaimStatus(claimId: string): Promise<{
  ok: boolean;
  status?: string;
  balance?: number;
  rewardedGrantedToday?: number;
  rewardedRemainingToday?: number;
  error?: string;
}> {
  const { data, error } = await supabase.rpc("get_reward_claim_status", {
    p_claim_id: claimId,
  });
  if (error) return { ok: false, error: error.message };
  const payload = data as {
    ok?: boolean;
    status?: string;
    balance?: number;
    rewarded_granted_today?: number;
    rewarded_remaining_today?: number;
    error?: string;
  };
  return {
    ok: Boolean(payload?.ok),
    status: payload?.status,
    balance: payload?.balance,
    rewardedGrantedToday: payload?.rewarded_granted_today,
    rewardedRemainingToday: payload?.rewarded_remaining_today,
    error: payload?.error,
  };
}

/** Wait until SSV (or test finalize) marks the claim claimed. */
export async function waitForClaimGrant(
  claimId: string,
  opts?: { timeoutMs?: number; intervalMs?: number },
): Promise<{
  ok: boolean;
  balance?: number;
  rewardedGrantedToday?: number;
  rewardedRemainingToday?: number;
  error?: string;
}> {
  const timeoutMs = opts?.timeoutMs ?? 20_000;
  const intervalMs = opts?.intervalMs ?? 800;
  const start = Date.now();

  while (Date.now() - start < timeoutMs) {
    const status = await getRewardClaimStatus(claimId);
    if (status.ok && status.status === "claimed") {
      return {
        ok: true,
        balance: status.balance,
        rewardedGrantedToday: status.rewardedGrantedToday,
        rewardedRemainingToday: status.rewardedRemainingToday,
      };
    }
    if (status.status === "expired" || status.status === "cancelled") {
      return { ok: false, error: status.status };
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  return { ok: false, error: "ssv_timeout" };
}
