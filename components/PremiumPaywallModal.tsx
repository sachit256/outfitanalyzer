import React, { useState, useRef, useEffect } from "react";
import {
  Modal, View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, Animated, Platform, TextInput,
} from "react-native";
import { Crown, X, Check, Droplets, Gauge, Scissors, Wand2, Tag } from "lucide-react-native";
import colors from "@/constants/colors";
import { usePremium } from "@/context/PremiumContext";
import { PREMIUM_PLANS, type PremiumPlanId } from "@/lib/premiumPlans";
import {
  sessionToCheckoutOptions,
  validatePremiumCoupon,
  verifyPremiumPayment,
  type CouponPreview,
  type RazorpaySuccessPayload,
} from "@/lib/razorpay";
import { discountedPlanPrice, formatInrPaise } from "@/lib/premiumPricing";
import RazorpayCheckoutModal from "@/components/RazorpayCheckoutModal";

const ND = Platform.OS !== "web";

const FEATURES = [
  { icon: Scissors, text: "Unlimited AI try-ons — hair, color, outfits & celebrity looks" },
  { icon: Wand2,    text: "AI Outfit Restyle & Enhancement Looks on every analysis" },
  { icon: Crown,    text: "Wardrobe Try-On — see yourself in any saved piece" },
  { icon: Droplets, text: "Facial Aesthetics Report & Skin Analysis with routine" },
  { icon: Gauge,    text: "Priority AI processing" },
  { icon: Check,    text: "New AI tools included as they launch" },
];

interface Props {
  visible:   boolean;
  onClose:   () => void;
  onSuccess: () => void;
}

