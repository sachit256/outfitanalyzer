import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/supabase";

/** Free AI generations granted each UTC day. */
export const AI_CREDITS_DAILY_ALLOWANCE = 5;

/**
 * Cost of a single AI generation.
 * Shared pool across: hair, hair color, enhancements, results restyle,
 * studio outfit-on-you, and celebrity try-on.
 * Outfit analysis stays free (activation). Facial/Skin stay Premium-only.
 */
export const AI_CREDIT_COST_PER_GENERATION = 1;

/** Credits granted after one successful rewarded ad (backend-validated). */
export const REWARDED_AD_CREDIT_GRANT = 5;

/** Max credits earnable from rewarded ads per UTC day. */
export const REWARDED_AD_DAILY_CAP = 25;

export const AI_CREDITS_CACHE_PREFIX = "ai_credits_v1:";

export interface AiCreditsState {
  balance: number;
  dailyAllowance: number;
  /** UTC calendar day `YYYY-MM-DD` this balance applies to */
  periodDate: string;
  /** Rewarded-ad credits already granted today (resets with periodDate). */
  rewardedGrantedToday: number;
  updatedAt: string;
}

export type ConsumeCreditResult =
  | { ok: true; balance: number; bypassed: boolean }
  | {
      ok: false;
      balance: number;
      reason: "insufficient_credits" | "unauthenticated" | "sync_failed";
    };

export type RefundCreditResult =
  | { ok: true; balance: number; refunded: boolean; bypassed: boolean }
  | {
      ok: false;
      balance: number;
      reason: "unauthenticated" | "sync_failed";
    };

export type ClaimRewardedCreditsResult =
  | {
      ok: true;
      balance: number;
      creditsGranted: number;
      rewardedGrantedToday: number;
      rewardedRemainingToday: number;
    }
  | {
      ok: false;
      balance: number;
      rewardedGrantedToday: number;
      rewardedRemainingToday: number;
      reason:
        | "unauthenticated"
        | "daily_reward_cap_reached"
        | "claim_failed"
        | "sync_failed"
        | "ad_not_completed";
      error?: string;
    };

function cacheKey(userId: string): string {
  return `${AI_CREDITS_CACHE_PREFIX}${userId}`;
}

/** Today's date key in UTC (matches DB reset). */
export function utcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function createDefaultCreditsState(
  periodDate = utcDateKey(),
): AiCreditsState {
  return {
    balance: AI_CREDITS_DAILY_ALLOWANCE,
    dailyAllowance: AI_CREDITS_DAILY_ALLOWANCE,
    periodDate,
    rewardedGrantedToday: 0,
    updatedAt: new Date().toISOString(),
  };
}

