import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, SafeAreaView,
  StatusBar, TouchableOpacity, Animated, Platform,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Sparkles, Star, Zap, TrendingUp, Lock, ChevronRight, RefreshCw } from "lucide-react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import colors from "@/constants/colors";

const ND = Platform.OS !== "web";

type StoredAnalysis = {
  date: string;
  rating: number;
  category: string;
  strengths: string[];
  color_analysis: string;
};

const TRIBE_DESCRIPTIONS: Record<string, string> = {
  "Quiet Luxury":     "Understated elegance with premium fabrics and minimal branding.",
  "Streetcore":       "Bold urban energy with casual edge and cultural confidence.",
  "Classic Elegance": "Timeless sophistication that transcends fleeting trends.",
  "Dark Academia":    "Intellectual mystery with literary and moody undertones.",
  "Bohemian Romance": "Free-spirited layers with artistic, flowing sensibility.",
  "Modern Eclectic":  "Unique style fusion that defies traditional categories.",
};

const TRIBE_TRAITS: Record<string, number[]> = {
  "Quiet Luxury":     [28, 22, 38, 18],
  "Streetcore":       [78, 72, 82, 65],
  "Classic Elegance": [18, 35, 25, 22],
  "Dark Academia":    [42, 55, 45, 38],
  "Bohemian Romance": [65, 60, 50, 72],
  "Modern Eclectic":  [52, 58, 65, 55],
};

const COLOR_HEX: Record<string, string> = {
  black: "#1A1A1A", white: "#F5F5F0", navy: "#1B2A4A", beige: "#D4B896",
  grey: "#888", gray: "#888", brown: "#7B5B3A", blue: "#3A6EA5",
  red: "#CC3333", green: "#3A7D4A", pink: "#E8799A", purple: "#7B4FA6",
  yellow: "#E8CC44", orange: "#E87722", cream: "#F5EDD6", ivory: "#FFFFF0",
  tan: "#C9A87C", camel: "#C19A6B", burgundy: "#800020", teal: "#2D8B8B", olive: "#6B7C3E",
};

const COLOR_WORDS = Object.keys(COLOR_HEX);

function getTribe(analyses: StoredAnalysis[]) {
  const text = analyses.map(a => a.category.toLowerCase()).join(" ");
  if (text.match(/luxury|quiet|minimal|refined|understated/)) return "Quiet Luxury";
  if (text.match(/street|urban|casual|hype|sporty/))          return "Streetcore";
  if (text.match(/classic|formal|elegant|traditional/))       return "Classic Elegance";
  if (text.match(/dark|academic|gothic|moody|scholar/))       return "Dark Academia";
  if (text.match(/boho|bohemian|romantic|floral|vintage/))    return "Bohemian Romance";
  return "Modern Eclectic";
}

function extractColors(analyses: StoredAnalysis[]) {
  const freq: Record<string, number> = {};
  for (const a of analyses) {
    const text = a.color_analysis.toLowerCase();
    for (const c of COLOR_WORDS) if (text.includes(c)) freq[c] = (freq[c] || 0) + 1;
  }
  return Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 6).map(e => e[0]);
}

