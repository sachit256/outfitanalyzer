import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  View, Text, StyleSheet, ScrollView, SafeAreaView,
  TouchableOpacity, Animated, Platform,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { ScanLine, Star, Shirt, TrendingUp, Lock, ChevronRight, Fingerprint, Info, Tag, Palette, BarChart2 } from "lucide-react-native";
import ActionBar from "@/components/ActionBar";
import NativeAdCard from "@/components/ads/NativeAdCard";
import { loadStylePreferences, StylePreferences, DEFAULT_PREFS, hasPreferences, COLOUR_OPTIONS } from "@/lib/stylePreferences";
import { loadStyleDnaHistory, discardStaleDnaCache, type StyleDnaEntry } from "@/lib/styleDna";
import { interleaveNativeAdSlots } from "@/lib/ads/nativeAds";
import { useNativeAdsEnabled } from "@/lib/ads/useNativeAdsEnabled";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const ND = Platform.OS !== "web";

type StoredAnalysis = StyleDnaEntry;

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

function getConfidence(count: number, colors: AppColors) {
  if (count >= 10) return { label: "Expert", pct: 100, color: colors.primary };
  if (count >= 5)  return { label: "Strong",  pct: Math.round(count / 10 * 100), color: colors.primary };
  if (count >= 3)  return { label: "Growing", pct: Math.round(count / 10 * 100), color: colors.warning };
  return { label: "Forming", pct: Math.round(count / 10 * 100), color: colors.accent };
}