/** If the cached period is stale, roll balance + rewarded tally forward locally. */
export function applyLocalDailyReset(state: AiCreditsState): AiCreditsState {
  const today = utcDateKey();
  if (state.periodDate >= today) {
    return {
      ...state,
      rewardedGrantedToday: state.rewardedGrantedToday ?? 0,
    };
  }
  return {
    ...state,
    balance: state.dailyAllowance || AI_CREDITS_DAILY_ALLOWANCE,
    dailyAllowance: state.dailyAllowance || AI_CREDITS_DAILY_ALLOWANCE,
    periodDate: today,
    rewardedGrantedToday: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function rewardedRemainingToday(state: AiCreditsState): number {
  return Math.max(
    0,
    REWARDED_AD_DAILY_CAP - (state.rewardedGrantedToday ?? 0),
  );
}

export async function readCreditsCache(
  userId: string,
): Promise<AiCreditsState | null> {
  try {
    const raw = await AsyncStorage.getItem(cacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AiCreditsState;
    if (
      typeof parsed?.balance !== "number" ||
      typeof parsed?.periodDate !== "string"
    ) {
      return null;
    }
    return applyLocalDailyReset({
      ...parsed,
      rewardedGrantedToday: parsed.rewardedGrantedToday ?? 0,
    });
  } catch {
    return null;
  }
}

export async function writeCreditsCache(
  userId: string,
  state: AiCreditsState,
): Promise<void> {
  try {
    await AsyncStorage.setItem(cacheKey(userId), JSON.stringify(state));
  } catch {
    // Non-fatal — remote remains source of truth.
  }
}

export async function clearCreditsCache(userId?: string): Promise<void> {
  try {
    if (userId) {
      await AsyncStorage.removeItem(cacheKey(userId));
      return;
    }
    const keys = await AsyncStorage.getAllKeys();
    const creditKeys = keys.filter((k) => k.startsWith(AI_CREDITS_CACHE_PREFIX));
    if (creditKeys.length) await AsyncStorage.multiRemove(creditKeys);
  } catch {
    // ignore
  }
}

function rowToState(row: {
  balance: number;
  daily_allowance: number;
  period_date: string;
  rewarded_granted_today?: number;
  updated_at?: string;
}): AiCreditsState {
  return applyLocalDailyReset({
    balance: row.balance,
    dailyAllowance: row.daily_allowance,
    periodDate: row.period_date,
    rewardedGrantedToday: row.rewarded_granted_today ?? 0,
    updatedAt: row.updated_at ?? new Date().toISOString(),
  });
}

/**
 * Load credits: cache-first for snappy UI, then reconcile with Supabase
 * entitlements snapshot (premium + balance — server is source of truth).
 */
export async function syncAiCredits(userId: string): Promise<AiCreditsState> {
  const cached = await readCreditsCache(userId);
  const fallback = cached ?? createDefaultCreditsState();

  try {
    const { data, error } = await supabase.rpc("get_entitlement_snapshot");
    if (error) throw error;
    if (!data) return fallback;

    const payload = data as {
      balance: number;
      daily_allowance: number;
      period_date: string;
      rewarded_granted_today?: number;
    };

    const state = applyLocalDailyReset({
      balance: payload.balance,
      dailyAllowance: payload.daily_allowance,
      periodDate: payload.period_date,
      rewardedGrantedToday: payload.rewarded_granted_today ?? 0,
      updatedAt: new Date().toISOString(),
    });
    await writeCreditsCache(userId, state);
    return state;
  } catch {
    await writeCreditsCache(userId, fallback);
    return fallback;
  }
}

/**
 * Consume 1 credit on the server and update the local cache from the result.
 * Does not run a local pre-check — callers gate on cached balance for UX.
 */
export async function consumeAiCredit(userId: string): Promise<ConsumeCreditResult> {
  try {
    const { data, error } = await supabase.rpc("consume_ai_credit");
    if (error) throw error;

    const payload = data as {
      ok: boolean;
      balance: number;
      bypassed?: boolean;
      is_premium?: boolean;
      daily_allowance?: number;
      period_date?: string;
      rewarded_granted_today?: number;
      error?: string;
    };

    const cached = applyLocalDailyReset(
      (await readCreditsCache(userId)) ?? createDefaultCreditsState(),
    );

    const next = applyLocalDailyReset({
      balance: payload.balance,
      dailyAllowance: payload.daily_allowance ?? cached.dailyAllowance,
      periodDate: payload.period_date ?? cached.periodDate,
      rewardedGrantedToday:
        payload.rewarded_granted_today ?? cached.rewardedGrantedToday,
      updatedAt: new Date().toISOString(),
    });
    await writeCreditsCache(userId, next);

    if (!payload.ok) {
      return {
        ok: false,
        balance: payload.balance,
        reason: "insufficient_credits",
      };
    }

    return {
      ok: true,
      balance: payload.balance,
      bypassed: Boolean(payload.bypassed),
    };
  } catch {
    const cached = await readCreditsCache(userId);
    return {
      ok: false,
      balance: cached?.balance ?? 0,
      reason: "sync_failed",
    };
  }
}

/**
 * Restore 1 credit after a failed (or abandoned) generation that already consumed.
 * No-ops at the server max balance; callers should only invoke after a real consume.
 */
export async function refundAiCredit(userId: string): Promise<RefundCreditResult> {
  try {
    const { data, error } = await supabase.rpc("refund_ai_credit");
    if (error) throw error;

    const payload = data as {
      ok: boolean;
      balance: number;
      daily_allowance?: number;
      period_date?: string;
      rewarded_granted_today?: number;
      refunded?: boolean;
      bypassed?: boolean;
    };

    const cached = applyLocalDailyReset(
      (await readCreditsCache(userId)) ?? createDefaultCreditsState(),
    );

    const next = applyLocalDailyReset({
      balance: payload.balance,
      dailyAllowance: payload.daily_allowance ?? cached.dailyAllowance,
      periodDate: payload.period_date ?? cached.periodDate,
      rewardedGrantedToday:
        payload.rewarded_granted_today ?? cached.rewardedGrantedToday,
      updatedAt: new Date().toISOString(),
    });
    await writeCreditsCache(userId, next);

    return {
      ok: true,
      balance: next.balance,
      refunded: payload.refunded !== false && !payload.bypassed,
      bypassed: Boolean(payload.bypassed),
    };
  } catch {
    const cached = await readCreditsCache(userId);
    return {
      ok: false,
      balance: cached?.balance ?? 0,
      reason: "sync_failed",
    };
  }
}

export type CreateRewardedClaimResult =
  | {
      ok: true;
      claimId: string;
      creditsToGrant: number;
      rewardedGrantedToday: number;
      rewardedRemainingToday: number;
      balance: number;
    }
  | {
      ok: false;
      balance: number;
      rewardedGrantedToday: number;
      rewardedRemainingToday: number;
      reason: "unauthenticated" | "daily_reward_cap_reached" | "claim_failed" | "sync_failed";
      error?: string;
    };

function rpcErrorMessage(err: unknown): string {
  if (!err) return "sync_failed";
  if (typeof err === "string") return err;
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object") {
    const e = err as { message?: string; error?: string; details?: string; hint?: string };
    return e.message || e.error || e.details || e.hint || "sync_failed";
  }
  return "sync_failed";
}

/**
 * Open a short-lived backend claim before showing the rewarded ad.
 * Credits are NOT granted until SSV / test finalize succeeds (see finalizeRewardedAdClaim).
 */
export async function createRewardedAdClaim(
  userId: string,
): Promise<CreateRewardedClaimResult> {
  const cached = applyLocalDailyReset(
    (await readCreditsCache(userId)) ?? createDefaultCreditsState(),
  );
  const remaining = rewardedRemainingToday(cached);

  if (remaining < REWARDED_AD_CREDIT_GRANT) {
    return {
      ok: false,
      balance: cached.balance,
      rewardedGrantedToday: cached.rewardedGrantedToday,
      rewardedRemainingToday: remaining,
      reason: "daily_reward_cap_reached",
    };
  }

  try {
    // Ensure we have a live access token before the RPC — getUser() alone
    // can succeed from cache while the Authorization header is missing.
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr || !sessionData.session?.access_token) {
      return {
        ok: false,
        balance: cached.balance,
        rewardedGrantedToday: cached.rewardedGrantedToday,
        rewardedRemainingToday: remaining,
        reason: "unauthenticated",
        error: sessionErr?.message || "No active session",
      };
    }

    const { data, error } = await supabase.rpc("create_rewarded_ad_claim", {
      p_credits: REWARDED_AD_CREDIT_GRANT,
    });
    if (error) {
      console.warn("[credits] create_rewarded_ad_claim failed", error);
      return {
        ok: false,
        balance: cached.balance,
        rewardedGrantedToday: cached.rewardedGrantedToday,
        rewardedRemainingToday: remaining,
        reason: "sync_failed",
        error: rpcErrorMessage(error),
      };
    }

    const payload = data as {
      ok: boolean;
      claim_id?: string;
      credits_to_grant?: number;
      error?: string;
      balance?: number;
      rewarded_granted_today?: number;
      rewarded_remaining_today?: number;
    };

    if (!payload?.ok || !payload.claim_id) {
      const reason =
        payload?.error === "daily_reward_cap_reached"
          ? "daily_reward_cap_reached"
          : payload?.error === "premium_unlimited"
            ? "claim_failed"
            : "claim_failed";
      return {
        ok: false,
        balance: payload?.balance ?? cached.balance,
        rewardedGrantedToday:
          payload?.rewarded_granted_today ?? cached.rewardedGrantedToday,
        rewardedRemainingToday:
          payload?.rewarded_remaining_today ?? remaining,
        reason,
        error: payload?.error || "claim_failed",
      };
    }

    return {
      ok: true,
      claimId: String(payload.claim_id),
      creditsToGrant: payload.credits_to_grant ?? REWARDED_AD_CREDIT_GRANT,
      rewardedGrantedToday:
        payload.rewarded_granted_today ?? cached.rewardedGrantedToday,
      rewardedRemainingToday:
        payload.rewarded_remaining_today ?? remaining,
      balance: payload.balance ?? cached.balance,
    };
  } catch (err) {
    console.warn("[credits] createRewardedAdClaim exception", err);
    return {
      ok: false,
      balance: cached.balance,
      rewardedGrantedToday: cached.rewardedGrantedToday,
      rewardedRemainingToday: remaining,
      reason: "sync_failed",
      error: rpcErrorMessage(err),
    };
  }
}

/**
 * After the client earns an ad reward, wait for the server to grant credits.
 * Grants only happen via AdMob SSV (`admob-ssv`) or the gated test finalize edge.
 * The authenticated RPC `claim_rewarded_ad_credits` never self-grants.
 */
export async function finalizeRewardedAdClaim(params: {
  userId: string;
  claimId: string;
  rewardType?: string;
  rewardAmount?: number;
}): Promise<ClaimRewardedCreditsResult> {
  const cached = applyLocalDailyReset(
    (await readCreditsCache(params.userId)) ?? createDefaultCreditsState(),
  );
  const remaining = rewardedRemainingToday(cached);

  const {
    waitForClaimGrant,
  } = await import("@/lib/entitlements");

  try {
    const invokeTestFinalize = async (): Promise<{
      ok: boolean;
      balance?: number;
      rewardedGrantedToday?: number;
      rewardedRemainingToday?: number;
      error?: string;
    }> => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session?.access_token) {
        return { ok: false, error: "No active session" };
      }

      const { data, error } = await supabase.functions.invoke(
        "finalize-rewarded-claim",
        { body: { claim_id: params.claimId } },
      );

      if (error) {
        console.warn("[credits] finalize-rewarded-claim failed", error);
        return { ok: false, error: rpcErrorMessage(error) };
      }

      const payload = data as {
        ok?: boolean;
        error?: string;
        balance?: number;
        rewarded_granted_today?: number;
        rewarded_remaining_today?: number;
      };

      if (!payload?.ok) {
        console.warn("[credits] finalize-rewarded-claim rejected", payload);
        return {
          ok: false,
          error: payload?.error || "finalize_rejected",
        };
      }

      return {
        ok: true,
        balance: payload.balance,
        rewardedGrantedToday: payload.rewarded_granted_today,
        rewardedRemainingToday: payload.rewarded_remaining_today,
      };
    };

    // Test ads: finalize immediately (SSV callback never fires).
    let granted = await invokeTestFinalize();

    // Production SSV path — poll until admob-ssv marks the claim claimed.
    if (!granted.ok) {
      granted = await waitForClaimGrant(params.claimId, {
        timeoutMs: 12_000,
        intervalMs: 700,
      });
    }

    // Retry test finalize once after SSV poll (handles slow cold starts).
    if (!granted.ok) {
      granted = await invokeTestFinalize();
    }

    if (!granted.ok) {
      granted = await waitForClaimGrant(params.claimId, {
        timeoutMs: 4_000,
        intervalMs: 700,
      });
    }

    if (!granted.ok) {
      return {
        ok: false,
        balance: cached.balance,
        rewardedGrantedToday: cached.rewardedGrantedToday,
        rewardedRemainingToday: remaining,
        reason: "claim_failed",
        error: granted.error ?? "ssv_required",
      };
    }

    const next = applyLocalDailyReset({
      balance: granted.balance ?? cached.balance,
      dailyAllowance: cached.dailyAllowance,
      periodDate: cached.periodDate,
      rewardedGrantedToday:
        granted.rewardedGrantedToday ?? cached.rewardedGrantedToday,
      updatedAt: new Date().toISOString(),
    });
    await writeCreditsCache(params.userId, next);

    // Reconcile full snapshot (period / allowance) from server.
    const synced = await syncAiCredits(params.userId);

    return {
      ok: true,
      balance: synced.balance,
      creditsGranted: REWARDED_AD_CREDIT_GRANT,
      rewardedGrantedToday: synced.rewardedGrantedToday,
      rewardedRemainingToday: rewardedRemainingToday(synced),
    };
  } catch (err) {
    return {
      ok: false,
      balance: cached.balance,
      rewardedGrantedToday: cached.rewardedGrantedToday,
      rewardedRemainingToday: remaining,
      reason: "sync_failed",
      error: err instanceof Error ? err.message : "sync_failed",
    };
  }
}