export default function DNAScreen() {
  const router = useRouter();
  const [analyses, setAnalyses] = useState<StoredAnalysis[]>([]);
  const [loading, setLoading]   = useState(true);

  const headerFade  = useRef(new Animated.Value(0)).current;
  const shimmer     = useRef(new Animated.Value(0)).current;
  const floatAnim   = useRef(new Animated.Value(0)).current;
  const emptyPulse  = useRef(new Animated.Value(0)).current;
  const tribeScale  = useRef(new Animated.Value(0.88)).current;
  const tribeFade   = useRef(new Animated.Value(0)).current;
  const contentFade = useRef(new Animated.Value(0)).current;
  const traitAnims  = useRef([0, 0, 0, 0].map(() => new Animated.Value(0))).current;
  const rotateAnim  = useRef(new Animated.Value(0)).current;

  useFocusEffect(useCallback(() => { loadData(); }, []));

  const loadData = async () => {
    setLoading(true);
    try {
      const raw = await AsyncStorage.getItem("style_dna_history");
      setAnalyses(raw ? JSON.parse(raw) : []);
    } catch { setAnalyses([]); }
    setLoading(false);
  };

  useEffect(() => {
    Animated.timing(headerFade, { toValue: 1, duration: 600, useNativeDriver: ND }).start();
    Animated.loop(Animated.sequence([
      Animated.timing(shimmer,    { toValue: 1, duration: 2000, useNativeDriver: ND }),
      Animated.timing(shimmer,    { toValue: 0, duration: 2000, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(floatAnim,  { toValue: 1, duration: 3000, useNativeDriver: ND }),
      Animated.timing(floatAnim,  { toValue: 0, duration: 3000, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(emptyPulse, { toValue: 1, duration: 1600, useNativeDriver: ND }),
      Animated.timing(emptyPulse, { toValue: 0, duration: 1600, useNativeDriver: ND }),
    ])).start();
    Animated.loop(
      Animated.timing(rotateAnim, { toValue: 1, duration: 12000, useNativeDriver: ND })
    ).start();
  }, []);

  useEffect(() => {
    if (analyses.length > 0) {
      Animated.stagger(100, [
        Animated.parallel([
          Animated.timing(tribeFade,  { toValue: 1, duration: 600, useNativeDriver: ND }),
          Animated.spring(tribeScale, { toValue: 1, useNativeDriver: ND, bounciness: 8 }),
        ]),
        Animated.timing(contentFade, { toValue: 1, duration: 500, useNativeDriver: ND }),
      ]).start();
      const tribe  = getTribe(analyses);
      const vals   = TRIBE_TRAITS[tribe] || [50, 50, 50, 50];
      traitAnims.forEach((anim, i) => {
        Animated.timing(anim, { toValue: vals[i] / 100, duration: 900, delay: 300 + i * 120, useNativeDriver: false }).start();
      });
    }
  }, [analyses]);

  const shimmerOp  = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  const floatY     = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  const emptyGlow  = emptyPulse.interpolate({ inputRange: [0, 1], outputRange: [0.05, 0.18] });
  const rotateDeg  = rotateAnim.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  if (loading) return (
    <SafeAreaView style={styles.container}>
      <View style={styles.loadingWrap}>
        <Animated.View style={{ opacity: shimmerOp }}>
          <Sparkles size={38} color={colors.primary} strokeWidth={1.5} />
        </Animated.View>
        <Text style={styles.loadingText}>Reading your style profile…</Text>
      </View>
    </SafeAreaView>
  );

  if (analyses.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />
        <Animated.View style={[styles.header, { opacity: headerFade }]}>
          <Text style={styles.headerTitle}>Style DNA</Text>
          <View style={styles.lockedBadge}>
            <Lock size={11} color={colors.textMuted} strokeWidth={2} />
            <Text style={styles.lockedText}>LOCKED</Text>
          </View>
        </Animated.View>

        <View style={styles.emptyWrap}>
          <Animated.View style={[styles.emptyOrb, { opacity: emptyGlow }]} />
          {/* Rotating outer ring */}
          <Animated.View style={[styles.rotatingRing, { transform: [{ rotate: rotateDeg }] }]}>
            {[0, 60, 120, 180, 240, 300].map((deg, i) => (
              <View key={i} style={[styles.ringDot, {
                transform: [
                  { rotate: `${deg}deg` },
                  { translateX: 62 },
                ],
              }]} />
            ))}
          </Animated.View>
          <Animated.View style={[styles.emptyIconRing, { transform: [{ translateY: floatY }] }]}>
            <Animated.View style={[styles.emptyIconRingInner, { opacity: shimmerOp }]}>
              <View style={styles.emptyIconCenter}>
                <Sparkles size={44} color={colors.primary} strokeWidth={1.3} />
              </View>
            </Animated.View>
          </Animated.View>

          <View style={styles.emptyTextBlock}>
            <Text style={styles.emptyTitle}>Your Style DNA Awaits</Text>
            <Text style={styles.emptySub}>
              Analyze an outfit to unlock your personalized style fingerprint — aesthetic tribe, color palette, traits and more.
            </Text>
          </View>

          <View style={styles.stepsCard}>
            {[
              { n: "1", text: "Upload an outfit photo on the Analyze tab" },
              { n: "2", text: "Get your full AI style analysis" },
              { n: "3", text: "Return here to see your Style DNA" },
            ].map((s, i) => (
              <View key={i} style={[styles.stepRow, i < 2 && styles.stepRowBorder]}>
                <View style={styles.stepNum}><Text style={styles.stepNumText}>{s.n}</Text></View>
                <Text style={styles.stepText}>{s.text}</Text>
              </View>
            ))}
          </View>

          <TouchableOpacity style={styles.ctaBtn} onPress={() => router.push("/(tabs)/" as any)} activeOpacity={0.85}>
            <Sparkles size={16} color={colors.bg} strokeWidth={2} />
            <Text style={styles.ctaBtnText}>Analyze My First Outfit</Text>
            <ChevronRight size={16} color={colors.bg} strokeWidth={2.5} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const tribe      = getTribe(analyses);
  const tribeDesc  = TRIBE_DESCRIPTIONS[tribe] || "";
  const avgRating  = Math.round(analyses.reduce((s, a) => s + a.rating, 0) / analyses.length * 10) / 10;
  const tribeVals  = TRIBE_TRAITS[tribe] || [50, 50, 50, 50];
  const traits     = [
    { label: "Casual",  opposing: "Formal",  value: tribeVals[0] },
    { label: "Minimal", opposing: "Bold",    value: tribeVals[1] },
    { label: "Classic", opposing: "Trendy",  value: tribeVals[2] },
    { label: "Quiet",   opposing: "Loud",    value: tribeVals[3] },
  ];
  const palette    = extractColors(analyses);
  const allStrengths = analyses.flatMap(a => a.strengths);
  const freq: Record<string, number> = {};
  for (const s of allStrengths) freq[s] = (freq[s] || 0) + 1;
  const topStrengths = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.bgOrb1} />
      <View style={styles.bgOrb2} />

      <Animated.View style={[styles.header, { opacity: headerFade }]}>
        <Text style={styles.headerTitle}>Style DNA</Text>
        <View style={styles.headerBadge}>
          <Sparkles size={11} color={colors.primary} strokeWidth={2} />
          <Text style={styles.headerBadgeText}>{analyses.length} {analyses.length === 1 ? "look" : "looks"}</Text>
        </View>
      </Animated.View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* TRIBE CARD */}
        <Animated.View style={[styles.tribeCard, { opacity: tribeFade, transform: [{ scale: tribeScale }] }]}>
          <Animated.View style={[styles.tribeGlow, { opacity: shimmerOp }]} />
          <View style={styles.tribeTopRow}>
            <View style={styles.tribePill}><Text style={styles.tribePillText}>YOUR TRIBE</Text></View>
            <Animated.View style={{ opacity: shimmerOp }}>
              <Sparkles size={18} color={colors.primary} strokeWidth={1.5} />
            </Animated.View>
          </View>
          <Text style={styles.tribeName}>{tribe}</Text>
          <Text style={styles.tribeDesc}>{tribeDesc}</Text>
          <View style={styles.tribeFooter}>
            <Star size={13} color={colors.primary} fill={colors.primary} strokeWidth={1.5} />
            <Text style={styles.tribeAvg}>{avgRating} / 10 avg score</Text>
          </View>
        </Animated.View>

        {/* STATS */}
        <Animated.View style={[styles.statsRow, { opacity: contentFade }]}>
          {[
            { icon: <Zap size={15} color={colors.primary} strokeWidth={2} />,  label: "Looks",     val: analyses.length.toString() },
            { icon: <Star size={15} color={colors.primary} fill={colors.primary} strokeWidth={1.5} />, label: "Avg Score", val: `${avgRating}/10` },
            { icon: <TrendingUp size={15} color={colors.primary} strokeWidth={2} />, label: "Top Style", val: tribe.split(" ")[0] },
          ].map((s, i) => (
            <View key={i} style={[styles.statBox, i < 2 && { borderRightWidth: 1, borderRightColor: colors.separator }]}>
              {s.icon}
              <Text style={styles.statVal}>{s.val}</Text>
              <Text style={styles.statLbl}>{s.label}</Text>
            </View>
          ))}
        </Animated.View>

        {/* STYLE TRAITS */}
        <Animated.View style={{ opacity: contentFade }}>
          <View style={styles.sectionRow}><View style={styles.dot} /><Text style={styles.sectionTitle}>STYLE TRAITS</Text></View>
          <View style={styles.traitsCard}>
            {traits.map((trait, i) => (
              <View key={i} style={styles.traitRow}>
                <Text style={styles.traitLeft}>{trait.label}</Text>
                <View style={styles.traitBg}>
                  <Animated.View style={[styles.traitFill, {
                    width: traitAnims[i].interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
                  }]} />
                </View>
                <Text style={styles.traitRight}>{trait.opposing}</Text>
              </View>
            ))}
          </View>
        </Animated.View>

        {/* COLOR PALETTE */}
        {palette.length > 0 && (
          <Animated.View style={{ opacity: contentFade }}>
            <View style={styles.sectionRow}><View style={styles.dot} /><Text style={styles.sectionTitle}>COLOR PALETTE</Text></View>
            <View style={styles.paletteCard}>
              {palette.map((c, i) => (
                <View key={i} style={styles.paletteItem}>
                  <View style={[styles.paletteCircle, { backgroundColor: COLOR_HEX[c] || "#888" }]} />
                  <Text style={styles.paletteName}>{c.charAt(0).toUpperCase() + c.slice(1)}</Text>
                </View>
              ))}
            </View>
          </Animated.View>
        )}

        {/* SIGNATURE STRENGTHS */}
        {topStrengths.length > 0 && (
          <Animated.View style={{ opacity: contentFade }}>
            <View style={styles.sectionRow}><View style={styles.dot} /><Text style={styles.sectionTitle}>SIGNATURE STRENGTHS</Text></View>
            <View style={styles.strengthsCard}>
              {topStrengths.map((s, i) => (
                <View key={i} style={[styles.strengthRow, i < topStrengths.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.separator }]}>
                  <View style={styles.strengthPin}><Text style={styles.strengthPinTxt}>{i + 1}</Text></View>
                  <Text style={styles.strengthTxt}>{s}</Text>
                </View>
              ))}
            </View>
          </Animated.View>
        )}

        {/* HISTORY */}
        <Animated.View style={{ opacity: contentFade }}>
          <View style={styles.sectionRow}><View style={styles.dot} /><Text style={styles.sectionTitle}>ANALYSIS HISTORY</Text></View>
          {[...analyses].reverse().slice(0, 6).map((a, i) => (
            <View key={i} style={styles.historyRow}>
              <View style={styles.historyLine} />
              <View style={styles.historyDot} />
              <View style={styles.historyBody}>
                <Text style={styles.historyCat}>{a.category}</Text>
                <Text style={styles.historyDate}>{new Date(a.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</Text>
              </View>
              <View style={styles.historyScore}>
                <Text style={styles.historyScoreTxt}>{a.rating}/10</Text>
              </View>
            </View>
          ))}
        </Animated.View>

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  bgOrb1: { position: "absolute", width: 340, height: 340, borderRadius: 170, backgroundColor: colors.primary, opacity: 0.04, top: -80, right: -100 },
  bgOrb2: { position: "absolute", width: 240, height: 240, borderRadius: 120, backgroundColor: colors.primary, opacity: 0.03, bottom: 100, left: -60 },

  loadingWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  loadingText: { fontSize: 14, color: colors.textMuted },

  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 14, paddingBottom: 10 },
  headerTitle: { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.5 },
  headerBadge: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primary + "18", borderWidth: 1, borderColor: colors.primary + "33", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  headerBadgeText: { fontSize: 12, fontWeight: "700" as const, color: colors.primary },
  lockedBadge: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  lockedText: { fontSize: 11, fontWeight: "700" as const, color: colors.textMuted, letterSpacing: 1 },

  // Empty state
  emptyWrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 24 },
  emptyOrb: { position: "absolute", width: 280, height: 280, borderRadius: 140, backgroundColor: colors.primary, top: "8%" as any },
  rotatingRing: { position: "absolute", width: 140, height: 140, top: "12%" as any, alignItems: "center", justifyContent: "center" },
  ringDot: { position: "absolute", width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary, opacity: 0.5 },
  emptyIconRing: { width: 120, height: 120, borderRadius: 60, borderWidth: 1.5, borderColor: colors.primary + "55", alignItems: "center", justifyContent: "center" },
  emptyIconRingInner: { width: 90, height: 90, borderRadius: 45, borderWidth: 1, borderColor: colors.primary + "33", alignItems: "center", justifyContent: "center" },
  emptyIconCenter: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  emptyTextBlock: { alignItems: "center", gap: 10 },
  emptyTitle: { fontSize: 24, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.5 },
  emptySub: { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 22 },
  stepsCard: { width: "100%", backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  stepRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.separator },
  stepNum: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary + "18", borderWidth: 1, borderColor: colors.primary + "44", alignItems: "center", justifyContent: "center" },
  stepNumText: { fontSize: 13, fontWeight: "800" as const, color: colors.primary },
  stepText: { fontSize: 13, color: colors.textSecondary, flex: 1, lineHeight: 19 },
  ctaBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 24, gap: 8, width: "100%" },
  ctaBtnText: { fontSize: 16, fontWeight: "800" as const, color: colors.bg, flex: 1, textAlign: "center" },

  scroll: { paddingHorizontal: 16, paddingBottom: 20, gap: 16 },

  // Tribe card
  tribeCard: { backgroundColor: colors.card, borderRadius: 22, padding: 22, borderWidth: 1, borderColor: colors.primary + "33", overflow: "hidden", position: "relative", gap: 8 },
  tribeGlow: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.primary, opacity: 0.04 },
  tribeTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  tribePill: { backgroundColor: colors.primary + "18", borderWidth: 1, borderColor: colors.primary + "33", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 },
  tribePillText: { fontSize: 10, fontWeight: "800" as const, color: colors.primary, letterSpacing: 1.5 },
  tribeName: { fontSize: 28, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.8 },
  tribeDesc: { fontSize: 14, color: colors.textSecondary, lineHeight: 21 },
  tribeFooter: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  tribeAvg: { fontSize: 13, color: colors.primary, fontWeight: "600" as const },

  // Stats
  statsRow: { flexDirection: "row", backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, paddingVertical: 16 },
  statBox: { flex: 1, alignItems: "center", gap: 4 },
  statVal: { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary },
  statLbl: { fontSize: 10, color: colors.textMuted, letterSpacing: 0.3 },

  // Section
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary },
  sectionTitle: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },

  // Traits
  traitsCard: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, padding: 16, gap: 16 },
  traitRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  traitLeft: { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary, width: 52 },
  traitBg: { flex: 1, height: 5, backgroundColor: colors.surface, borderRadius: 3, overflow: "hidden" },
  traitFill: { height: "100%", backgroundColor: colors.primary, borderRadius: 3 },
  traitRight: { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary, width: 52, textAlign: "right" },

  // Palette
  paletteCard: { flexDirection: "row", flexWrap: "wrap", gap: 12, backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, padding: 16 },
  paletteItem: { alignItems: "center", gap: 6 },
  paletteCircle: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder },
  paletteName: { fontSize: 10, color: colors.textMuted, fontWeight: "500" as const },

  // Strengths
  strengthsCard: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  strengthRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  strengthPin: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  strengthPinTxt: { fontSize: 11, fontWeight: "800" as const, color: colors.bg },
  strengthTxt: { fontSize: 13, color: colors.textSecondary, flex: 1, lineHeight: 19 },

  // History
  historyRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 4, position: "relative" },
  historyLine: { position: "absolute", left: 7, top: 0, bottom: 0, width: 1, backgroundColor: colors.separator },
  historyDot: { width: 15, height: 15, borderRadius: 8, backgroundColor: colors.primary + "22", borderWidth: 1.5, borderColor: colors.primary, flexShrink: 0 },
  historyBody: { flex: 1, gap: 2 },
  historyCat: { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
  historyDate: { fontSize: 11, color: colors.textMuted },
  historyScore: { backgroundColor: colors.card, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: colors.cardBorder },
  historyScoreTxt: { fontSize: 13, fontWeight: "700" as const, color: colors.primary },
});
