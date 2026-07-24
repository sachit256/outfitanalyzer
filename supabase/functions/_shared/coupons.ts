import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export type ValidatedCoupon = {
  id: string;
  code: string;
  discount_percent: number;
};

const MIN_AMOUNT_PAISE = 100; // Razorpay minimum ₹1

export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function applyDiscountPercent(amountPaise: number, discountPercent: number): number {
  const discounted = Math.round(amountPaise * (100 - discountPercent) / 100);
  return Math.max(discounted, MIN_AMOUNT_PAISE);
}

export async function validatePremiumCoupon(
  admin: SupabaseClient,
  rawCode: string,
  userId: string,
  originalAmountPaise: number,
): Promise<
  | { ok: true; coupon: ValidatedCoupon; finalAmountPaise: number }
  | { ok: false; error: string }
> {
  const code = normalizeCouponCode(rawCode);
  if (!code) return { ok: false, error: "Enter a coupon code" };

  // Case-insensitive match (codes are stored uppercase; users may type mixed case)
  const { data: coupon, error } = await admin
    .from("premium_coupons")
    .select("id, code, discount_percent, max_uses, uses_count, one_per_user, valid_from, valid_until, is_active")
    .ilike("code", code)
    .maybeSingle();

  if (error || !coupon) {
    return { ok: false, error: "Invalid or expired coupon code" };
  }

  if (!coupon.is_active) {
    return { ok: false, error: "This coupon is no longer active" };
  }

  const now = Date.now();
  if (coupon.valid_from && new Date(coupon.valid_from).getTime() > now) {
    return { ok: false, error: "This coupon is not valid yet" };
  }
  if (coupon.valid_until && new Date(coupon.valid_until).getTime() < now) {
    return { ok: false, error: "This coupon has expired" };
  }

  if (coupon.max_uses != null && coupon.uses_count >= coupon.max_uses) {
    return { ok: false, error: "This coupon has reached its usage limit" };
  }

  if (coupon.one_per_user) {
    const { data: prior } = await admin
      .from("premium_coupon_redemptions")
      .select("id")
      .eq("coupon_id", coupon.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (prior) {
      return { ok: false, error: "You have already used this coupon" };
    }
  }

  const finalAmountPaise = applyDiscountPercent(originalAmountPaise, coupon.discount_percent);

  return {
    ok: true,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      discount_percent: coupon.discount_percent,
    },
    finalAmountPaise,
  };
}

export async function recordCouponRedemption(
  admin: SupabaseClient,
  params: {
    couponId: string;
    userId: string;
    premiumOrderId: string;
    razorpayOrderId: string;
  },
): Promise<void> {
  const { data: coupon } = await admin
    .from("premium_coupons")
    .select("uses_count")
    .eq("id", params.couponId)
    .single();

  if (coupon) {
    await admin
      .from("premium_coupons")
      .update({ uses_count: coupon.uses_count + 1 })
      .eq("id", params.couponId);
  }

  await admin.from("premium_coupon_redemptions").insert({
    coupon_id: params.couponId,
    user_id: params.userId,
    premium_order_id: params.premiumOrderId,
    razorpay_order_id: params.razorpayOrderId,
  });
}
