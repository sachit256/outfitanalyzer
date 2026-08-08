import React, {
  createContext, useContext, useEffect, useState, useCallback,
} from "react";
import { Platform } from "react-native";
import { supabase } from "@/supabase";
import type { PremiumPlanId } from "@/lib/premiumPlans";
import {
  createPremiumOrder,
  openRazorpayWebCheckout,
  sessionToCheckoutOptions,
  verifyPremiumPayment,
  type RazorpayCheckoutSession,
} from "@/lib/razorpay";
import { fetchPremiumActive } from "@/lib/premiumAccess";

// ─────────────────────────────────────────────────────────────────────────────
// TEST MODE — force StyleSense Premium to always be active without paying.
// Set back to `false` (or delete) BEFORE shipping / before testing payments.
// ─────────────────────────────────────────────────────────────────────────────
const PREMIUM_TEST_MODE = false;

interface PremiumCtx {
  isPremium: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
  /** @deprecated Use purchasePremium — kept for compatibility */
  activatePremium: () => Promise<void>;
  purchasePremium: (
    plan: PremiumPlanId,
    couponCode?: string | null,
  ) => Promise<{ success: boolean; error?: string }>;
  nativeCheckoutSession: RazorpayCheckoutSession | null;
  clearNativeCheckout: () => void;
}

const PremiumContext = createContext<PremiumCtx>({
  isPremium: false,
  loading: true,
  refresh: async () => {},
  activatePremium: async () => {},
  purchasePremium: async () => ({ success: false, error: "Not initialized" }),
  nativeCheckoutSession: null,
  clearNativeCheckout: () => {},
});

export function usePremium() {
  return useContext(PremiumContext);
}

export function PremiumProvider({ children }: { children: React.ReactNode }) {
  const [isPremium, setIsPremium] = useState(false);
  const [loading, setLoading] = useState(true);
  const [nativeCheckoutSession, setNativeCheckoutSession] =
    useState<RazorpayCheckoutSession | null>(null);

  const refresh = useCallback(async () => {
    if (PREMIUM_TEST_MODE) {
      setIsPremium(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setIsPremium(false);
        return;
      }
      setIsPremium(await fetchPremiumActive(user.id));
    } finally {
      setLoading(false);
    }
  }, []);

  const purchasePremium = useCallback(async (
    plan: PremiumPlanId,
    couponCode?: string | null,
  ) => {
    try {
      const session = await createPremiumOrder(plan, couponCode);
      if (!session) {
        return { success: false, error: "Sign in to subscribe to Premium" };
      }

      const options = sessionToCheckoutOptions(session, "#C8A96E");

      if (Platform.OS === "web") {
        const payload = await openRazorpayWebCheckout(options);
        const verified = await verifyPremiumPayment(plan, payload);
        if (!verified) {
          return { success: false, error: "Payment verification failed. Contact support if you were charged." };
        }
        await refresh();
        return { success: true };
      }

      setNativeCheckoutSession(session);
      return { success: true };
    } catch (e) {
      const message = e instanceof Error ? e.message : "Payment could not be started";
      return { success: false, error: message };
    }
  }, [refresh]);

  const activatePremium = useCallback(async () => {
    console.warn("[Premium] activatePremium is disabled — use Razorpay checkout via purchasePremium");
  }, []);

  const clearNativeCheckout = useCallback(() => {
    setNativeCheckoutSession(null);
  }, []);

  useEffect(() => {
    refresh();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
        refresh();
      }
      if (event === "SIGNED_OUT") {
        setIsPremium(PREMIUM_TEST_MODE);
        setLoading(false);
        setNativeCheckoutSession(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [refresh]);

  return (
    <PremiumContext.Provider
      value={{
        isPremium,
        loading,
        refresh,
        activatePremium,
        purchasePremium,
        nativeCheckoutSession,
        clearNativeCheckout,
      }}
    >
      {children}
    </PremiumContext.Provider>
  );
}
