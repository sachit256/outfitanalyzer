/** Mirror server discount logic (min ₹1 / 100 paise for Razorpay). */
export function applyDiscountPercent(amountPaise: number, discountPercent: number): number {
  const discounted = Math.round(amountPaise * (100 - discountPercent) / 100);
  return Math.max(discounted, 100);
}
