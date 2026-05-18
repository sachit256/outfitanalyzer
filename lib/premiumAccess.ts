import { supabase } from "@/supabase/client";
import { getPremiumPlan, type PremiumPlanId } from "@/lib/premiumPlans";

type PaidOrder = {
  paid_at: string | null;
  plan: string;
};

/** Authoritative premium check — paid row in DB, not user_metadata alone. */
export async function fetchPremiumActive(userId: string): Promise<boolean> {
  const { data: orders, error } = await supabase
    .from("premium_orders")
    .select("paid_at, plan")
    .eq("user_id", userId)
    .eq("status", "paid")
    .order("paid_at", { ascending: false });

  if (error || !orders?.length) return false;

  const now = Date.now();
  for (const order of orders as PaidOrder[]) {
    if (!order.paid_at) continue;
    let planId: PremiumPlanId;
    try {
      planId = order.plan as PremiumPlanId;
      getPremiumPlan(planId);
    } catch {
      continue;
    }
    const until = new Date(order.paid_at);
    until.setDate(until.getDate() + getPremiumPlan(planId).durationDays);
    if (until.getTime() > now) return true;
  }
  return false;
}
