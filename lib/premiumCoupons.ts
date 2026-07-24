/**
 * Canonical Premium coupon catalog.
 * Source of truth for seeding + docs. Runtime validation always hits
 * `public.premium_coupons` via the validate-premium-coupon edge function.
 *
 * | Code       | Discount |
 * |------------|----------|
 * | WELCOME20  | 20%      |
 * | STYLE30    | 30%      |
 * | LAUNCH50   | 50%      |
 * | EARLYBIRD  | 40%      |
 */
export const PREMIUM_COUPON_CATALOG = [
  { code: "WELCOME20", discountPercent: 20, maxUses: 500, notes: "Welcome — 20% off Premium" },
  { code: "STYLE30", discountPercent: 30, maxUses: 200, notes: "Style promo — 30% off" },
  { code: "LAUNCH50", discountPercent: 50, maxUses: 100, notes: "Launch — 50% off" },
  { code: "EARLYBIRD", discountPercent: 40, maxUses: 150, notes: "Early bird — 40% off" },
] as const;

export type PremiumCouponCode = (typeof PREMIUM_COUPON_CATALOG)[number]["code"];
