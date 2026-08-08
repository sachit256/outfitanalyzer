import React, { useMemo, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  Crown, ChevronRight,
  Droplets, Palette, Ruler, Shirt, CalendarDays, Scissors, ScanFace,
  Wand2, Sparkles, User, Layers,
} from "lucide-react-native";
import { usePremium } from "@/context/PremiumContext";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import { getPremiumPlan } from "@/lib/premiumPlans";
import ScreenHeader from "@/components/ScreenHeader";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

function buildPremiumFeatures(colors: AppColors) {
  return [
  {
    id: "hair-tryon",
    Icon: Scissors,
    color: colors.primary,
    title: "Hair Try-On",
    desc: "See new cuts & styles on your own photo 1 free try included",
    route: "/studio/hair" as const,
    available: true,
  },
  {
    id: "hair-color",
    Icon: Palette,
    color: "#F472B6",
    title: "Hair Color Try-On",
    desc: "Try natural & fashion shades on you 1 free try included",
    route: "/studio/hair-color" as const,
    available: true,
  },
  {
    id: "outfit-on-you",
    Icon: Shirt,
    color: "#FB923C",
    title: "Outfit on You",
    desc: "Paste a product link and see the outfit on your photo",
    route: "/studio/outfit" as const,
    available: true,
  },
  {
    id: "celebrity-look",
    Icon: Crown,
    color: "#FBBF24",
    title: "Celebrity Look",
    desc: "Red-carpet dupes, shopping links & the look tried on you",
    route: "/celebrity" as const,
    available: true,
  },
  // {
  //   id: "restyle",
  //   Icon: Wand2,
  //   color: "#A78BFA",
  //   title: "AI Outfit Restyle",
  //   desc: "Edit any analyzed outfit with a prompt — face stays identical",
  //   route: "/analyze" as const,
  //   available: true,
  // },
  // {
  //   id: "enhancements",
  //   Icon: Sparkles,
  //   color: "#34D399",
  //   title: "AI Enhancement Looks",
  //   desc: "Generate before/after previews of styling upgrades",
  //   route: "/analyze" as const,
  //   available: true,
  // },
  // {
  //   id: "wardrobe-tryon",
  //   Icon: User,
  //   color: "#E879F9",
  //   title: "Wardrobe Try-On",
  //   desc: "Preview yourself wearing any piece from your digital closet",
  //   route: "/(tabs)/wardrobe" as const,
  //   available: true,
  // },
  // {
  //   id: "facial-report",
  //   Icon: ScanFace,
  //   color: "#60A5FA",
  //   title: "Facial Aesthetics Report",
  //   desc: "11-point AI face analysis symmetry, proportions, skin & more",
  //   route: "/facial-report" as const,
  //   available: true,
  // },
  // {
  //   id: "skin-analysis",
  //   Icon: Droplets,
  //   color: "#38BDF8",
  //   title: "Skin Analysis & Consultation",
  //   desc: "AI skin type, tone & texture assessment with a custom skincare routine",
  //   route: "/skin-analysis" as const,
  //   available: true,
  // },
  {
    id: "colour-season",
    Icon: Palette,
    color: "#F87171",
    title: "Colour Season Analysis",
    desc: "Discover your personal colour season and most flattering palette",
    route: null,
    available: false,
  },
  {
    id: "body-type",
    Icon: Ruler,
    color: "#A78BFA",
    title: "Body Type Analysis",
    desc: "Identify your body shape and unlock styling tips for your proportions",
    route: null,
    available: false,
  },
  {
    id: "wardrobe-stylist",
    Icon: Layers,
    color: "#FB923C",
    title: "AI Wardrobe Stylist",
    desc: "AI builds complete outfit combinations from your wardrobe items",
    route: null,
    available: false,
  },
  {
    id: "occasion-planner",
    Icon: CalendarDays,
    color: "#E879F9",
    title: "Occasion Outfit Planner",
    desc: "Perfect outfit plans for any event, date, meeting, or occasion",
    route: null,
    available: false,
  },
  ] as const;
}

const MONTHLY_PRICE = getPremiumPlan("monthly").priceDisplay;

