import { Platform } from "react-native";
import { supabase } from "@/supabase/client";
import type { PremiumPlanId } from "@/lib/premiumPlans";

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

export async function validatePremiumCoupon(
  plan: PremiumPlanId,
  couponCode: string,
): Promise<CouponPreview> {
  const { data, error } = await supabase.functions.invoke("validate-premium-coupon", {
    body: { plan, couponCode: couponCode.trim() },
  });

  if (error) throw new Error(error.message || "Could not validate coupon");
  if (!data?.valid) throw new Error(data?.error ?? "Invalid coupon code");

  return {
    code: data.code,
    discountPercent: data.discountPercent,
    originalAmountPaise: data.originalAmountPaise,
    finalAmountPaise: data.finalAmountPaise,
  };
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
    console.warn("[Razorpay] create order:", error.message);
    throw new Error(error.message || "Could not create payment order");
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
    console.warn("[Razorpay] verify:", error.message);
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
