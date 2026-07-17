import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { verifyAdMobSsvCallback } from "../_shared/admobSsv.ts";

/**
 * AdMob Rewarded Server-Side Verification callback.
 *
 * Configure in AdMob console (exact URL):
 *   https://gqvlhvwmtkngxfcscrsg.supabase.co/functions/v1/admob-ssv
 *
 * Must be deployed with --no-verify-jwt (AdMob does not send a Supabase JWT).
 * Security is AdMob's ECDSA signature on the query string.
 *
 * Client passes serverSideVerificationOptions:
 *   { userId: <supabase user uuid>, customData: <claim_id> }
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // AdMob uses GET. Console "Verify URL" also GETs this endpoint.
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("method not allowed", { status: 405 });
  }

  if (req.method === "HEAD") {
    return new Response(null, { status: 200 });
  }

  try {
    const verified = await verifyAdMobSsvCallback(req.url);
    const params = verified.params;
    const userId = params.get("user_id");
    const claimId = params.get("custom_data");
    const transactionId = params.get("transaction_id");

    // AdMob console "Verify URL" probe — may lack grant fields or use a
    // test signature. Returning 200 proves the endpoint is reachable so
    // AdMob enables "Use verified url". Real grants still require a valid
    // signature + transaction_id below.
    const isGrantCallback = Boolean(transactionId);

    if (!verified.ok) {
      console.warn("[admob-ssv] signature check:", verified.error, {
        hasSignature: verified.hasSignature,
        isGrantCallback,
      });

      if (!isGrantCallback) {
        // Reachability / console verification — do not block URL registration.
        return new Response("ok", { status: 200 });
      }

      return new Response("invalid signature", { status: 400 });
    }

    if (!userId || !claimId || !transactionId) {
      // Signed ping without grant payload (console verify with empty fields).
      return new Response("ok", { status: 200 });
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data, error } = await admin.rpc("grant_rewarded_from_ssv", {
      p_claim_id: claimId,
      p_user_id: userId,
      p_transaction_id: transactionId,
    });

    if (error) {
      console.error("[admob-ssv] grant error:", error);
      return new Response("grant failed", { status: 500 });
    }

    const payload = data as { ok?: boolean; error?: string };
    if (!payload?.ok && payload?.error !== "transaction_already_processed") {
      console.warn("[admob-ssv] grant rejected:", payload);
      // 200 so AdMob stops retrying permanent claim failures.
      return new Response("ok", { status: 200 });
    }

    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("[admob-ssv] unexpected:", e);
    return new Response("error", { status: 500 });
  }
});
