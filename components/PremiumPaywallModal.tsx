import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Platform,
  TextInput,
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Check, Crown, Tag, X } from "lucide-react-native";
import { usePremium } from "@/context/PremiumContext";
import { PREMIUM_PLANS, type PremiumPlanId } from "@/lib/premiumPlans";
import {
  PREMIUM_PAYWALL_COPY,
  PREMIUM_PAYWALL_FEATURES,
} from "@/lib/premiumPaywall";
import {
  sessionToCheckoutOptions,
  validatePremiumCoupon,
  verifyPremiumPayment,
  type CouponPreview,
  type RazorpaySuccessPayload,
} from "@/lib/razorpay";
import { discountedPlanPrice } from "@/lib/premiumPricing";
import RazorpayCheckoutModal from "@/components/RazorpayCheckoutModal";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const ND = Platform.OS !== "web";

export type PremiumPaywallModalProps = {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
  /** Override hero title */
  title?: string;
  /** Override supporting line */
  subtitle?: string;
  /** Optional context chip (e.g. feature name that triggered the paywall) */
  contextLabel?: string;
};

/**
 * Reusable StyleSense Premium paywall.
 * Use from any screen: lock gates, profile upsell, out-of-credits → Premium, etc.
 */
export default function PremiumPaywallModal({
  visible,
  onClose,
  onSuccess,
  title = PREMIUM_PAYWALL_COPY.defaultTitle,
  subtitle = PREMIUM_PAYWALL_COPY.defaultSubtitle,
  contextLabel,
}: PremiumPaywallModalProps) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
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

  useEffect(() => {
    if (!visible) {
      setError(null);
      setCouponInput("");
      setAppliedCoupon(null);
      setCouponError(null);
      setActivating(false);
      return;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.08,
          duration: 1000,
          useNativeDriver: ND,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: ND,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [visible, pulseAnim]);

  const planPricing = (planId: PremiumPlanId) => {
    const plan = PREMIUM_PLANS.find((p) => p.id === planId)!;
    if (appliedCoupon) {
      const d = discountedPlanPrice(planId, appliedCoupon.discountPercent);
      return {
        display: d.finalDisplay,
        strikethrough: d.originalDisplay,
      };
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
      setCouponInput(preview.code);
    } catch (e) {
      setAppliedCoupon(null);
      setCouponError(e instanceof Error ? e.message : "Invalid coupon");
    } finally {
      setCouponApplying(false);
    }
  };

  // Keep discount correct when user switches Monthly ↔ Annual after applying
  useEffect(() => {
    if (!appliedCoupon) return;
    let cancelled = false;
    (async () => {
      try {
        const preview = await validatePremiumCoupon(selectedPlan, appliedCoupon.code);
        if (!cancelled) setAppliedCoupon(preview);
      } catch (e) {
        if (!cancelled) {
          setAppliedCoupon(null);
          setCouponError(e instanceof Error ? e.message : "Coupon no longer valid for this plan");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // Only revalidate when plan changes; appliedCoupon.code is the stable key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPlan]);

  const clearCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError(null);
  };

  const handlePay = async () => {
    setActivating(true);
    setError(null);
    try {
      const result = await purchasePremium(
        selectedPlan,
        appliedCoupon?.code ?? null,
      );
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
        setError(
          "Payment verification failed. Contact support if you were charged.",
        );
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

  const selectedPlanMeta = PREMIUM_PLANS.find((p) => p.id === selectedPlan)!;
  const selectedPricing = planPricing(selectedPlan);

  return (
    <>
      <Modal
        visible={visible && !isPremium}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={onClose}
      >
        <View style={s.overlay}>
          <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <LinearGradient
              colors={[colors.primary + "28", "transparent"]}
              style={s.sheetGlow}
              pointerEvents="none"
            />

            <View style={s.handle} />

            <TouchableOpacity
              style={s.closeBtn}
              onPress={onClose}
              activeOpacity={0.7}
              hitSlop={12}
            >
              <X size={18} color={colors.textSecondary} strokeWidth={2} />
            </TouchableOpacity>

            <ScrollView
              showsVerticalScrollIndicator={false}
              bounces={false}
              contentContainerStyle={s.scrollContent}
            >
              <View style={s.heroWrap}>
                <Animated.View
                  style={[s.crownCircle, { transform: [{ scale: pulseAnim }] }]}
                >
                  <LinearGradient
                    colors={[colors.primary + "33", colors.primary + "10"]}
                    style={s.crownGradient}
                  >
                    <Crown size={30} color={colors.primary} strokeWidth={1.6} />
                  </LinearGradient>
                </Animated.View>
              </View>

              {contextLabel ? (
                <View style={s.contextChip}>
                  <Text style={s.contextChipTxt}>{contextLabel}</Text>
                </View>
              ) : null}

              <Text style={s.title}>{title}</Text>
              <Text style={s.subtitle}>{subtitle}</Text>

              <View style={s.features}>
                {PREMIUM_PAYWALL_FEATURES.map(
                  ({ id, Icon, title: featureTitle, description }) => (
                    <View key={id} style={s.featureRow}>
                      <View style={s.featureIconWrap}>
                        <Icon size={16} color={colors.primary} strokeWidth={2} />
                      </View>
                      <View style={s.featureCopy}>
                        <Text style={s.featureTitle}>{featureTitle}</Text>
                        <Text style={s.featureDesc}>{description}</Text>
                      </View>
                      <View style={s.featureCheck}>
                        <Check size={12} color={colors.primary} strokeWidth={3} />
                      </View>
                    </View>
                  ),
                )}
              </View>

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
                      activeOpacity={0.85}
                    >
                      {plan.popular ? (
                        <View style={s.popularBadge}>
                          <Text style={s.popularTxt}>BEST VALUE</Text>
                        </View>
                      ) : null}
                      <Text
                        style={[s.planLabel, active && s.planLabelActive]}
                      >
                        {plan.label}
                      </Text>
                      {pricing.strikethrough ? (
                        <Text style={s.planPriceStrike}>
                          {pricing.strikethrough}
                        </Text>
                      ) : null}
                      <Text
                        style={[s.planPrice, active && s.planPriceActive]}
                      >
                        {pricing.display}
                      </Text>
                      <Text style={s.planPer}>{plan.per}</Text>
                      {plan.saving ? (
                        <View style={s.savingPill}>
                          <Text style={s.savingTxt}>{plan.saving}</Text>
                        </View>
                      ) : (
                        <View style={s.savingPillSpacer} />
                      )}
                      {active ? (
                        <View style={s.planSelectedDot}>
                          <Check size={11} color={colors.bg} strokeWidth={3} />
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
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
                  <TouchableOpacity
                    style={s.couponRemoveBtn}
                    onPress={clearCoupon}
                    activeOpacity={0.8}
                  >
                    <X size={16} color={colors.textSecondary} strokeWidth={2} />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[
                      s.couponApplyBtn,
                      couponApplying && s.couponApplyBtnLoading,
                    ]}
                    onPress={handleApplyCoupon}
                    disabled={couponApplying || !couponInput.trim()}
                    activeOpacity={0.85}
                  >
                    {couponApplying ? (
                      <View style={s.couponApplyLoadingRow}>
                        <ActivityIndicator color={colors.primary} size="small" />
                        <Text style={s.couponApplyTxt}>Applying…</Text>
                      </View>
                    ) : (
                      <Text style={s.couponApplyTxt}>Apply</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
              {appliedCoupon ? (
                <Text style={s.couponSuccess}>
                  {appliedCoupon.code} applied — {appliedCoupon.discountPercent}%
                  off
                </Text>
              ) : null}
              {couponError ? (
                <Text style={s.couponErrorTxt}>{couponError}</Text>
              ) : null}

              {error ? <Text style={s.errorTxt}>{error}</Text> : null}
            </ScrollView>

            <View style={s.footer}>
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
                    <Text style={s.ctaTxt}>
                      {PREMIUM_PAYWALL_COPY.cta} · {selectedPricing.display}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
              <Text style={s.legal}>
                {selectedPlanMeta.label} plan · {PREMIUM_PAYWALL_COPY.legal}
              </Text>
            </View>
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

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.82)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: colors.primary + "40",
    maxHeight: "94%",
    overflow: "hidden",
  },
  sheetGlow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 160,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.cardBorder,
    marginTop: 10,
    marginBottom: 4,
  },
  closeBtn: {
    position: "absolute",
    top: 14,
    right: 16,
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 12,
  },

  heroWrap: {
    alignItems: "center",
    marginTop: 12,
    marginBottom: 14,
  },
  crownCircle: {
    width: 72,
    height: 72,
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: colors.primary + "55",
  },
  crownGradient: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  contextChip: {
    alignSelf: "center",
    backgroundColor: colors.primary + "18",
    borderWidth: 1,
    borderColor: colors.primary + "40",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 10,
  },
  contextChipTxt: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primary,
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },

  title: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.textPrimary,
    textAlign: "center",
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 20,
    lineHeight: 20,
  },

  features: {
    gap: 10,
    marginBottom: 20,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  featureIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.primary + "15",
    borderWidth: 1,
    borderColor: colors.primary + "30",
    alignItems: "center",
    justifyContent: "center",
  },
  featureCopy: { flex: 1, gap: 2 },
  featureTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  featureDesc: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 16,
  },
  featureCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary + "22",
    alignItems: "center",
    justifyContent: "center",
  },

  plans: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  planCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    gap: 2,
    overflow: "hidden",
  },
  planCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + "0F",
  },
  popularBadge: {
    position: "absolute",
    top: 0,
    right: 0,
    backgroundColor: colors.primary,
    borderBottomLeftRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  popularTxt: {
    fontSize: 8,
    fontWeight: "800",
    color: colors.bg,
    letterSpacing: 0.5,
  },
  planLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textMuted,
    letterSpacing: 0.4,
    marginTop: 4,
  },
  planLabelActive: { color: colors.primary },
  planPriceStrike: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    textDecorationLine: "line-through",
  },
  planPrice: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  planPriceActive: { color: colors.primary },
  planPer: { fontSize: 11, color: colors.textMuted },
  savingPill: {
    marginTop: 6,
    backgroundColor: colors.success + "20",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: colors.success + "44",
  },
  savingPillSpacer: { height: 24, marginTop: 6 },
  savingTxt: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.success,
  },
  planSelectedDot: {
    position: "absolute",
    top: 10,
    left: 10,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  couponRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  couponInputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 12,
    height: 44,
  },
  couponInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  couponApplyBtn: {
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 16,
    minWidth: 88,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.primary + "55",
  },
  couponApplyBtnLoading: {
    opacity: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primary + "14",
  },
  couponApplyLoadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  couponApplyTxt: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.primary,
  },
  couponRemoveBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  couponSuccess: {
    fontSize: 12,
    color: colors.success,
    fontWeight: "600",
    marginBottom: 8,
  },
  couponErrorTxt: {
    fontSize: 12,
    color: colors.accent,
    marginBottom: 8,
  },
  errorTxt: {
    fontSize: 12,
    color: colors.accent,
    textAlign: "center",
    marginBottom: 8,
  },

  footer: {
    paddingHorizontal: 22,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.separator,
  },
  cta: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    height: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 10,
  },
  ctaDisabled: { opacity: 0.6 },
  ctaTxt: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.bg,
    letterSpacing: 0.1,
  },
  legal: {
    fontSize: 11,
    color: colors.textMuted,
    textAlign: "center",
    marginBottom: 4,
  },
});
}