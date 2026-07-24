export type PremiumPlanId = "monthly" | "annual";

export type PremiumPlan = {
  id: PremiumPlanId;
  label: string;
  priceDisplay: string;
  per: string;
  amountPaise: number;
  currency: "INR";
  popular: boolean;
  saving: string | null;
  durationDays: number;
};

/** Monthly ₹199. Annual ₹1,099. */
const MONTHLY_PAISE = 19900;
const ANNUAL_PAISE = 109900;

/** Razorpay amounts in INR paise (₹1 = 100 paise). Keep in sync with supabase/functions/_shared/razorpay.ts */
export const PREMIUM_PLANS: PremiumPlan[] = [
  {
    id: "monthly",
    label: "Monthly",
    priceDisplay: "₹199",
    per: "per month",
    amountPaise: MONTHLY_PAISE,
    currency: "INR",
    popular: false,
    saving: null,
    durationDays: 30,
  },
  {
    id: "annual",
    label: "Annual",
    priceDisplay: "₹1,099",
    per: "per year",
    amountPaise: ANNUAL_PAISE,
    currency: "INR",
    popular: true,
    saving: "Save 54%",
    durationDays: 365,
  },
];

export function getPremiumPlan(planId: PremiumPlanId): PremiumPlan {
  const plan = PREMIUM_PLANS.find((p) => p.id === planId);
  if (!plan) throw new Error(`Unknown plan: ${planId}`);
  return plan;
}
