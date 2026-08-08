import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { router } from "expo-router";
import { supabase } from "@/supabase";
import { usePremium } from "@/context/PremiumContext";
import OutOfCreditsModal from "@/components/OutOfCreditsModal";
import { rewardedAdService } from "@/lib/ads/RewardedAdService";
import { recordRewardedCompleted } from "@/lib/ads/monetizationPolicy";
import {
  AI_CREDIT_COST_PER_GENERATION,
  AI_CREDITS_DAILY_ALLOWANCE,
  clearCreditsCache,
  consumeAiCredit,
  createDefaultCreditsState,
  createRewardedAdClaim,
  finalizeRewardedAdClaim,
  readCreditsCache,
  refundAiCredit,
  rewardedRemainingToday,
  REWARDED_AD_DAILY_CAP,
  syncAiCredits,
  writeCreditsCache,
  type AiCreditsState,
  type ConsumeCreditResult,
} from "@/lib/aiCredits";

type PendingResolver = {
  resolve: (ok: boolean) => void;
};

interface CreditsCtx {
  balance: number;
  dailyAllowance: number;
  periodDate: string | null;
  rewardedGrantedToday: number;
  rewardedRemainingToday: number;
  loading: boolean;
  unlimited: boolean;
  canGenerate: boolean;
  refresh: () => Promise<void>;
  consumeForGeneration: () => Promise<ConsumeCreditResult>;
  /**
   * Consume 1 credit (or bypass for premium). On insufficient credits,
   * opens the rewarded-ad modal, grants credits via backend, then retries consume.
   * On success, marks one refundable charge until commit or refund.
   */
  ensureCreditsForGeneration: () => Promise<boolean>;
  /**
   * Keep the charged credit after a successful generation.
   * Call when the AI action finishes successfully.
   */
  commitGenerationCredit: () => void;
  /**
   * Restore the charged credit after a failed / abandoned generation.
   * No-ops for premium or when nothing is pending.
   */
  refundGenerationCredit: () => Promise<void>;
  /**
   * Run an AI action with credit metering + out-of-credits ad flow.
   * Commits on success; refunds on failure (not on cancel).
   */
  runWithCredits: <T>(action: () => Promise<T>) => Promise<T>;
}

export class CreditsCancelledError extends Error {
  constructor(message = "Credits flow cancelled") {
    super(message);
    this.name = "CreditsCancelledError";
  }
}

const CreditsContext = createContext<CreditsCtx>({
  balance: AI_CREDITS_DAILY_ALLOWANCE,
  dailyAllowance: AI_CREDITS_DAILY_ALLOWANCE,
  periodDate: null,
  rewardedGrantedToday: 0,
  rewardedRemainingToday: REWARDED_AD_DAILY_CAP,
  loading: true,
  unlimited: false,
  canGenerate: false,
  refresh: async () => {},
  consumeForGeneration: async () => ({
    ok: false,
    balance: 0,
    reason: "unauthenticated",
  }),
  ensureCreditsForGeneration: async () => false,
  commitGenerationCredit: () => {},
  refundGenerationCredit: async () => {},
  runWithCredits: async () => {
    throw new Error("CreditsProvider not mounted");
  },
});

export function useAiCredits() {
  return useContext(CreditsContext);
}

/** Convenience alias for generation screens. */
export function useRunWithCredits() {
  return useAiCredits().runWithCredits;
}

