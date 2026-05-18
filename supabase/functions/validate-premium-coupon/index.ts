import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { validatePremiumCoupon } from "../_shared/coupons.ts";
import { getPlanConfig } from "../_shared/razorpay.ts";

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
    if (!couponCode?.trim()) return jsonResponse({ error: "Enter a coupon code" }, 400);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const result = await validatePremiumCoupon(
      admin,
      couponCode,
      user.id,
      planConfig.amountPaise,
    );

    if (!result.ok) {
      return jsonResponse({ valid: false, error: result.error }, 400);
    }

    return jsonResponse({
      valid: true,
      code: result.coupon.code,
      discountPercent: result.coupon.discount_percent,
      originalAmountPaise: planConfig.amountPaise,
      finalAmountPaise: result.finalAmountPaise,
    });
  } catch (e) {
    console.error("[validate-premium-coupon]", e);
    return jsonResponse(
      { valid: false, error: e instanceof Error ? e.message : "Validation failed" },
      500,
    );
  }
});