export default function PremiumPaywallModal({ visible, onClose, onSuccess }: Props) {
  const [selectedPlan, setSelectedPlan] = useState<PremiumPlanId>("annual");
  const [activating, setActivating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponPreview | null>(null);
  const [couponApplying, setCouponApplying] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const {
    purchasePremium,
    refresh,
    isPremium,
    nativeCheckoutSession,
    clearNativeCheckout,
  } = usePremium();

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim  = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      setError(null);
      setCouponInput("");
      setAppliedCoupon(null);
      setCouponError(null);
      return;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.12, duration: 900, useNativeDriver: ND }),
        Animated.timing(pulseAnim, { toValue: 1.00, duration: 900, useNativeDriver: ND }),
      ]),
    );
    const glow = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 1200, useNativeDriver: ND }),
        Animated.timing(glowAnim, { toValue: 0, duration: 1200, useNativeDriver: ND }),
      ]),
    );
    pulse.start();
    glow.start();
    return () => { pulse.stop(); glow.stop(); };
  }, [visible, pulseAnim, glowAnim]);

  const glowOpacity = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.45] });

  const planPricing = (planId: PremiumPlanId) => {
    const plan = PREMIUM_PLANS.find((p) => p.id === planId)!;
    if (appliedCoupon && planId === selectedPlan) {
      return {
        display: formatInrPaise(appliedCoupon.finalAmountPaise),
        strikethrough: plan.priceDisplay,
      };
    }
    if (appliedCoupon) {
      const d = discountedPlanPrice(planId, appliedCoupon.discountPercent);
      return { display: d.finalDisplay, strikethrough: d.originalDisplay };
    }
    return { display: plan.priceDisplay, strikethrough: null as string | null };
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) {
      setCouponError("Enter a coupon code");
      return;
    }
    setCouponApplying(true);
    setCouponError(null);
    try {
      const preview = await validatePremiumCoupon(selectedPlan, code);
      setAppliedCoupon(preview);
    } catch (e) {
      setAppliedCoupon(null);
      setCouponError(e instanceof Error ? e.message : "Invalid coupon");
    } finally {
      setCouponApplying(false);
    }
  };

  const clearCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError(null);
  };

  const handlePay = async () => {
    setActivating(true);
    setError(null);
    try {
      const result = await purchasePremium(selectedPlan, appliedCoupon?.code ?? null);
      if (!result.success) {
        setError(result.error ?? "Payment could not be started");
        return;
      }
      if (Platform.OS === "web") {
        onSuccess();
        onClose();
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setActivating(false);
    }
  };

  const finishPayment = async (payload: RazorpaySuccessPayload) => {
    setActivating(true);
    setError(null);
    try {
      const plan = nativeCheckoutSession?.plan ?? selectedPlan;
      const ok = await verifyPremiumPayment(plan, payload);
      if (!ok) {
        setError("Payment verification failed. Contact support if you were charged.");
        return;
      }
      await refresh();
      clearNativeCheckout();
      onSuccess();
      onClose();
    } catch {
      setError("Could not verify payment");
    } finally {
      setActivating(false);
    }
  };

  const checkoutOptions = nativeCheckoutSession
    ? sessionToCheckoutOptions(nativeCheckoutSession, colors.primary)
    : null;

  return (
    <>
      <Modal
        visible={visible && !isPremium}
        animationType="slide"
        transparent
        statusBarTranslucent
      >
        <View style={s.overlay}>
          <View style={s.sheet}>
            <TouchableOpacity style={s.closeBtn} onPress={onClose} activeOpacity={0.7}>
              <X size={18} color={colors.textSecondary} strokeWidth={2} />
            </TouchableOpacity>

            <View style={s.heroWrap}>
              {/* <Animated.View style={[s.glowCircle, { opacity: glowOpacity }]} /> */}
              <Animated.View style={[s.crownCircle, { transform: [{ scale: pulseAnim }] }]}>
                <Crown size={32} color={colors.primary} strokeWidth={1.5} />
              </Animated.View>
            </View>

            <Text style={s.title}>StyleSense Premium</Text>
            <Text style={s.subtitle}>Every AI generation tool, one subscription</Text>

            <View style={s.features}>
              {FEATURES.map(({ icon: Icon, text }, i) => (
                <View key={i} style={s.featureRow}>
                  <View style={s.featureIconWrap}>
                    <Icon size={13} color={colors.primary} strokeWidth={2} />
                  </View>
                  <Text style={s.featureText}>{text}</Text>
                </View>
              ))}
            </View>

            <View style={s.couponRow}>
              <View style={s.couponInputWrap}>
                <Tag size={14} color={colors.textMuted} strokeWidth={2} />
                <TextInput
                  style={s.couponInput}
                  placeholder="Coupon code"
                  placeholderTextColor={colors.textMuted}
                  value={couponInput}
                  onChangeText={(t) => {
                    setCouponInput(t.toUpperCase());
                    if (appliedCoupon) setAppliedCoupon(null);
                    setCouponError(null);
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  editable={!appliedCoupon}
                />
              </View>
              {appliedCoupon ? (
                <TouchableOpacity style={s.couponRemoveBtn} onPress={clearCoupon} activeOpacity={0.8}>
                  <X size={16} color={colors.textSecondary} strokeWidth={2} />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[s.couponApplyBtn, couponApplying && s.couponApplyBtnOff]}
                  onPress={handleApplyCoupon}
                  disabled={couponApplying}
                  activeOpacity={0.85}
                >
                  {couponApplying ? (
                    <ActivityIndicator color={colors.bg} size="small" />
                  ) : (
                    <Text style={s.couponApplyTxt}>Apply</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
            {appliedCoupon ? (
              <Text style={s.couponSuccess}>
                {appliedCoupon.code} applied — {appliedCoupon.discountPercent}% off
              </Text>
            ) : null}
            {couponError ? <Text style={s.couponErrorTxt}>{couponError}</Text> : null}

            <View style={s.plans}>
              {PREMIUM_PLANS.map((plan) => {
                const active = selectedPlan === plan.id;
                const pricing = planPricing(plan.id);
                return (
                  <TouchableOpacity
                    key={plan.id}
                    style={[s.planCard, active && s.planCardActive]}
                    onPress={() => {
                      setSelectedPlan(plan.id);
                      if (appliedCoupon) {
                        setAppliedCoupon(null);
                        setCouponError(null);
                      }
                    }}
                    activeOpacity={0.8}
                  >
                    {plan.popular && (
                      <View style={s.popularBadge}>
                        <Text style={s.popularTxt}>BEST VALUE</Text>
                      </View>
                    )}
                    <Text style={[s.planLabel, active && s.planLabelActive]}>{plan.label}</Text>
                    {pricing.strikethrough ? (
                      <Text style={s.planPriceStrike}>{pricing.strikethrough}</Text>
                    ) : null}
                    <Text style={[s.planPrice, active && s.planPriceActive]}>{pricing.display}</Text>
                    <Text style={s.planPer}>{plan.per}</Text>
                    {plan.saving && (
                      <View style={s.savingPill}>
                        <Text style={s.savingTxt}>{plan.saving}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {error ? <Text style={s.errorTxt}>{error}</Text> : null}

            <TouchableOpacity
              style={[s.cta, activating && s.ctaDisabled]}
              onPress={handlePay}
              disabled={activating}
              activeOpacity={0.85}
            >
              {activating ? (
                <ActivityIndicator color={colors.bg} size="small" />
              ) : (
                <>
                  <Crown size={16} color={colors.bg} strokeWidth={2.5} />
                  <Text style={s.ctaTxt}>Pay with Razorpay</Text>
                </>
              )}
            </TouchableOpacity>

            <Text style={s.legal}>Secure payment via Razorpay · UPI, cards & wallets</Text>
          </View>
        </View>
      </Modal>

      <RazorpayCheckoutModal
        visible={!!nativeCheckoutSession && !!checkoutOptions}
        options={checkoutOptions}
        onSuccess={finishPayment}
        onDismiss={clearNativeCheckout}
        onError={(msg) => {
          setError(msg);
          clearNativeCheckout();
        }}
      />
    </>
  );
}

const s = StyleSheet.create({
  overlay:  { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  sheet:    { backgroundColor: "#0F0F0F", borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.primary + "33", paddingHorizontal: 24, paddingBottom: 40, paddingTop: 20 },
  closeBtn: { position: "absolute", top: 16, right: 20, width: 34, height: 34, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center", zIndex: 10 },

  heroWrap:    { alignItems: "center", marginTop: 20, marginBottom: 18 },
  glowCircle:  { position: "absolute", width: 120, height: 120, borderRadius: 60, backgroundColor: colors.primary },
  crownCircle: { width: 76, height: 76, borderRadius: 24, backgroundColor: colors.primary + "18", borderWidth: 1.5, borderColor: colors.primary + "55", alignItems: "center", justifyContent: "center" },

  title:    { fontSize: 24, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.5 },
  subtitle: { fontSize: 14, color: colors.textMuted, textAlign: "center", marginTop: 6, marginBottom: 20 },

  features:       { gap: 11, marginBottom: 22 },
  featureRow:     { flexDirection: "row", alignItems: "center", gap: 12 },
  featureIconWrap:{ width: 28, height: 28, borderRadius: 9, backgroundColor: colors.primary + "15", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center" },
  featureText:    { flex: 1, fontSize: 13.5, color: colors.textSecondary, fontWeight: "500" as const },

  couponRow:       { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  couponInputWrap: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: colors.card, borderRadius: 12, borderWidth: 1,
    borderColor: colors.cardBorder, paddingHorizontal: 12, height: 44,
  },
  couponInput:     { flex: 1, fontSize: 14, fontWeight: "600" as const, color: colors.textPrimary },
  couponApplyBtn:  {
    backgroundColor: colors.card, borderRadius: 12, paddingHorizontal: 16, height: 44,
    alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.primary + "55",
  },
  couponApplyBtnOff: { opacity: 0.6 },
  couponApplyTxt:  { fontSize: 13, fontWeight: "800" as const, color: colors.primary },
  couponRemoveBtn: {
    width: 44, height: 44, borderRadius: 12, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center",
  },
  couponSuccess:   { fontSize: 12, color: colors.success, fontWeight: "600" as const, marginBottom: 10 },
  couponErrorTxt:  { fontSize: 12, color: "#F87171", marginBottom: 10 },

  plans:         { flexDirection: "row", gap: 12, marginBottom: 14 },
  planPriceStrike: {
    fontSize: 13, fontWeight: "600" as const, color: colors.textMuted,
    textDecorationLine: "line-through", marginTop: 2,
  },
  planCard:      { flex: 1, backgroundColor: colors.card, borderRadius: 16, padding: 14, alignItems: "center", borderWidth: 1.5, borderColor: colors.cardBorder, gap: 3, position: "relative" as const, overflow: "hidden" },
  planCardActive:{ borderColor: colors.primary, backgroundColor: colors.primary + "0C" },
  popularBadge:  { position: "absolute" as const, top: 0, right: 0, backgroundColor: colors.primary, borderBottomLeftRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  popularTxt:    { fontSize: 8, fontWeight: "800" as const, color: colors.bg, letterSpacing: 0.5 },
  planLabel:     { fontSize: 12, fontWeight: "700" as const, color: colors.textMuted, letterSpacing: 0.5 },
  planLabelActive:{ color: colors.primary },
  planPrice:     { fontSize: 26, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.5 },
  planPriceActive:{ color: colors.primary },
  planPer:       { fontSize: 11, color: colors.textMuted },
  savingPill:    { marginTop: 4, backgroundColor: colors.success + "20", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: colors.success + "44" },
  savingTxt:     { fontSize: 10, fontWeight: "700" as const, color: colors.success },

  errorTxt: { fontSize: 12, color: "#F87171", textAlign: "center", marginBottom: 10 },

  cta:        { backgroundColor: colors.primary, borderRadius: 16, height: 54, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 14 },
  ctaDisabled:{ opacity: 0.6 },
  ctaTxt:     { fontSize: 16, fontWeight: "800" as const, color: colors.bg, letterSpacing: 0.2 },
  legal:      { fontSize: 11, color: colors.textMuted, textAlign: "center" },
});