export function CreditsProvider({ children }: { children: React.ReactNode }) {
  const { isPremium, loading: premiumLoading } = usePremium();
  const [state, setState] = useState<AiCreditsState | null>(null);
  const [loading, setLoading] = useState(true);
  const userIdRef = useRef<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [adReady, setAdReady] = useState(rewardedAdService.isReady());
  const pendingRef = useRef<PendingResolver | null>(null);
  /** Generations that consumed a credit and haven't commit/refund yet. */
  const pendingChargesRef = useRef(0);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        userIdRef.current = null;
        setState(null);
        return;
      }
      userIdRef.current = user.id;

      const cached = await readCreditsCache(user.id);
      if (cached) setState(cached);

      const synced = await syncAiCredits(user.id);
      setState(synced);
    } finally {
      setLoading(false);
    }
  }, []);

  const consumeForGeneration =
    useCallback(async (): Promise<ConsumeCreditResult> => {
      // Server decides premium bypass — never trust client isPremium alone.
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return { ok: false, balance: 0, reason: "unauthenticated" };
      }

      const previous = state ?? createDefaultCreditsState();
      // UX pre-check only; authoritative check is consume_ai_credit RPC.
      if (
        !isPremium &&
        previous.balance < AI_CREDIT_COST_PER_GENERATION
      ) {
        return {
          ok: false,
          balance: previous.balance,
          reason: "insufficient_credits",
        };
      }

      const optimistic: AiCreditsState | null =
        !isPremium
          ? {
              ...previous,
              balance: previous.balance - AI_CREDIT_COST_PER_GENERATION,
              updatedAt: new Date().toISOString(),
            }
          : null;
      if (optimistic) {
        setState(optimistic);
        await writeCreditsCache(user.id, optimistic);
      }

      const result = await consumeAiCredit(user.id);
      if (result.ok) {
        setState((prev) => ({
          ...(prev ?? previous),
          balance: result.balance,
          updatedAt: new Date().toISOString(),
        }));
        return result;
      }

      const restored: AiCreditsState = {
        ...previous,
        balance:
          result.reason === "sync_failed" ? previous.balance : result.balance,
        updatedAt: new Date().toISOString(),
      };
      setState(restored);
      await writeCreditsCache(user.id, restored);
      return { ...result, balance: restored.balance };
    }, [isPremium, state]);

  const closeCreditsModal = useCallback((ok: boolean) => {
    setModalVisible(false);
    setModalBusy(false);
    setModalError(null);
    const pending = pendingRef.current;
    pendingRef.current = null;
    pending?.resolve(ok);
  }, []);

  const promptForRewardedCredits = useCallback((): Promise<boolean> => {
    if (pendingRef.current) {
      return new Promise((resolve) => {
        const prev = pendingRef.current!;
        pendingRef.current = {
          resolve: (ok) => {
            prev.resolve(ok);
            resolve(ok);
          },
        };
      });
    }

    setModalError(null);
    setModalBusy(false);
    setModalVisible(true);
    rewardedAdService.start();

    return new Promise((resolve) => {
      pendingRef.current = { resolve };
    });
  }, []);

  const ensureCreditsForGeneration = useCallback(async (): Promise<boolean> => {
    // Premium never shows the watch-ad dialog — even if local credit cache is empty.
    if (isPremium) {
      const result = await consumeForGeneration();
      if (result.ok) {
        if (!result.bypassed) pendingChargesRef.current += 1;
        return true;
      }
      // Client knows premium; allow generation rather than trapping the user in ads.
      if (__DEV__) {
        console.warn("[credits] premium consume soft-failed:", result.reason);
      }
      return true;
    }

    let result = await consumeForGeneration();
    if (result.ok) {
      if (!result.bypassed) pendingChargesRef.current += 1;
      return true;
    }
    if (result.reason !== "insufficient_credits") return false;

    const earned = await promptForRewardedCredits();
    if (!earned) return false;

    // Credits were backend-validated and added — retry consume for the original request.
    result = await consumeForGeneration();
    if (result.ok && !result.bypassed) pendingChargesRef.current += 1;
    return result.ok;
  }, [consumeForGeneration, isPremium, promptForRewardedCredits]);

  const commitGenerationCredit = useCallback(() => {
    if (pendingChargesRef.current > 0) pendingChargesRef.current -= 1;
  }, []);

  const refundGenerationCredit = useCallback(async () => {
    if (pendingChargesRef.current <= 0) return;
    pendingChargesRef.current -= 1;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const previous = state ?? createDefaultCreditsState();
    const optimistic: AiCreditsState = {
      ...previous,
      balance: Math.min(
        previous.balance + AI_CREDIT_COST_PER_GENERATION,
        (previous.dailyAllowance || AI_CREDITS_DAILY_ALLOWANCE) + REWARDED_AD_DAILY_CAP,
      ),
      updatedAt: new Date().toISOString(),
    };
    setState(optimistic);
    await writeCreditsCache(user.id, optimistic);

    const result = await refundAiCredit(user.id);
    if (result.ok) {
      setState({
        ...optimistic,
        balance: result.balance,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    // Sync failed after optimistic restore — reconcile from cache/server soon.
    void refresh();
  }, [refresh, state]);

  const runWithCredits = useCallback(
    async <T,>(action: () => Promise<T>): Promise<T> => {
      const allowed = await ensureCreditsForGeneration();
      if (!allowed) {
        throw new CreditsCancelledError();
      }
      try {
        const value = await action();
        commitGenerationCredit();
        return value;
      } catch (err) {
        if (!(err instanceof CreditsCancelledError)) {
          await refundGenerationCredit();
        }
        throw err;
      }
    },
    [commitGenerationCredit, ensureCreditsForGeneration, refundGenerationCredit],
  );

  const handleWatchAd = useCallback(async () => {
    setModalBusy(true);
    setModalError(null);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setModalError("Sign in to earn credits.");
        setModalBusy(false);
        return;
      }

      const claim = await createRewardedAdClaim(user.id);
      if (!claim.ok) {
        const detail = claim.error?.trim();
        setModalError(
          claim.reason === "daily_reward_cap_reached"
            ? "Daily rewarded credit limit reached. Try again tomorrow."
            : claim.reason === "unauthenticated"
              ? "Sign in again to earn credits."
              : detail && detail !== "claim_failed" && detail !== "sync_failed"
                ? `Could not start reward claim: ${detail}`
                : "Could not start reward claim. Please try again.",
        );
        setState((prev) => ({
          ...(prev ?? createDefaultCreditsState()),
          balance: claim.balance,
          rewardedGrantedToday: claim.rewardedGrantedToday,
          updatedAt: new Date().toISOString(),
        }));
        setModalBusy(false);
        return;
      }

      // Bind claim + user into AdMob SSV so admob-ssv can grant server-side.
      const adResult = await rewardedAdService.showForClaim({
        userId: user.id,
        customData: claim.claimId,
      });

      if (adResult.status !== "rewarded") {
        setModalError(
          adResult.status === "dismissed"
            ? "Watch the full ad to earn credits."
            : adResult.error || "Ad unavailable. Please try again.",
        );
        setModalBusy(false);
        return;
      }

      const granted = await finalizeRewardedAdClaim({
        userId: user.id,
        claimId: claim.claimId,
        rewardType: adResult.reward.type,
        rewardAmount: adResult.reward.amount,
      });

      if (!granted.ok) {
        const detail = granted.error?.trim();
        setModalError(
          granted.reason === "daily_reward_cap_reached"
            ? "Daily rewarded credit limit reached."
            : detail && detail !== "claim_failed" && detail !== "ssv_required" && detail !== "ssv_timeout"
              ? `Could not verify reward: ${detail}`
              : "Could not verify reward with the server. Credits were not added.",
        );
        setModalBusy(false);
        return;
      }

      recordRewardedCompleted();

      setState((prev) => ({
        ...(prev ?? createDefaultCreditsState()),
        balance: granted.balance,
        rewardedGrantedToday: granted.rewardedGrantedToday,
        updatedAt: new Date().toISOString(),
      }));

      closeCreditsModal(true);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
      setModalBusy(false);
    }
  }, [closeCreditsModal]);

  useEffect(() => {
    return rewardedAdService.subscribe((snapshot) => {
      setAdReady(snapshot.isReady);
    });
  }, []);

  useEffect(() => {
    void refresh();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") {
        void refresh();
      }
      if (event === "SIGNED_OUT") {
        const priorUserId = userIdRef.current;
        userIdRef.current = null;
        setState(null);
        setLoading(false);
        closeCreditsModal(false);
        void clearCreditsCache(priorUserId ?? undefined);
      }
    });

    return () => subscription.unsubscribe();
  }, [closeCreditsModal, refresh]);

  const balance = state?.balance ?? AI_CREDITS_DAILY_ALLOWANCE;
  const unlimited = isPremium;
  const rewardedGranted = state?.rewardedGrantedToday ?? 0;
  const remainingRewards = state
    ? rewardedRemainingToday(state)
    : REWARDED_AD_DAILY_CAP;
  const canGenerate =
    unlimited || (!premiumLoading && balance >= AI_CREDIT_COST_PER_GENERATION);

  return (
    <CreditsContext.Provider
      value={{
        balance,
        dailyAllowance: state?.dailyAllowance ?? AI_CREDITS_DAILY_ALLOWANCE,
        periodDate: state?.periodDate ?? null,
        rewardedGrantedToday: rewardedGranted,
        rewardedRemainingToday: remainingRewards,
        loading: loading || premiumLoading,
        unlimited,
        canGenerate,
        refresh,
        consumeForGeneration,
        ensureCreditsForGeneration,
        commitGenerationCredit,
        refundGenerationCredit,
        runWithCredits,
      }}
    >
      {children}
      <OutOfCreditsModal
        visible={modalVisible}
        balance={balance}
        rewardedRemainingToday={remainingRewards}
        adReady={adReady}
        busy={modalBusy}
        error={modalError}
        onWatchAd={() => {
          void handleWatchAd();
        }}
        onClose={() => closeCreditsModal(false)}
        onOpenPremium={() => {
          closeCreditsModal(false);
          router.push("/premium" as never);
        }}
      />
    </CreditsContext.Provider>
  );
}
