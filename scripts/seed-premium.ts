/**
 * Grant Premium to a user by email (inserts a paid premium_orders row).
 *
 * Run:
 *   bun run seed:premium
 *
 * Env:
 *   SUPABASE_URL or EXPO_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY (required — bypasses RLS)
 *   PREMIUM_SEED_EMAIL (optional, default: info.davidaustin2@gmail.com)
 *   PREMIUM_SEED_PLAN   (optional, monthly | annual, default: annual)
 *   PREMIUM_SEED_EMAILS (optional, comma-separated list — overrides PREMIUM_SEED_EMAIL)
 */

import { createClient } from "@supabase/supabase-js";
import { getPremiumPlan, type PremiumPlanId } from "../lib/premiumPlans";

const url = process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const planId = (process.env.PREMIUM_SEED_PLAN ?? "annual") as PremiumPlanId;

const emails = (
  process.env.PREMIUM_SEED_EMAILS ??
  process.env.PREMIUM_SEED_EMAIL ??
  "info.davidaustin2@gmail.com"
)
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

if (!url || !serviceKey) {
  console.error("Set SUPABASE_URL (or EXPO_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

if (planId !== "monthly" && planId !== "annual") {
  console.error("PREMIUM_SEED_PLAN must be monthly or annual");
  process.exit(1);
}

if (!emails.length) {
  console.error("No emails to seed");
  process.exit(1);
}

const plan = getPremiumPlan(planId);
const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUserIdByEmail(targetEmail: string): Promise<string | null> {
  const adminAuth = admin.auth.admin as {
    getUserByEmail?: (e: string) => Promise<{ data: { user: { id: string } | null }; error: Error | null }>;
    listUsers: (opts?: { page?: number; perPage?: number }) => Promise<{
      data: { users: { id: string; email?: string }[] };
      error: Error | null;
    }>;
  };

  if (typeof adminAuth.getUserByEmail === "function") {
    const { data, error } = await adminAuth.getUserByEmail(targetEmail);
    if (error) throw error;
    return data.user?.id ?? null;
  }

  // Paginate — accounts may sit past the first page.
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await adminAuth.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((u) => u.email?.toLowerCase() === targetEmail);
    if (match) return match.id;
    if (data.users.length < 200) break;
  }
  return null;
}

async function grantPremium(email: string): Promise<void> {
  const userId = await findUserIdByEmail(email);
  if (!userId) {
    console.error(`No auth user found for ${email}. Sign up in the app first, then re-run.`);
    process.exitCode = 1;
    return;
  }

  const orderId = `seed_premium_${email.replace("@", "_at_")}`;
  const paymentId = `seed_payment_${userId}`;
  const paidAt = new Date().toISOString();

  const { data, error } = await admin
    .from("premium_orders")
    .upsert(
      {
        user_id: userId,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        plan: plan.id,
        amount_paise: plan.amountPaise,
        currency: plan.currency,
        status: "paid",
        paid_at: paidAt,
      },
      { onConflict: "razorpay_order_id" },
    )
    .select("id, plan, status, paid_at")
    .single();

  if (error) {
    console.error(`Premium seed failed for ${email}:`, error.message);
    process.exitCode = 1;
    return;
  }

  const { data: isPremium, error: premiumErr } = await admin.rpc("is_premium_active", {
    p_user_id: userId,
  });
  if (premiumErr) {
    console.warn(`Could not verify premium for ${email}:`, premiumErr.message);
  } else {
    console.log(`Verified is_premium_active(${email}): ${isPremium}`);
  }

  console.log(`Granted Premium (${plan.label}) to ${email}`);
  console.log(`  user_id:  ${userId}`);
  console.log(`  order_id: ${data.id}`);
  console.log(`  plan:     ${data.plan}`);
  console.log(`  paid_at:  ${data.paid_at}`);
  console.log(`  expires:  ${plan.durationDays} days from paid_at`);
}

for (const email of emails) {
  await grantPremium(email);
}
