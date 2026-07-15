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

/** Razorpay amounts in INR paise (₹1 = 100 paise). */
export const PREMIUM_PLANS: PremiumPlan[] = [
  {
    id: "monthly",
    label: "Monthly",
    priceDisplay: "₹499",
    per: "per month",
    amountPaise: 49900,
    currency: "INR",
    popular: false,
    saving: null,
    durationDays: 30,
  },
  {
    id: "annual",
    label: "Annual",
    priceDisplay: "₹2,999",
    per: "per year",
    amountPaise: 299900,
    currency: "INR",
    popular: true,
    saving: "Save 50%",
    durationDays: 365,
  },
];

export function getPremiumPlan(planId: PremiumPlanId): PremiumPlan {
  const plan = PREMIUM_PLANS.find((p) => p.id === planId);
  if (!plan) throw new Error(`Unknown plan: ${planId}`);
  return plan;
}