export default function PremiumScreen() {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const PREMIUM_FEATURES = React.useMemo(() => buildPremiumFeatures(colors), [colors]);
  const { isPremium } = usePremium();
  const [showPaywall, setShowPaywall] = useState(false);

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      <ScreenHeader
        title="StyleSense Premium"
        subtitle="AI-powered beauty & style tools"
        dense
        rightContent={
          isPremium ? (
            <View style={s.activePill}>
              <Crown size={10} color={colors.primary} strokeWidth={2.5} />
              <Text style={s.activePillTxt}>ACTIVE</Text>
            </View>
          ) : null
        }
      />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Upgrade banner — non-premium */}
        {!isPremium && (
          <TouchableOpacity style={s.upgradeBanner} onPress={() => setShowPaywall(true)} activeOpacity={0.88}>
            <View style={s.upgradeBannerGlow} />
            <View style={s.upgradeBannerLeft}>
              <View style={s.upgradeCrownWrap}>
                <Crown size={24} color={colors.bg} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.upgradeBannerTitle}>Unlock StyleSense Premium</Text>
                <Text style={s.upgradeBannerSub}>{`9 AI tools · from ${MONTHLY_PRICE}/mo`}</Text>
              </View>
            </View>
            <View style={s.upgradeCTA}>
              <Text style={s.upgradeCTATxt}>Unlock</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Status bar — premium active */}
        {isPremium && (
          <View style={s.statusBar}>
            <View style={s.statusBarGlow} />
            <Crown size={14} color={colors.primary} strokeWidth={2} />
            <Text style={s.statusBarTxt}>Premium Active</Text>
            <View style={s.statusDot} />
            <Text style={s.statusBarSub}>All 9 tools unlocked</Text>
          </View>
        )}

        {/* Section label */}
        <Text style={s.sectionLabel}>AI TOOLS</Text>

        {/* Feature list */}
        <View style={s.featureList}>
          {PREMIUM_FEATURES.map((feat, i) => (
            <TouchableOpacity
              key={feat.id}
              style={[s.featureRow, i > 0 && s.featureRowBorder, !feat.available && s.featureRowDimmed]}
              onPress={() => {
                if (!isPremium) { setShowPaywall(true); return; }
                if (feat.available && feat.route) router.push(feat.route as any);
              }}
              activeOpacity={0.78}
            >
              <View style={[
                s.featureIcon,
                { backgroundColor: (feat.available ? feat.color : "#444") + "18", borderColor: (feat.available ? feat.color : "#444") + "30" },
              ]}>
                <feat.Icon size={18} color={feat.available ? feat.color : colors.textMuted} strokeWidth={1.8} />
              </View>

              <View style={s.featureText}>
                <Text style={[s.featureTitle, !feat.available && s.featureTitleMuted]}>
                  {feat.title}
                </Text>
                <Text style={s.featureDesc}>{feat.desc}</Text>
              </View>

              {feat.available ? (
                <ChevronRight size={16} color={isPremium ? feat.color : colors.textMuted} strokeWidth={2} />
              ) : (
                <View style={s.soonPill}>
                  <Text style={s.soonPillTxt}>SOON</Text>
                </View>
              )}

              {/* Lock overlay for non-premium */}
              {!isPremium && i > 0 && (
                <View style={StyleSheet.absoluteFill} />
              )}
            </TouchableOpacity>
          ))}
        </View>

        <Text style={s.footerNote}>
          New AI tools are added regularly. Premium subscribers get early access to every new feature.
        </Text>
      </ScrollView>

      <PremiumPaywallModal
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onSuccess={() => setShowPaywall(false)}
      />
    </SafeAreaView>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll:    { paddingHorizontal: 20, paddingBottom: 48 },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.cardBorder,
    gap: 10,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 11,
    backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.cardBorder,
    alignItems: "center", justifyContent: "center",
  },
  headerCenter: { flex: 1, alignItems: "center" },
  headerTitle:  { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.2 },
  headerSub:    { fontSize: 11, color: colors.textMuted, marginTop: 1 },

  activePill: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: colors.primary + "18",
    borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4,
    borderWidth: 1, borderColor: colors.primary + "40",
  },
  activePillTxt: { fontSize: 9, fontWeight: "800" as const, color: colors.primary, letterSpacing: 0.8 },

  upgradeBanner: {
    backgroundColor: colors.primary, borderRadius: 20,
    padding: 18, flexDirection: "row", alignItems: "center",
    gap: 14, marginTop: 20, marginBottom: 8, overflow: "hidden" as const,
  },
  upgradeBannerGlow: {
    position: "absolute" as const, top: -24, right: -24,
    width: 110, height: 110, borderRadius: 55,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  upgradeBannerLeft:  { flex: 1, flexDirection: "row", alignItems: "center", gap: 14 },
  upgradeCrownWrap:   { width: 48, height: 48, borderRadius: 15, backgroundColor: "rgba(0,0,0,0.18)", alignItems: "center", justifyContent: "center" },
  upgradeBannerTitle: { fontSize: 14, fontWeight: "800" as const, color: colors.bg, letterSpacing: -0.2 },
  upgradeBannerSub:   { fontSize: 11, color: colors.bg + "CC", marginTop: 3 },
  upgradeCTA:         { backgroundColor: colors.bg, borderRadius: 11, paddingHorizontal: 16, paddingVertical: 9 },
  upgradeCTATxt:      { fontSize: 13, fontWeight: "800" as const, color: colors.primary },

  statusBar: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: colors.primary + "0D",
    borderRadius: 14, borderWidth: 1, borderColor: colors.primary + "33",
    paddingHorizontal: 16, paddingVertical: 12,
    marginTop: 20, marginBottom: 8, overflow: "hidden" as const,
  },
  statusBarGlow: { position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.primary, opacity: 0.04 },
  statusBarTxt:  { fontSize: 13, fontWeight: "700" as const, color: colors.primary },
  statusDot:     { width: 3, height: 3, borderRadius: 1.5, backgroundColor: colors.textMuted },
  statusBarSub:  { fontSize: 12, color: colors.textMuted },

  sectionLabel: {
    fontSize: 11, fontWeight: "800" as const, color: colors.textMuted,
    letterSpacing: 2, marginTop: 22, marginBottom: 10,
  },

  featureList:      { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" as const },
  featureRow:       { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 16, gap: 14, position: "relative" as const },
  featureRowBorder: { borderTopWidth: 1, borderTopColor: colors.separator },
  featureRowDimmed: { opacity: 0.6 },
  featureIcon:      { width: 44, height: 44, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  featureText:      { flex: 1, gap: 3 },
  featureTitle:     { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
  featureTitleMuted:{ color: colors.textSecondary },
  featureDesc:      { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  soonPill:         { backgroundColor: colors.cardBorder, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 4 },
  soonPillTxt:      { fontSize: 9, fontWeight: "700" as const, color: colors.textMuted, letterSpacing: 0.5 },

  footerNote: {
    fontSize: 12, color: colors.textMuted, textAlign: "center",
    lineHeight: 18, marginTop: 20, paddingHorizontal: 10,
  },
});
}