export default function DNAScreen() {
  const styles = useThemedStyles(createstylesStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const [analyses, setAnalyses] = useState<StoredAnalysis[]>([]);
  const [loading, setLoading]   = useState(true);
  const [prefs,   setPrefs]     = useState<StylePreferences>({ ...DEFAULT_PREFS });
  const showNativeAds = useNativeAdsEnabled();

  const shimmer     = useRef(new Animated.Value(0)).current;
  const floatAnim   = useRef(new Animated.Value(0)).current;
  const emptyPulse  = useRef(new Animated.Value(0)).current;
  const tribeScale  = useRef(new Animated.Value(0.88)).current;
  const tribeFade   = useRef(new Animated.Value(0)).current;
  const contentFade = useRef(new Animated.Value(0)).current;
  const traitAnims  = useRef([0, 0, 0, 0].map(() => new Animated.Value(0))).current;
  const rotateAnim  = useRef(new Animated.Value(0)).current;
  const confBar     = useRef(new Animated.Value(0)).current;

  useFocusEffect(useCallback(() => { loadData(); }, []));

  const loadData = async () => {
    setLoading(true);
    try {
      await discardStaleDnaCache();
      const [history, p] = await Promise.all([
        loadStyleDnaHistory(),
        loadStylePreferences(),
      ]);
      setAnalyses(history);
      setPrefs(p);
    } catch { setAnalyses([]); }
    setLoading(false);
  };

  useEffect(() => {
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
      const tribe = getTribe(analyses);
      const vals  = TRIBE_TRAITS[tribe] || [50, 50, 50, 50];
      traitAnims.forEach((anim, i) => {
        Animated.timing(anim, { toValue: vals[i] / 100, duration: 900, delay: 300 + i * 120, useNativeDriver: false }).start();
      });
      const conf = getConfidence(analyses.length, colors);
      Animated.timing(confBar, { toValue: conf.pct / 100, duration: 1000, delay: 400, useNativeDriver: false }).start();
    }
  }, [analyses]);

  const shimmerOp  = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  const floatY     = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  const emptyGlow  = emptyPulse.interpolate({ inputRange: [0, 1], outputRange: [0.05, 0.18] });
  const rotateDeg  = rotateAnim.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  const historyFeed = useMemo(
    () =>
      interleaveNativeAdSlots(
        [...analyses].reverse().slice(0, 12),
        showNativeAds,
      ),
    [analyses, showNativeAds],
  );

  if (loading) return (
    <SafeAreaView style={styles.container}>
      <ActionBar title="Style DNA" subtitle="Your evolving style fingerprint" />
      <View style={styles.loadingWrap}>
        <Animated.View style={{ opacity: shimmerOp }}>
          <Fingerprint size={42} color={colors.primary} strokeWidth={1.3} />
        </Animated.View>
        <Text style={styles.loadingText}>Reading your style profile…</Text>
      </View>
    </SafeAreaView>
  );

  // ── EMPTY STATE ──────────────────────────────────────────────
  if (analyses.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <ActionBar title="Style DNA" subtitle="Your evolving style fingerprint" />

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.emptyScroll}>

          {/* What is Style DNA? */}
          <View style={styles.explainCard}>
            <View style={styles.explainIconRow}>
              <View style={styles.explainIcon}>
                <Fingerprint size={22} color={colors.primary} strokeWidth={1.5} />
              </View>
              <Text style={styles.explainTitle}>What is Style DNA?</Text>
            </View>
            <Text style={styles.explainBody}>
              Style DNA is your personal fashion fingerprint — a living profile that learns from every outfit you analyze. It identifies your aesthetic tribe, signature color palette, style traits, and top strengths.
            </Text>
            <View style={styles.explainDivider} />
            <Text style={styles.explainNote}>
              The more outfits you analyze, the more accurate and detailed your profile becomes.
            </Text>
          </View>

          {/* Animated lock icon */}
          <View style={styles.emptyCenter}>
            <Animated.View style={[styles.emptyOrb, { opacity: emptyGlow }]} />
            <Animated.View style={[styles.rotatingRing, { transform: [{ rotate: rotateDeg }] }]}>
              {[0, 60, 120, 180, 240, 300].map((deg, i) => (
                <View key={i} style={[styles.ringDot, {
                  transform: [{ rotate: `${deg}deg` }, { translateX: 62 }],
                }]} />
              ))}
            </Animated.View>
            <Animated.View style={[styles.emptyIconRing, { transform: [{ translateY: floatY }] }]}>
              <Animated.View style={[styles.emptyIconRingInner, { opacity: shimmerOp }]}>
                <View style={styles.emptyIconCenter}>
                  <Lock size={36} color={colors.primary} strokeWidth={1.4} />
                </View>
              </Animated.View>
            </Animated.View>
          </View>

          <View style={styles.emptyTextBlock}>
            <Text style={styles.emptyTitle}>Unlock Your Style DNA</Text>
            <Text style={styles.emptySub}>Analyze your first outfit to begin building your personalized style fingerprint.</Text>
          </View>

          {/* How it builds */}
          <View style={styles.sectionRow}><View style={styles.dot} /><Text style={styles.sectionTitle}>HOW YOUR DNA BUILDS</Text></View>
          <View style={styles.stepsCard}>
            {[
              { n: "1", title: "Upload an outfit", body: "Go to the Analyze tab and take or upload a photo of any outfit." },
              { n: "2", title: "Get AI analysis",  body: "Receive a full style breakdown — rating, strengths, colors, and more." },
              { n: "3", title: "DNA updates",      body: "Each analysis adds data points to your style profile here." },
              { n: "5+", title: "Profile matures", body: "After 5+ analyses your style tribe and traits become highly accurate." },
            ].map((s, i) => (
              <View key={i} style={[styles.stepRow, i < 3 && styles.stepRowBorder]}>
                <View style={styles.stepNum}><Text style={styles.stepNumText}>{s.n}</Text></View>
                <View style={styles.stepBody}>
                  <Text style={styles.stepTitle}>{s.title}</Text>
                  <Text style={styles.stepText}>{s.body}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* What you'll unlock */}
          <View style={styles.sectionRow}><View style={styles.dot} /><Text style={styles.sectionTitle}>WHAT YOU'LL UNLOCK</Text></View>
          <View style={styles.unlockGrid}>
            {([
              { Icon: Tag,         label: "Aesthetic Tribe", desc: "Your signature style category" },
              { Icon: Palette,     label: "Color Palette",   desc: "Your recurring color DNA" },
              { Icon: BarChart2,   label: "Style Traits",    desc: "Casual ↔ Formal spectrum" },
              { Icon: Star,        label: "Top Strengths",   desc: "What you consistently nail" },
            ] as const).map((item, i) => {
              const Ico = item.Icon;
              return (
              <View key={i} style={styles.unlockCard}>
                <View style={styles.unlockIconWrap}>
                  <Ico size={20} color={colors.primary} strokeWidth={2} />
                </View>
                <Text style={styles.unlockLabel}>{item.label}</Text>
                <Text style={styles.unlockDesc}>{item.desc}</Text>
              </View>
            );
            })}
          </View>

          <TouchableOpacity style={styles.ctaBtn} onPress={() => router.push("/(tabs)/" as any)} activeOpacity={0.85}>
            <View style={styles.ctaBtnGlow} />
            <ScanLine size={16} color={colors.bg} strokeWidth={2} />
            <Text style={styles.ctaBtnText}>Analyze My First Outfit</Text>
            <ChevronRight size={16} color={colors.bg} strokeWidth={2.5} />
          </TouchableOpacity>

          <View style={{ height: 20 }} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── LOADED STATE ─────────────────────────────────────────────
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
  const conf = getConfidence(analyses.length, colors);

  const needed = analyses.length < 10 ? 10 - analyses.length : 0;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.bgOrb1} />
      <View style={styles.bgOrb2} />

      <ActionBar
        title="Style DNA"
        subtitle={`${analyses.length} look${analyses.length !== 1 ? "s" : ""} analyzed`}
        rightContent={
          <View style={styles.headerBadge}>
            <BarChart2 size={11} color={colors.primary} strokeWidth={2} />
            <Text style={styles.headerBadgeText}>{conf.label}</Text>
          </View>
        }
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* Profile Confidence bar */}
        <View style={styles.confCard}>
          <View style={styles.confTop}>
            <View style={styles.confLeft}>
              <Info size={13} color={colors.textMuted} strokeWidth={2} />
              <Text style={styles.confLabel}>Profile Confidence</Text>
            </View>
            <Text style={[styles.confPct, { color: conf.color }]}>{conf.pct}%</Text>
          </View>
          <View style={styles.confBg}>
            <Animated.View style={[styles.confFill, {
              backgroundColor: conf.color,
              width: confBar.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
            }]} />
          </View>
          {needed > 0 && (
            <Text style={styles.confHint}>Analyze {needed} more outfit{needed !== 1 ? "s" : ""} to reach Expert level</Text>
          )}
        </View>

        {/* TRIBE CARD */}
        <Animated.View style={[styles.tribeCard, { opacity: tribeFade, transform: [{ scale: tribeScale }] }]}>
          <Animated.View style={[styles.tribeGlow, { opacity: shimmerOp }]} />
          <View style={styles.tribeTopRow}>
            <View style={styles.tribePill}><Text style={styles.tribePillText}>YOUR TRIBE</Text></View>
            <Animated.View style={{ opacity: shimmerOp }}>
              <Tag size={18} color={colors.primary} strokeWidth={1.5} />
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
            { icon: <Shirt size={15} color={colors.primary} strokeWidth={2} />,  label: "Looks",     val: analyses.length.toString() },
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
            <Text style={styles.traitsHint}>Where you fall on each style axis — based on your outfit history</Text>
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
              <Text style={styles.paletteHint}>Colors that appear most often across your analyzed outfits</Text>
              <View style={styles.paletteRow}>
                {palette.map((c, i) => (
                  <View key={i} style={styles.paletteItem}>
                    <View style={[styles.paletteCircle, { backgroundColor: COLOR_HEX[c] || "#888" }]} />
                    <Text style={styles.paletteName}>{c.charAt(0).toUpperCase() + c.slice(1)}</Text>
                  </View>
                ))}
              </View>
            </View>
          </Animated.View>
        )}

        {/* SIGNATURE STRENGTHS */}
        {topStrengths.length > 0 && (
          <Animated.View style={{ opacity: contentFade }}>
            <View style={styles.sectionRow}><View style={styles.dot} /><Text style={styles.sectionTitle}>SIGNATURE STRENGTHS</Text></View>
            <View style={styles.strengthsCard}>
              <Text style={styles.strengthsHint}>Style qualities you consistently demonstrate across analyses</Text>
              {topStrengths.map((s, i) => (
                <View key={i} style={[styles.strengthRow, i < topStrengths.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.separator }]}>
                  <View style={styles.strengthPin}><Text style={styles.strengthPinTxt}>{i + 1}</Text></View>
                  <Text style={styles.strengthTxt}>{s}</Text>
                </View>
              ))}
            </View>
          </Animated.View>
        )}

        {/* YOUR PREFERENCES */}
        {hasPreferences(prefs) && (
          <Animated.View style={{ opacity: contentFade }}>
            <View style={styles.sectionRow}><View style={styles.dot} /><Text style={styles.sectionTitle}>YOUR PREFERENCES</Text></View>
            <View style={styles.prefsCard}>
              <Text style={styles.prefsHint}>These are factored into every AI analysis and suggestion</Text>
              {prefs.styleVibes.length > 0 && (
                <View style={styles.prefRow}>
                  <Text style={styles.prefKey}>Vibes</Text>
                  <View style={styles.prefChips}>
                    {prefs.styleVibes.map(v => (
                      <View key={v} style={styles.prefChip}><Text style={styles.prefChipTxt}>{v}</Text></View>
                    ))}
                  </View>
                </View>
              )}
              {prefs.favouriteColors.length > 0 && (
                <View style={styles.prefRow}>
                  <Text style={styles.prefKey}>Colours</Text>
                  <View style={styles.prefChips}>
                    {prefs.favouriteColors.map(c => {
                      const hex = COLOUR_OPTIONS.find(o => o.label === c)?.hex ?? "#888";
                      return (
                        <View key={c} style={styles.prefColorItem}>
                          <View style={[styles.prefColorDot, { backgroundColor: hex }]} />
                          <Text style={styles.prefChipTxt}>{c}</Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}
              {prefs.occasions.length > 0 && (
                <View style={styles.prefRow}>
                  <Text style={styles.prefKey}>Occasions</Text>
                  <View style={styles.prefChips}>
                    {prefs.occasions.map(o => (
                      <View key={o} style={styles.prefChip}><Text style={styles.prefChipTxt}>{o}</Text></View>
                    ))}
                  </View>
                </View>
              )}
              {(prefs.budget || prefs.fitPreference) && (
                <View style={styles.prefRow}>
                  {prefs.budget ? (
                    <>
                      <Text style={styles.prefKey}>Budget</Text>
                      <View style={styles.prefChips}>
                        <View style={styles.prefChip}><Text style={styles.prefChipTxt}>{prefs.budget}</Text></View>
                      </View>
                    </>
                  ) : null}
                </View>
              )}
              {prefs.fitPreference ? (
                <View style={styles.prefRow}>
                  <Text style={styles.prefKey}>Fit</Text>
                  <View style={styles.prefChips}>
                    <View style={styles.prefChip}><Text style={styles.prefChipTxt}>{prefs.fitPreference}</Text></View>
                  </View>
                </View>
              ) : null}
            </View>
          </Animated.View>
        )}

        {/* Mid-feed native ad (after core DNA cards) */}
        {showNativeAds ? (
          <NativeAdCard placement="dna-mid" />
        ) : null}

        {/* HISTORY */}
        <Animated.View style={{ opacity: contentFade }}>
          <View style={styles.sectionRow}><View style={styles.dot} /><Text style={styles.sectionTitle}>ANALYSIS HISTORY</Text></View>
          {historyFeed.map((entry) => {
            if (entry.type === "ad") {
              return <NativeAdCard key={entry.key} placement={`dna-history-${entry.key}`} />;
            }
            const a = entry.data;
            return (
              <View key={`hist-${entry.index}-${a.date}`} style={styles.historyRow}>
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
            );
          })}
        </Animated.View>

        {/* Analyze more CTA */}
        <TouchableOpacity style={styles.moreBtn} onPress={() => router.push("/(tabs)/" as any)} activeOpacity={0.85}>
          <ScanLine size={15} color={colors.primary} strokeWidth={2} />
          <Text style={styles.moreBtnText}>Analyze Another Outfit</Text>
          <ChevronRight size={15} color={colors.primary} strokeWidth={2} />
        </TouchableOpacity>

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function createstylesStyles(colors: AppColors) {
  return StyleSheet.create({
  container:  { flex: 1, backgroundColor: colors.bg },
  bgOrb1:     { position: "absolute", width: 340, height: 340, borderRadius: 170, backgroundColor: colors.primary, opacity: 0.04, top: -80,  right: -100 },
  bgOrb2:     { position: "absolute", width: 240, height: 240, borderRadius: 120, backgroundColor: colors.primary, opacity: 0.03, bottom: 100, left: -60 },

  loadingWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  loadingText: { fontSize: 14, color: colors.textMuted },

  headerBadge:     { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primary + "18", borderWidth: 1, borderColor: colors.primary + "33", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  headerBadgeText: { fontSize: 12, fontWeight: "700" as const, color: colors.primary },

  // Empty
  emptyScroll:  { paddingHorizontal: 18, paddingTop: 16, gap: 18 },
  explainCard:  { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.primary + "22", padding: 18, gap: 10 },
  explainIconRow:{ flexDirection: "row", alignItems: "center", gap: 10 },
  explainIcon:  { width: 38, height: 38, borderRadius: 11, backgroundColor: colors.primary + "14", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center" },
  explainTitle: { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.3 },
  explainBody:  { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
  explainDivider:{ height: 1, backgroundColor: colors.separator },
  explainNote:  { fontSize: 12, color: colors.primary, fontWeight: "600" as const },

  emptyCenter:    { alignItems: "center", justifyContent: "center", height: 160, position: "relative" },
  emptyOrb:       { position: "absolute", width: 180, height: 180, borderRadius: 90, backgroundColor: colors.primary },
  rotatingRing:   { position: "absolute", width: 140, height: 140, alignItems: "center", justifyContent: "center" },
  ringDot:        { position: "absolute", width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary, opacity: 0.5 },
  emptyIconRing:  { width: 110, height: 110, borderRadius: 55, borderWidth: 1.5, borderColor: colors.primary + "55", alignItems: "center", justifyContent: "center" },
  emptyIconRingInner:{ width: 84, height: 84, borderRadius: 42, borderWidth: 1, borderColor: colors.primary + "33", alignItems: "center", justifyContent: "center" },
  emptyIconCenter:{ width: 68, height: 68, borderRadius: 34, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },

  emptyTextBlock: { alignItems: "center", gap: 8 },
  emptyTitle:     { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.5 },
  emptySub:       { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 21 },

  stepsCard:  { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  stepRow:    { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14 },
  stepRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.separator },
  stepNum:    { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary + "18", borderWidth: 1, borderColor: colors.primary + "44", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 },
  stepNumText:{ fontSize: 11, fontWeight: "800" as const, color: colors.primary },
  stepBody:   { flex: 1, gap: 2 },
  stepTitle:  { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary },
  stepText:   { fontSize: 12, color: colors.textMuted, lineHeight: 18 },

  unlockGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  unlockCard: { flex: 1, minWidth: "45%", backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, padding: 14, gap: 4 },
  unlockIconWrap: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primary + "18", borderWidth: 1, borderColor: colors.primary + "33", alignItems: "center", justifyContent: "center", marginBottom: 2 },
  unlockLabel:{ fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary },
  unlockDesc: { fontSize: 11, color: colors.textMuted, lineHeight: 16 },

  ctaBtn:     { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 24, gap: 8, overflow: "hidden" },
  ctaBtnGlow: { position: "absolute", top: 0, left: 0, right: 0, height: "50%", backgroundColor: "rgba(255,255,255,0.12)", borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  ctaBtnText: { fontSize: 16, fontWeight: "800" as const, color: colors.bg, flex: 1, textAlign: "center" },

  // Loaded
  scroll:   { paddingHorizontal: 16, paddingBottom: 20, gap: 16 },

  // Confidence
  confCard:  { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, padding: 14, gap: 10, marginTop: 10 },
  confTop:   { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  confLeft:  { flexDirection: "row", alignItems: "center", gap: 6 },
  confLabel: { fontSize: 12, color: colors.textMuted, fontWeight: "600" as const },
  confPct:   { fontSize: 14, fontWeight: "800" as const },
  confBg:    { height: 5, backgroundColor: colors.surface, borderRadius: 3, overflow: "hidden" },
  confFill:  { height: "100%", borderRadius: 3 },
  confHint:  { fontSize: 11, color: colors.textMuted, fontStyle: "italic" as const },

  // Tribe card
  tribeCard:  { backgroundColor: colors.card, borderRadius: 22, padding: 22, borderWidth: 1, borderColor: colors.primary + "33", overflow: "hidden", position: "relative", gap: 8 },
  tribeGlow:  { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.primary, opacity: 0.04 },
  tribeTopRow:{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  tribePill:  { backgroundColor: colors.primary + "18", borderWidth: 1, borderColor: colors.primary + "33", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 },
  tribePillText:{ fontSize: 10, fontWeight: "800" as const, color: colors.primary, letterSpacing: 1.5 },
  tribeName:  { fontSize: 28, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.8 },
  tribeDesc:  { fontSize: 14, color: colors.textSecondary, lineHeight: 21 },
  tribeFooter:{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  tribeAvg:   { fontSize: 13, color: colors.primary, fontWeight: "600" as const },

  // Stats
  statsRow: { flexDirection: "row", backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, paddingVertical: 16 },
  statBox:  { flex: 1, alignItems: "center", gap: 4 },
  statVal:  { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary },
  statLbl:  { fontSize: 10, color: colors.textMuted, letterSpacing: 0.3 },

  // Section
  sectionRow:   { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  dot:           { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary },
  sectionTitle:  { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },

  // Traits
  traitsCard:  { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, padding: 16, gap: 14 },
  traitsHint:  { fontSize: 12, color: colors.textMuted, lineHeight: 17, marginBottom: 2 },
  traitRow:    { flexDirection: "row", alignItems: "center", gap: 10 },
  traitLeft:   { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary, width: 52 },
  traitBg:     { flex: 1, height: 5, backgroundColor: colors.surface, borderRadius: 3, overflow: "hidden" },
  traitFill:   { height: "100%", backgroundColor: colors.primary, borderRadius: 3 },
  traitRight:  { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary, width: 52, textAlign: "right" as const },

  // Palette
  paletteCard:  { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, padding: 16, gap: 12 },
  paletteHint:  { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  paletteRow:   { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  paletteItem:  { alignItems: "center", gap: 6 },
  paletteCircle:{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder },
  paletteName:  { fontSize: 10, color: colors.textMuted, fontWeight: "500" as const },

  // Strengths
  strengthsCard: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  strengthsHint: { fontSize: 12, color: colors.textMuted, lineHeight: 17, padding: 14, paddingBottom: 0 },
  strengthRow:   { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  strengthPin:   { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  strengthPinTxt:{ fontSize: 11, fontWeight: "800" as const, color: colors.bg },
  strengthTxt:   { fontSize: 13, color: colors.textSecondary, flex: 1, lineHeight: 19 },

  // History
  historyRow:    { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 4, position: "relative" },
  historyLine:   { position: "absolute", left: 7, top: 0, bottom: 0, width: 1, backgroundColor: colors.separator },
  historyDot:    { width: 15, height: 15, borderRadius: 8, backgroundColor: colors.primary + "22", borderWidth: 1.5, borderColor: colors.primary, flexShrink: 0, marginLeft: -4 },
  historyBody:   { flex: 1, gap: 2 },
  historyCat:    { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
  historyDate:   { fontSize: 11, color: colors.textMuted },
  historyScore:  { backgroundColor: colors.card, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: colors.cardBorder },
  historyScoreTxt:{ fontSize: 13, fontWeight: "700" as const, color: colors.primary },

  // Preferences
  prefsCard:     { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, padding: 16, gap: 12 },
  prefsHint:     { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  prefRow:       { flexDirection: "row", alignItems: "flex-start", gap: 10, flexWrap: "wrap" },
  prefKey:       { fontSize: 12, fontWeight: "700" as const, color: colors.primary, minWidth: 64, paddingTop: 6, textTransform: "uppercase" as const, letterSpacing: 0.3 },
  prefChips:     { flexDirection: "row", flexWrap: "wrap", gap: 6, flex: 1 },
  prefChip:      { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: colors.primary + "14", borderWidth: 1, borderColor: colors.primary + "33" },
  prefChipTxt:   { fontSize: 12, color: colors.primary, fontWeight: "600" as const },
  prefColorItem: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12, backgroundColor: colors.primary + "14", borderWidth: 1, borderColor: colors.primary + "33" },
  prefColorDot:  { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },

  // More CTA
  moreBtn:     { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: colors.primary + "14", borderRadius: 16, paddingVertical: 14, paddingHorizontal: 20, gap: 8, borderWidth: 1, borderColor: colors.primary + "33" },
  moreBtnText: { fontSize: 14, fontWeight: "700" as const, color: colors.primary, flex: 1, textAlign: "center" as const },
});
}
