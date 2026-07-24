import { Platform } from "react-native";
import { supabase } from "@/supabase/client";
import type { PremiumPlanId } from "@/lib/premiumPlans";
import { getPremiumPlan } from "@/lib/premiumPlans";
import { PREMIUM_COUPON_CATALOG } from "@/lib/premiumCoupons";
import { applyDiscountPercent } from "@/lib/couponMath";

export type RazorpaySuccessPayload = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

export type CouponPreview = {
  code: string;
  discountPercent: number;
  originalAmountPaise: number;
  finalAmountPaise: number;
};

export type RazorpayCheckoutSession = {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  plan: PremiumPlanId;
  prefill: { email: string; name: string };
  couponCode?: string | null;
  discountPercent?: number;
  originalAmountPaise?: number;
};

export type RazorpayOpenOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: { email?: string; name?: string };
  theme?: { color?: string };
};

/** Pull JSON error body from Supabase FunctionsHttpError (non-2xx). */
async function functionsErrorMessage(
  error: { message?: string; context?: Response } | null,
  data?: { error?: string; message?: string } | null,
): Promise<string> {
  if (data?.error) return data.error;
  if (data?.message) return data.message;

  const ctx = error?.context;
  if (ctx && typeof ctx.json === "function") {
    try {
      const body = (await ctx.json()) as { error?: string; message?: string; msg?: string };
      if (body?.error) return body.error;
      if (body?.message) return body.message;
      if (body?.msg) return body.msg;
    } catch {
      // ignore parse failures
    }
  }

  const raw = error?.message ?? "";
  if (/non-2xx/i.test(raw)) {
    return "Could not validate coupon. The coupon service may be offline — try again shortly.";
  }
  return raw || "Could not validate coupon";
}

function catalogCouponPreview(
  plan: PremiumPlanId,
  couponCode: string,
): CouponPreview | null {
  const normalized = couponCode.trim().toUpperCase();
  const match = PREMIUM_COUPON_CATALOG.find((c) => c.code === normalized);
  if (!match) return null;
  const planCfg = getPremiumPlan(plan);
  return {
    code: match.code,
    discountPercent: match.discountPercent,
    originalAmountPaise: planCfg.amountPaise,
    finalAmountPaise: applyDiscountPercent(planCfg.amountPaise, match.discountPercent),
  };
}

export async function validatePremiumCoupon(
  plan: PremiumPlanId,
  couponCode: string,
): Promise<CouponPreview> {
  const trimmed = couponCode.trim();
  if (!trimmed) throw new Error("Enter a coupon code");

  const { data, error } = await supabase.functions.invoke("validate-premium-coupon", {
    body: { plan, couponCode: trimmed },
  });

  if (!error && data?.valid) {
    return {
      code: data.code,
      discountPercent: data.discountPercent,
      originalAmountPaise: data.originalAmountPaise,
      finalAmountPaise: data.finalAmountPaise,
    };
  }

  const serverMsg = await functionsErrorMessage(error, data);
  const isBusinessError =
    Boolean(data?.error) ||
    /invalid|expired|already used|no longer active|usage limit|not valid yet|enter a coupon/i.test(
      serverMsg,
    );

  if (isBusinessError) {
    throw new Error(data?.error || serverMsg);
  }

  // Function missing / unreachable: preview from local catalog.
  // create-razorpay-order still enforces the coupon on the server at pay time.
  const fallback = catalogCouponPreview(plan, trimmed);
  if (fallback) return fallback;

  throw new Error(serverMsg || "Invalid coupon code");
}

export async function createPremiumOrder(
  plan: PremiumPlanId,
  couponCode?: string | null,
): Promise<RazorpayCheckoutSession | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const body: { plan: PremiumPlanId; couponCode?: string } = { plan };
  if (couponCode?.trim()) body.couponCode = couponCode.trim();

  const { data, error } = await supabase.functions.invoke("create-razorpay-order", {
    body,
  });

  if (error) {
    const msg = await functionsErrorMessage(error, data);
    console.warn("[Razorpay] create order:", msg);
    throw new Error(msg || "Could not create payment order");
  }

  if (data?.error) throw new Error(data.error);

  return {
    orderId: data.orderId,
    amount: data.amount,
    currency: data.currency,
    keyId: data.keyId,
    plan,
    prefill: data.prefill ?? { email: user.email ?? "", name: "" },
    couponCode: data.couponCode ?? null,
    discountPercent: data.discountPercent ?? 0,
    originalAmountPaise: data.originalAmountPaise,
  };
}

export async function verifyPremiumPayment(
  plan: PremiumPlanId,
  payload: RazorpaySuccessPayload,
): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke("verify-razorpay-payment", {
    body: {
      plan,
      razorpay_order_id: payload.razorpay_order_id,
      razorpay_payment_id: payload.razorpay_payment_id,
      razorpay_signature: payload.razorpay_signature,
    },
  });

  if (error) {
    console.warn("[Razorpay] verify:", await functionsErrorMessage(error, data));
    return false;
  }
  return data?.success === true;
}

export function sessionToCheckoutOptions(
  session: RazorpayCheckoutSession,
  themeColor: string,
): RazorpayOpenOptions {
  return {
    key: session.keyId,
    amount: session.amount,
    currency: session.currency,
    name: "StyleSense Premium",
    description: `Premium ${session.plan}`,
    order_id: session.orderId,
    prefill: session.prefill,
    theme: { color: themeColor },
  };
}

/** Web: Razorpay Standard Checkout script. */
export function openRazorpayWebCheckout(
  options: RazorpayOpenOptions,
): Promise<RazorpaySuccessPayload> {
  if (Platform.OS !== "web" || typeof document === "undefined") {
    return Promise.reject(new Error("Web checkout unavailable"));
  }

  return new Promise((resolve, reject) => {
    const loadScript = (): Promise<void> => {
      if ((window as any).Razorpay) return Promise.resolve();
      return new Promise((res, rej) => {
        const existing = document.querySelector('script[src*="checkout.razorpay.com"]');
        if (existing) {
          existing.addEventListener("load", () => res());
          existing.addEventListener("error", () => rej(new Error("Razorpay script failed")));
          return;
        }
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.async = true;
        script.onload = () => res();
        script.onerror = () => rej(new Error("Failed to load Razorpay"));
        document.body.appendChild(script);
      });
    };

    loadScript()
      .then(() => {
        const Razorpay = (window as any).Razorpay;
        const rzp = new Razorpay({
          ...options,
          handler: (response: RazorpaySuccessPayload) => resolve(response),
          modal: {
            ondismiss: () => reject(new Error("Payment cancelled")),
          },
        });
        rzp.on("payment.failed", (resp: { error?: { description?: string } }) => {
          reject(new Error(resp?.error?.description ?? "Payment failed"));
        });
        rzp.open();
      })
      .catch(reject);
  });
}
