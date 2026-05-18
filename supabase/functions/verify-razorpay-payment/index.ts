import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { recordCouponRedemption } from "../_shared/coupons.ts";
import { getPlanConfig, verifyRazorpaySignature } from "../_shared/razorpay.ts";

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

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan } =
      await req.json();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !plan) {
      return jsonResponse({ error: "Missing payment fields" }, 400);
    }

    const valid = await verifyRazorpaySignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    );
    if (!valid) return jsonResponse({ error: "Invalid payment signature" }, 400);

    const planConfig = getPlanConfig(plan);
    if (!planConfig) return jsonResponse({ error: "Invalid plan" }, 400);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: orderRow } = await admin
      .from("premium_orders")
      .select(
        "id, user_id, status, plan, amount_paise, coupon_id, coupon_code",
      )
      .eq("razorpay_order_id", razorpay_order_id)
      .maybeSingle();

    if (!orderRow || orderRow.user_id !== user.id) {
      return jsonResponse({ error: "Order not found" }, 404);
    }

    if (orderRow.status === "paid") {
      return jsonResponse({ success: true, alreadyActivated: true });
    }

    if (orderRow.plan !== plan) {
      return jsonResponse({ error: "Plan mismatch" }, 400);
    }

    const now = new Date();
    const until = new Date(now);
    until.setDate(until.getDate() + planConfig.durationDays);

    const { error: orderUpdateErr } = await admin
      .from("premium_orders")
      .update({
        status: "paid",
        razorpay_payment_id,
        paid_at: now.toISOString(),
      })
      .eq("razorpay_order_id", razorpay_order_id);

    if (orderUpdateErr) {
      console.error("[verify-razorpay-payment] order update:", orderUpdateErr);
      return jsonResponse({ error: "Failed to record payment" }, 500);
    }

    if (orderRow.coupon_id) {
      try {
        await recordCouponRedemption(admin, {
          couponId: orderRow.coupon_id,
          userId: user.id,
          premiumOrderId: orderRow.id,
          razorpayOrderId: razorpay_order_id,
        });
      } catch (e) {
        console.error("[verify-razorpay-payment] coupon redemption:", e);
      }
    }

    const { error: metaErr } = await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...user.user_metadata,
        is_premium: true,
        premium_plan: plan,
        premium_since: user.user_metadata?.premium_since ?? now.toISOString(),
        premium_until: until.toISOString(),
        last_payment_id: razorpay_payment_id,
      },
    });

    if (metaErr) {
      console.error("[verify-razorpay-payment] metadata:", metaErr);
      return jsonResponse({ error: "Failed to activate premium" }, 500);
    }

    return jsonResponse({
      success: true,
      premium_until: until.toISOString(),
    });
  } catch (e) {
    console.error("[verify-razorpay-payment]", e);
    return jsonResponse(
      { error: e instanceof Error ? e.message : "Verification failed" },
      500,
    );
  }
});
