import { applyDiscountPercent } from "@/lib/couponMath";
import type { PremiumPlanId } from "@/lib/premiumPlans";
import { getPremiumPlan } from "@/lib/premiumPlans";

export function formatInrPaise(paise: number): string {
  const rupees = paise / 100;
  const formatted = rupees.toLocaleString("en-IN", {
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  });
  return `₹${formatted}`;
}

export function discountedPlanPrice(
  planId: PremiumPlanId,
  discountPercent: number,
): { originalPaise: number; finalPaise: number; originalDisplay: string; finalDisplay: string } {
  const plan = getPremiumPlan(planId);
  const finalPaise = applyDiscountPercent(plan.amountPaise, discountPercent);
  return {
    originalPaise: plan.amountPaise,
    finalPaise,
    originalDisplay: plan.priceDisplay,
    finalDisplay: formatInrPaise(finalPaise),
  };
}
