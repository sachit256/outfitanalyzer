import React, { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Clock, AlertTriangle, Scale, Sparkles, CheckCircle2 } from "lucide-react-native";
import { FadeSlideIn, HeroSwap, PressScale } from "@/components/StudioMotion";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";
import {
  computeWardrobeInsights,
  type WardrobeInsightItem,
  type WardrobeInsightType,
} from "@/lib/wardrobeInsights";

function insightMeta(colors: AppColors): Record<WardrobeInsightType, { Icon: typeof Clock; accent: string; kicker: string }> {
  return {
    staleness: { Icon: Clock, accent: colors.primary, kicker: "OVERLOOKED PIECE" },
    gap: { Icon: AlertTriangle, accent: colors.warning, kicker: "CLOSET GAP" },
    balance: { Icon: Scale, accent: colors.purple, kicker: "CATEGORY BALANCE" },
    growing: { Icon: Sparkles, accent: colors.primary, kicker: "GETTING STARTED" },
    balanced: { Icon: CheckCircle2, accent: colors.success, kicker: "SOLID BALANCE" },
  };
}

type WardrobeIntelligenceCardProps = {
  items: WardrobeInsightItem[];
  autoAdvanceMs?: number;
};

/** Compact rotating card surfacing one engaging, closet-specific observation at a time. */
export function WardrobeIntelligenceCard({ items, autoAdvanceMs = 6000 }: WardrobeIntelligenceCardProps) {
  const st = useThemedStyles(createstStyles);
  const { colors } = useTheme();
  const INSIGHT_META = useMemo(() => insightMeta(colors), [colors]);
  const insights = useMemo(() => computeWardrobeInsights(items), [items]);
  const [index, setIndex] = useState(0);
  const [restartTick, setRestartTick] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [insights.length]);

  useEffect(() => {
    if (insights.length <= 1) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % insights.length), autoAdvanceMs);
    return () => clearInterval(id);
  }, [insights.length, autoAdvanceMs, restartTick]);

  if (insights.length === 0) return null;
  const current = insights[Math.min(index, insights.length - 1)];
  const meta = INSIGHT_META[current.type];
  const Icon = meta.Icon;

  return (
    <FadeSlideIn delay={80}>
      <PressScale
        haptic
        onPress={() => {
          setIndex((i) => (i + 1) % insights.length);
          setRestartTick((t) => t + 1);
        }}
        containerStyle={st.card}
        style={st.cardInner}
      >
        <View style={[st.iconWrap, { backgroundColor: meta.accent + "14", borderColor: meta.accent + "2A" }]}>
          <Icon size={19} color={meta.accent} strokeWidth={1.7} />
        </View>
        <HeroSwap swapKey={current.id} direction={1} style={st.body}>
          <Text style={st.kicker}>{meta.kicker}</Text>
          <Text style={st.title} numberOfLines={1}>{current.title}</Text>
          <Text style={st.text} numberOfLines={2}>{current.body}</Text>
        </HeroSwap>
        {insights.length > 1 ? (
          <View style={st.dotsCol}>
            {insights.map((ins, i) => (
              <View key={ins.id} style={[st.dot, i === index && { backgroundColor: meta.accent }]} />
            ))}
          </View>
        ) : null}
      </PressScale>
    </FadeSlideIn>
  );
}

function createstStyles(colors: AppColors) {
  return StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  cardInner: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, gap: 2 },
  kicker: { fontSize: 9, fontWeight: "800" as const, color: colors.primary, letterSpacing: 1.1 },
  title: { fontSize: 15, fontWeight: "800" as const, color: colors.textPrimary },
  text: { fontSize: 12, color: colors.textMuted, lineHeight: 16 },
  dotsCol: { gap: 4, alignItems: "center" },
  dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.cardBorder },
});
}
