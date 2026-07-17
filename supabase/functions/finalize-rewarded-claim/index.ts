import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

/**
 * Dev / test finalize for rewarded claims when AdMob SSV is not configured
 * (e.g. Google test unit IDs).
 *
 * Enabled only when ALLOW_TEST_REWARDED_CLAIMS=true on the Edge Function.
 * Production must leave this unset/false — credits then require admob-ssv.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  if (Deno.env.get("ALLOW_TEST_REWARDED_CLAIMS") !== "true") {
    return jsonResponse({ error: "ssv_required" }, 403);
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

    const body = await req.json().catch(() => ({}));
    const claimId = body?.claim_id as string | undefined;
    if (!claimId) return jsonResponse({ error: "missing_claim_id" }, 400);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // One grant per claim — transaction id is claim-scoped for test path.
    const { data, error } = await admin.rpc("grant_rewarded_from_ssv", {
      p_claim_id: claimId,
      p_user_id: user.id,
      p_transaction_id: `test:${claimId}`,
    });

    if (error) {
      return jsonResponse({ error: error.message }, 500);
    }

    return jsonResponse(data ?? { ok: false });
  } catch (e) {
    return jsonResponse(
      { error: e instanceof Error ? e.message : "finalize_failed" },
      500,
    );
  }
});
