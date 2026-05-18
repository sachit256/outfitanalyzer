import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { validatePremiumCoupon } from "../_shared/coupons.ts";
import { createRazorpayOrder, getPlanConfig } from "../_shared/razorpay.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonResponse({ error: "Unauthorized" }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: { user }, error: userErr } = await supabase.auth.getUser();
    if (userErr || !user) return jsonResponse({ error: "Unauthorized" }, 401);

    const { plan, couponCode } = await req.json();
    const planConfig = getPlanConfig(plan);
    if (!planConfig) return jsonResponse({ error: "Invalid plan" }, 400);

    const keyId = Deno.env.get("RAZORPAY_KEY_ID");
    if (!keyId) return jsonResponse({ error: "Razorpay is not configured" }, 503);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const originalAmountPaise = planConfig.amountPaise;
    let finalAmountPaise = originalAmountPaise;
    let discountPercent = 0;
    let couponId: string | null = null;
    let appliedCouponCode: string | null = null;

    if (couponCode?.trim()) {
      const couponResult = await validatePremiumCoupon(
        admin,
        couponCode,
        user.id,
        originalAmountPaise,
      );
      if (!couponResult.ok) {
        return jsonResponse({ error: couponResult.error }, 400);
      }
      finalAmountPaise = couponResult.finalAmountPaise;
      discountPercent = couponResult.coupon.discount_percent;
      couponId = couponResult.coupon.id;
      appliedCouponCode = couponResult.coupon.code;
    }

    const receipt = `premium_${user.id.slice(0, 8)}_${Date.now()}`.slice(0, 40);
    const order = await createRazorpayOrder({
      amountPaise: finalAmountPaise,
      currency: "INR",
      receipt,
      notes: {
        plan,
        user_id: user.id,
        ...(appliedCouponCode ? { coupon: appliedCouponCode } : {}),
      },
    });

    const { error: insertErr } = await admin.from("premium_orders").insert({
      user_id: user.id,
      razorpay_order_id: order.id,
      plan,
      amount_paise: finalAmountPaise,
      original_amount_paise: originalAmountPaise,
      discount_percent: discountPercent,
      coupon_id: couponId,
      coupon_code: appliedCouponCode,
      currency: "INR",
      status: "created",
    });
    if (insertErr) {
      console.error("[create-razorpay-order] insert:", insertErr);
    }

    return jsonResponse({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId,
      originalAmountPaise,
      discountPercent,
      couponCode: appliedCouponCode,
      prefill: {
        email: user.email ?? "",
        name: user.user_metadata?.full_name ?? user.user_metadata?.name ?? "",
      },
    });
  } catch (e) {
    console.error("[create-razorpay-order]", e);
    return jsonResponse(
      { error: e instanceof Error ? e.message : "Order creation failed" },
      500,
    );
  }
});
