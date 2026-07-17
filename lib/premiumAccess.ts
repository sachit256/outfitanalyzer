import { supabase } from "@/supabase";

/**
 * Authoritative premium check via Postgres SECURITY DEFINER RPC.
 * Client never decides expiry from local date math on orders alone.
 */
export async function fetchPremiumActive(_userId?: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("get_entitlement_snapshot");
    if (error) throw error;
    const payload = data as { ok?: boolean; is_premium?: boolean } | null;
    return Boolean(payload?.ok && payload.is_premium);
  } catch {
    // Fallback: is_premium_active only (no credits side effects needed)
    try {
      const { data, error } = await supabase.rpc("is_premium_active");
      if (error) throw error;
      return Boolean(data);
    } catch {
      return false;
    }
  }
}
