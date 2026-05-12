import React, { useState, useRef, useEffect } from "react";
import {
  Modal, View, Text, StyleSheet, TouchableOpacity,
  ScrollView, ActivityIndicator, Animated, Platform,
} from "react-native";
import { Crown, X, Check, Sparkles, Zap, Camera, Star } from "lucide-react-native";
import colors from "@/constants/colors";
import { usePremium } from "@/context/PremiumContext";

const ND = Platform.OS !== "web";

const FEATURES = [
  { icon: Crown,    text: "Facial Aesthetics Report — 11-point AI analysis" },
  { icon: Sparkles, text: "Symmetry, proportions & feature scoring" },
  { icon: Star,     text: "Personalised improvement recommendations" },
  { icon: Camera,   text: "Photogenic potential assessment" },
  { icon: Zap,      text: "Priority AI processing" },
  { icon: Check,    text: "Exclusive features as they launch" },
];

const PLANS = [
  {
    id: "monthly" as const,
    label: "Monthly",
    price: "$9.99",
    per: "per month",
    popular: false,
    saving: null,
  },
  {
    id: "annual" as const,
    label: "Annual",
    price: "$59.99",
    per: "per year",
    popular: true,
    saving: "Save 50%",
  },
];

interface Props {
  visible:   boolean;
  onClose:   () => void;
  onSuccess: () => void;
}

export default function PremiumPaywallModal({ visible, onClose, onSuccess }: Props) {
  const [selectedPlan, setSelectedPlan] = useState<"monthly" | "annual">("annual");
  const [activating,   setActivating]   = useState(false);
  const { activatePremium } = usePremium();

  // Crown pulse animation
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim  = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.12, duration: 900, useNativeDriver: ND }),
        Animated.timing(pulseAnim, { toValue: 1.00, duration: 900, useNativeDriver: ND }),
      ])
    );
    const glow = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 1200, useNativeDriver: ND }),
        Animated.timing(glowAnim, { toValue: 0, duration: 1200, useNativeDriver: ND }),
      ])
    );
    pulse.start();
    glow.start();
    return () => { pulse.stop(); glow.stop(); };
  }, [visible]);

  const glowOpacity = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.45] });

  const handleActivate = async () => {
    setActivating(true);
    try {
      await activatePremium();
      onSuccess();
    } catch {
      /* silently ignore */
    } finally {
      setActivating(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent>
      <View style={s.overlay}>
        <View style={s.sheet}>
          {/* Close */}
          <TouchableOpacity style={s.closeBtn} onPress={onClose} activeOpacity={0.7}>
            <X size={18} color={colors.textSecondary} strokeWidth={2} />
          </TouchableOpacity>

          {/* Crown hero */}
          <View style={s.heroWrap}>
            <Animated.View style={[s.glowCircle, { opacity: glowOpacity }]} />
            <Animated.View style={[s.crownCircle, { transform: [{ scale: pulseAnim }] }]}>
              <Crown size={32} color={colors.primary} strokeWidth={1.5} />
            </Animated.View>
          </View>

          <Text style={s.title}>StyleSense Premium</Text>
          <Text style={s.subtitle}>Unlock your complete aesthetic potential</Text>

          {/* Feature list */}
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

          {/* Plan selector */}
          <View style={s.plans}>
            {PLANS.map(plan => {
              const active = selectedPlan === plan.id;
              return (
                <TouchableOpacity
                  key={plan.id}
                  style={[s.planCard, active && s.planCardActive]}
                  onPress={() => setSelectedPlan(plan.id)}
                  activeOpacity={0.8}
                >
                  {plan.popular && (
                    <View style={s.popularBadge}>
                      <Text style={s.popularTxt}>BEST VALUE</Text>
                    </View>
                  )}
                  <Text style={[s.planLabel, active && s.planLabelActive]}>{plan.label}</Text>
                  <Text style={[s.planPrice, active && s.planPriceActive]}>{plan.price}</Text>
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

          {/* CTA */}
          <TouchableOpacity
            style={[s.cta, activating && s.ctaDisabled]}
            onPress={handleActivate}
            disabled={activating}
            activeOpacity={0.85}
          >
            {activating ? (
              <ActivityIndicator color={colors.bg} size="small" />
            ) : (
              <>
                <Crown size={16} color={colors.bg} strokeWidth={2.5} />
                <Text style={s.ctaTxt}>Start Free Trial</Text>
              </>
            )}
          </TouchableOpacity>

          <Text style={s.legal}>Cancel anytime · No commitment · Instant access</Text>
        </View>
      </View>
    </Modal>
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

  plans:         { flexDirection: "row", gap: 12, marginBottom: 22 },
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

  cta:        { backgroundColor: colors.primary, borderRadius: 16, height: 54, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 14 },
  ctaDisabled:{ opacity: 0.6 },
  ctaTxt:     { fontSize: 16, fontWeight: "800" as const, color: colors.bg, letterSpacing: 0.2 },
  legal:      { fontSize: 11, color: colors.textMuted, textAlign: "center" },
});
