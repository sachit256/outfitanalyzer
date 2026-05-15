import React, { useState, useRef, useCallback } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Animated,
  ScrollView, Dimensions, Platform, StatusBar,
  type NativeScrollEvent, type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Camera, Wand2, Crown, Shirt, Fingerprint,
  ArrowRight, Star, ShoppingBag, Palette, Ruler, Tag,
  TrendingUp,
} from "lucide-react-native";
import colors from "@/constants/colors";

const { width: SW, height: SH } = Dimensions.get("window");
const ND = Platform.OS !== "web";

const AUTH_USER_KEY  = "auth_user";
const ONBOARDING_KEY = "onboarding_seen";

// ── Slide data ───────────────────────────────────────────────────────────────

const SLIDES = [
  {
    tag:      "STYLE ANALYSIS",
    title:    "Know Your\nStyle,\nInstantly.",
    body:     "Upload any outfit and get an AI score, color analysis, fit feedback, and trending style category in seconds.",
    accent:   colors.primary,
    Visual:   Slide1Visual,
  },
  {
    tag:      "YOUR WARDROBE",
    title:    "Own Your\nCloset\nCompletely.",
    body:     "Build a smart digital wardrobe. Get celebrity look dupes on a budget and shop trends you'll actually wear.",
    accent:   colors.primary,
    Visual:   Slide2Visual,
  },
  {
    tag:      "MEET MUSE",
    title:    "Your Personal\nAI Stylist\nIs Here.",
    body:     "Chat with Muse anytime — outfit advice, wardrobe picks, occasion planning. Like a stylist in your pocket.",
    accent:   colors.primary,
    Visual:   Slide3Visual,
  },
];

// ── Shared helpers ───────────────────────────────────────────────────────────

type VisualProps = { active: boolean };

function usePulse(active: boolean, to = 1.06) {
  const v = useRef(new Animated.Value(1)).current;
  React.useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: to, duration: 1400, useNativeDriver: ND }),
      Animated.timing(v, { toValue: 1, duration: 1400, useNativeDriver: ND }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, to, v]);
  return v;
}

/** Slide 1 — mirrors: score, color analysis, fit feedback, style category */
const SLIDE1_INSIGHTS = [
  { id: "score",    Icon: Star,    label: "AI Score",   hint: "Instant 1–10 rating",     panel: "score" as const },
  { id: "color",    Icon: Palette, label: "Colors",     hint: "Palette & harmony",       panel: "color" as const },
  { id: "fit",      Icon: Ruler,   label: "Fit",        hint: "Tailoring feedback",      panel: "fit" as const },
  { id: "category", Icon: Tag,     label: "Category",   hint: "Trending style label",    panel: "category" as const },
];

function Slide1Visual({ active }: VisualProps) {
  const pulse = usePulse(active);
  const [focus, setFocus] = useState<typeof SLIDE1_INSIGHTS[number]["panel"]>("score");
  const scoreAnim = useRef(new Animated.Value(0)).current;
  const fitAnim   = useRef(new Animated.Value(0)).current;
  const chipScales = useRef(SLIDE1_INSIGHTS.map(() => new Animated.Value(1))).current;

  React.useEffect(() => {
    if (!active) return;
    setFocus("score");
    scoreAnim.setValue(0);
    fitAnim.setValue(0);
    Animated.timing(scoreAnim, { toValue: 9.2, duration: 1200, useNativeDriver: false }).start();
    Animated.timing(fitAnim, { toValue: 1, duration: 900, delay: 400, useNativeDriver: false }).start();
  }, [active, scoreAnim, fitAnim]);

  React.useEffect(() => {
    if (!active) return;
    const order: typeof SLIDE1_INSIGHTS[number]["panel"][] = ["score", "color", "fit", "category"];
    let i = 0;
    const id = setInterval(() => {
      i = (i + 1) % order.length;
      setFocus(order[i]);
    }, 2800);
    return () => clearInterval(id);
  }, [active]);

  const pickInsight = (panel: typeof SLIDE1_INSIGHTS[number]["panel"], index: number) => {
    setFocus(panel);
    Animated.sequence([
      Animated.spring(chipScales[index], { toValue: 0.92, useNativeDriver: ND, speed: 50 }),
      Animated.spring(chipScales[index], { toValue: 1, useNativeDriver: ND, speed: 20, bounciness: 8 }),
    ]).start();
  };

  const [scoreLabel, setScoreLabel] = useState("0.0");
  const fitWidth = fitAnim.interpolate({ inputRange: [0, 1], outputRange: ["12%", "88%"] });

  React.useEffect(() => {
    if (!active) return;
    const sub = scoreAnim.addListener(({ value }) => setScoreLabel(value.toFixed(1)));
    return () => scoreAnim.removeListener(sub);
  }, [active, scoreAnim]);

  return (
    <View style={vis.root}>
      {/* <Animated.View style={[vis.orb, { transform: [{ scale: pulse }] }]} /> */}

      {/* Outfit upload mock — tap insights below to highlight each analysis layer */}
      <View style={vis.phoneCard}>
        <View style={vis.phoneTop}>
          <Camera size={14} color={colors.primary} strokeWidth={2} />
          <Text style={vis.phoneTopTxt}>Upload outfit</Text>
        </View>
        <View style={vis.outfitFrame}>
          <Shirt size={48} color={colors.textMuted} strokeWidth={1.4} />
          {focus === "color" && (
            <View style={vis.colorRow}>
              {["#C9A84C", "#2C3E6B", "#F5F0E8", "#1A1A1A"].map((c) => (
                <View key={c} style={[vis.colorDot, { backgroundColor: c }]} />
              ))}
            </View>
          )}
          {focus === "fit" && (
            <View style={vis.fitBarTrack}>
              <Animated.View style={[vis.fitBarFill, { width: fitWidth }]} />
            </View>
          )}
          {focus === "category" && (
            <View style={vis.categoryPill}>
              <TrendingUp size={11} color={colors.primary} strokeWidth={2} />
              <Text style={vis.categoryTxt}>Smart Casual · 2025</Text>
            </View>
          )}
        </View>
        <View style={[vis.scoreRing, focus === "score" && vis.panelGlow]}>
          <Text style={vis.scoreBig}>{scoreLabel}</Text>
          <Text style={vis.scoreSub}>/ 10</Text>
        </View>
      </View>

      <View style={vis.insightRow}>
        {SLIDE1_INSIGHTS.map(({ id, Icon, label, hint, panel }, i) => {
          const on = focus === panel;
          return (
            <Animated.View key={id} style={{ transform: [{ scale: chipScales[i] }] }}>
              <TouchableOpacity
                style={[vis.insightChip, on && vis.insightChipOn]}
                onPress={() => pickInsight(panel, i)}
                activeOpacity={0.85}
              >
                <Icon size={14} color={on ? colors.bg : colors.primary} strokeWidth={2} />
                <View>
                  <Text style={[vis.insightLabel, on && vis.insightLabelOn]}>{label}</Text>
                  {on && <Text style={vis.insightHint}>{hint}</Text>}
                </View>
              </TouchableOpacity>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

/** Slide 2 — wardrobe, celebrity dupes, shop trends, style DNA */
const SLIDE2_FEATURES = [
  { id: "wardrobe", Icon: Shirt,        title: "Digital Wardrobe",  sub: "Catalog every piece you own" },
  { id: "celeb",    Icon: Crown,        title: "Celebrity Dupes",   sub: "Budget looks from red carpet" },
  { id: "shop",     Icon: ShoppingBag,  title: "Shop Trends",       sub: "Buy what you'll actually wear" },
  { id: "dna",      Icon: Fingerprint,  title: "Style DNA",         sub: "Your evolving style fingerprint" },
];

function Slide2Visual({ active }: VisualProps) {
  const pulse = usePulse(active, 1.05);
  const [selected, setSelected] = useState(0);
  const cardScales = useRef(SLIDE2_FEATURES.map(() => new Animated.Value(1))).current;
  const detailOp = useRef(new Animated.Value(1)).current;

  React.useEffect(() => {
    if (!active) return;
    setSelected(0);
    let i = 0;
    const id = setInterval(() => {
      i = (i + 1) % SLIDE2_FEATURES.length;
      setSelected(i);
      Animated.timing(detailOp, { toValue: 0, duration: 100, useNativeDriver: ND }).start(() => {
        Animated.timing(detailOp, { toValue: 1, duration: 260, useNativeDriver: ND }).start();
      });
    }, 3000);
    return () => clearInterval(id);
  }, [active, detailOp]);

  const selectCard = (index: number, fromTap = true) => {
    setSelected(index);
    Animated.timing(detailOp, { toValue: 0, duration: 120, useNativeDriver: ND }).start(() => {
      Animated.timing(detailOp, { toValue: 1, duration: 280, useNativeDriver: ND }).start();
    });
    if (fromTap) {
      Animated.sequence([
        Animated.spring(cardScales[index], { toValue: 0.9, useNativeDriver: ND, speed: 45 }),
        Animated.spring(cardScales[index], { toValue: 1, useNativeDriver: ND, speed: 18, bounciness: 10 }),
      ]).start();
    }
  };

  const feat = SLIDE2_FEATURES[selected];
  const FeatIcon = feat.Icon;

  return (
    <View style={vis.root}>
      {/* <Animated.View style={[vis.orb, { backgroundColor: colors.primary + "14", transform: [{ scale: pulse }] }]} /> */}

      <View style={vis.gridWrap}>
        {SLIDE2_FEATURES.map(({ id, Icon, title }, i) => {
          const on = selected === i;
          return (
            <Animated.View key={id} style={{ transform: [{ scale: cardScales[i] }] }}>
              <TouchableOpacity
                style={[vis.gridCard, on && vis.gridCardOn]}
                onPress={() => selectCard(i)}
                activeOpacity={0.9}
              >
                <View style={[vis.gridIcon, on && { backgroundColor: colors.primary + "28" }]}>
                  <Icon size={24} color={on ? colors.primary : colors.textSecondary} strokeWidth={1.6} />
                </View>
                <Text style={[vis.gridLabel, on && { color: colors.primary }]}>{title.split(" ")[0]}</Text>
              </TouchableOpacity>
            </Animated.View>
          );
        })}
      </View>

      <Animated.View style={[vis.featureDetail, { opacity: detailOp }]}>
        <View style={vis.featureDetailIcon}>
          <FeatIcon size={22} color={colors.bg} strokeWidth={2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={vis.featureDetailTitle}>{feat.title}</Text>
          <Text style={vis.featureDetailSub}>{feat.sub}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

/** Slide 3 — Muse chat: advice, wardrobe picks, occasion planning */
const MUSE_MESSAGES = [
  { text: "What should I wear today? Light layers work with this weather ☀️", side: "user" as const },
  { text: "Your navy blazer pairs with 3 items in your wardrobe — want a look?", side: "muse" as const },
  { text: "Date night? Go smart casual: chinos, linen shirt, white sneakers.", side: "muse" as const },
];

function Slide3Visual({ active }: VisualProps) {
  const glow = usePulse(active, 1.08);
  const [visibleCount, setVisibleCount] = useState(0);
  const bubbleOps = useRef(MUSE_MESSAGES.map(() => new Animated.Value(0))).current;
  const museScale = useRef(new Animated.Value(1)).current;

  const playThread = useCallback(() => {
    setVisibleCount(0);
    bubbleOps.forEach((b) => b.setValue(0));
    MUSE_MESSAGES.forEach((_, i) => {
      setTimeout(() => {
        setVisibleCount(i + 1);
        Animated.spring(bubbleOps[i], { toValue: 1, useNativeDriver: ND, speed: 14, bounciness: 6 }).start();
      }, 400 + i * 700);
    });
  }, [bubbleOps]);

  React.useEffect(() => {
    if (!active) return;
    playThread();
    const id = setInterval(playThread, 4500);
    return () => clearInterval(id);
  }, [active, playThread]);

  const tapMuse = () => {
    Animated.sequence([
      Animated.spring(museScale, { toValue: 0.9, useNativeDriver: ND, speed: 50 }),
      Animated.spring(museScale, { toValue: 1, useNativeDriver: ND, speed: 16, bounciness: 8 }),
    ]).start();
    playThread();
  };

  return (
    <View style={vis.root}>
      <View style={vis.chatCard}>
        <View style={vis.chatHeader}>
          <View style={vis.chatHeaderDot} />
          <Text style={vis.chatHeaderTxt}>Muse · Your stylist</Text>
        </View>
        <View style={vis.chatBody}>
          {MUSE_MESSAGES.map((m, i) => {
            if (i >= visibleCount) return null;
            const isUser = m.side === "user";
            return (
              <Animated.View
                key={i}
                style={[
                  vis.bubbleRow,
                  isUser ? vis.bubbleRowUser : vis.bubbleRowMuse,
                  { opacity: bubbleOps[i], transform: [{ translateY: bubbleOps[i].interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
                ]}
              >
                {!isUser && (
                  <View style={vis.bubbleAvatar}>
                    <Wand2 size={10} color={colors.bg} strokeWidth={2.5} />
                  </View>
                )}
                <View style={[vis.chatBubble, isUser ? vis.chatBubbleUser : vis.chatBubbleMuse]}>
                  <Text style={[vis.chatTxt, isUser && vis.chatTxtUser]}>{m.text}</Text>
                </View>
              </Animated.View>
            );
          })}
          {visibleCount < MUSE_MESSAGES.length && (
            <View style={[vis.bubbleRow, vis.bubbleRowMuse]}>
              <View style={vis.bubbleAvatar}>
                <Wand2 size={10} color={colors.bg} strokeWidth={2.5} />
              </View>
              <View style={[vis.chatBubble, vis.chatBubbleMuse, vis.typingBubble]}>
                <View style={vis.typingDots}>
                  {[0, 1, 2].map((d) => <View key={d} style={vis.typingDot} />)}
                </View>
              </View>
            </View>
          )}
        </View>
      </View>

      <TouchableOpacity onPress={tapMuse} activeOpacity={0.9} style={vis.museTapWrap}>
        <Animated.View style={[vis.museFab, { transform: [{ scale: museScale }] }]}>
          <Wand2 size={28} color={colors.bg} strokeWidth={2} />
        </Animated.View>
        <Text style={vis.museTapHint}>Tap to replay conversation</Text>
      </TouchableOpacity>
    </View>
  );
}

// ── Main screen ──────────────────────────────────────────────────────────────

export default function OnboardingScreen() {
  const router          = useRouter();
  const [idx, setIdx]   = useState(0);
  const scrollRef       = useRef<ScrollView>(null);
  const textFade        = useRef(new Animated.Value(1)).current;
  const textY           = useRef(new Animated.Value(0)).current;

  const animateText = () => {
    textFade.setValue(0);
    textY.setValue(20);
    Animated.parallel([
      Animated.timing(textFade, { toValue: 1, duration: 400, useNativeDriver: ND }),
      Animated.timing(textY,    { toValue: 0, duration: 380, useNativeDriver: ND }),
    ]).start();
  };

  const goTo = useCallback((i: number) => {
    const next = Math.max(0, Math.min(SLIDES.length - 1, i));
    scrollRef.current?.scrollTo({ x: next * SW, animated: true });
    setIdx((cur) => {
      if (cur !== next) animateText();
      return next;
    });
  }, []);

  const onPagerScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const page = Math.round(offsetX / SW);
    if (page !== idx && page >= 0 && page < SLIDES.length) {
      setIdx(page);
      animateText();
    }
  }, [idx]);

  const finish = async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY, "true");
    const auth = await AsyncStorage.getItem(AUTH_USER_KEY);
    router.replace(auth ? "/(tabs)" : "/auth");
  };

  const slide = SLIDES[idx];

  return (
    <SafeAreaView style={s.container} edges={["top", "bottom"]}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />

      {/* Skip */}
      <View style={s.topBar}>
        <View style={s.tagPill}>
          <Text style={[s.tagTxt, { color: slide.accent }]}>{slide.tag}</Text>
        </View>
        <TouchableOpacity style={s.skipBtn} onPress={finish}>
          <Text style={s.skipTxt}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* Swipe left/right between slides — visual + copy move together */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        scrollEnabled
        showsHorizontalScrollIndicator={false}
        style={s.pager}
        decelerationRate="fast"
        bounces={false}
        onMomentumScrollEnd={onPagerScroll}
        onScrollEndDrag={onPagerScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
      >
        {SLIDES.map((sl, i) => (
          <View key={i} style={[s.slidePage, { width: SW }]}>
            <View style={s.visualArea}>
              <sl.Visual active={idx === i} />
            </View>
            <Animated.View
              style={[
                s.textBlock,
                idx === i && { opacity: textFade, transform: [{ translateY: textY }] },
              ]}
            >
              <Text style={[s.title, { color: colors.textPrimary }]}>
                {sl.title.split("\n").map((line, li) => (
                  <Text key={li}>
                    {li === 0 ? <Text style={{ color: sl.accent }}>{line}</Text> : line}
                    {"\n"}
                  </Text>
                ))}
              </Text>
              <Text style={s.body}>{sl.body}</Text>
            </Animated.View>
          </View>
        ))}
      </ScrollView>

      {/* Footer */}
      <View style={s.footer}>
        {/* Dots */}
        <View style={s.dots}>
          {SLIDES.map((_, i) => (
            <TouchableOpacity key={i} onPress={() => goTo(i)} activeOpacity={0.7}>
              <View style={[s.dot, i === idx && s.dotActive, i === idx && { backgroundColor: slide.accent }]} />
            </TouchableOpacity>
          ))}
        </View>

        {/* CTA */}
        <TouchableOpacity
          style={[s.cta, { backgroundColor: slide.accent }]}
          onPress={() => idx < SLIDES.length - 1 ? goTo(idx + 1) : finish()}
          activeOpacity={0.88}
        >
          <Text style={s.ctaTxt}>
            {idx === SLIDES.length - 1 ? "Get Started" : "Next"}
          </Text>
          <ArrowRight size={18} color={colors.bg} strokeWidth={2.5} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// ── Visual styles ────────────────────────────────────────────────────────────

const vis = StyleSheet.create({
  root:      { flex: 1, alignItems: "center", justifyContent: "center", width: "100%", paddingHorizontal: 16 },

  orb:       { position: "absolute", width: 220, height: 220, borderRadius: 110, backgroundColor: colors.primary + "18" },
  orbLarge:  { width: 260, height: 260, borderRadius: 130, backgroundColor: colors.primary + "20" },

  // Slide 1 — style analysis mock
  phoneCard:     { width: SW * 0.72, maxWidth: 300, backgroundColor: colors.card, borderRadius: 22, borderWidth: 1, borderColor: colors.cardBorder, padding: 14, gap: 10 },
  phoneTop:      { flexDirection: "row", alignItems: "center", gap: 6 },
  phoneTopTxt:   { fontSize: 11, fontWeight: "700", color: colors.textMuted, letterSpacing: 0.5 },
  outfitFrame:   { height: 120, borderRadius: 14, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", gap: 10, borderWidth: 1, borderColor: colors.separator },
  colorRow:      { flexDirection: "row", gap: 8 },
  colorDot:      { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.cardBorder },
  fitBarTrack:   { width: "80%", height: 6, borderRadius: 3, backgroundColor: colors.separator, overflow: "hidden" },
  fitBarFill:    { height: "100%", borderRadius: 3, backgroundColor: colors.primary },
  categoryPill:  { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primary + "18", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, borderWidth: 1, borderColor: colors.primary + "40" },
  categoryTxt:   { fontSize: 10, fontWeight: "700", color: colors.primary },
  scoreRing:     { alignSelf: "center", flexDirection: "row", alignItems: "baseline", backgroundColor: colors.primary + "16", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.primary + "35" },
  panelGlow:     { borderColor: colors.primary, backgroundColor: colors.primary + "28" },
  scoreBig:      { fontSize: 28, fontWeight: "800", color: colors.primary },
  scoreSub:      { fontSize: 14, fontWeight: "700", color: colors.textMuted, marginLeft: 2 },
  insightRow:    { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 14, paddingHorizontal: 4 },
  insightChip:   { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, minWidth: "46%" as any },
  insightChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  insightLabel:  { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  insightLabelOn:{ color: colors.bg },
  insightHint:   { fontSize: 9, fontWeight: "600", color: colors.bg + "CC", marginTop: 1 },

  // Slide 2 — wardrobe grid
  gridWrap:  { flexDirection: "row", flexWrap: "wrap", gap: 12, width: 228, justifyContent: "center" },
  gridCard:  { width: 100, height: 100, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center", gap: 8 },
  gridCardOn:{ borderColor: colors.primary, backgroundColor: colors.primary + "10" },
  gridIcon:  { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primary + "12", alignItems: "center", justifyContent: "center" },
  gridLabel: { fontSize: 11, fontWeight: "700", color: colors.textSecondary },
  featureDetail:     { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 16, width: SW * 0.78, maxWidth: 320, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.primary + "40", padding: 14 },
  featureDetailIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  featureDetailTitle:{ fontSize: 14, fontWeight: "800", color: colors.textPrimary },
  featureDetailSub:  { fontSize: 12, color: colors.textMuted, marginTop: 2, lineHeight: 17 },

  // Slide 3 — Muse chat
  chatCard:      { width: SW * 0.78, maxWidth: 320, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  chatHeader:    { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.separator },
  chatHeaderDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  chatHeaderTxt: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  chatBody:      { padding: 12, gap: 10, minHeight: 140 },
  bubbleRow:     { flexDirection: "row", alignItems: "flex-end", gap: 6, maxWidth: "100%" },
  bubbleRowUser: { justifyContent: "flex-end" },
  bubbleRowMuse: { justifyContent: "flex-start" },
  bubbleAvatar:  { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  chatBubble:    { maxWidth: "82%", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  chatBubbleUser:{ backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  chatBubbleMuse:{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.cardBorder, borderBottomLeftRadius: 4 },
  chatTxt:       { fontSize: 11, lineHeight: 16, color: colors.textPrimary },
  chatTxtUser:   { color: colors.bg, fontWeight: "500" },
  typingBubble:  { paddingVertical: 12 },
  typingDots:    { flexDirection: "row", gap: 4 },
  typingDot:     { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.textMuted },
  museTapWrap:   { alignItems: "center", marginTop: 14, gap: 6 },
  museFab:       { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: colors.bg },
  museTapHint:   { fontSize: 11, color: colors.textMuted, fontWeight: "600" },
});

// ── Screen styles ────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  topBar:    { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 22, paddingTop: 8, paddingBottom: 4 },
  tagPill:   { backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 1, borderColor: colors.cardBorder },
  tagTxt:    { fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  skipBtn:   { paddingHorizontal: 8, paddingVertical: 6 },
  skipTxt:   { fontSize: 14, fontWeight: "600", color: colors.textMuted },

  pager:      { flex: 1 },
  slidePage:  { flex: 1 },
  visualArea: { flex: 1, minHeight: SH * 0.38, alignItems: "center", justifyContent: "center" },

  textBlock: { paddingHorizontal: 26, paddingBottom: 8, gap: 10, flexShrink: 0 },
  title:     { fontSize: 38, fontWeight: "800", letterSpacing: -1.5, lineHeight: 44, color: colors.textPrimary },
  body:      { fontSize: 15, color: colors.textSecondary, lineHeight: 24 },

  footer:    { paddingHorizontal: 22, paddingBottom: Platform.OS === "ios" ? 10 : 16, gap: 18, paddingTop: 16 },
  dots:      { flexDirection: "row", gap: 8, alignSelf: "center" },
  dot:       { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.cardBorder },
  dotActive: { width: 28, height: 8, borderRadius: 4 },
  cta:       { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 18, paddingVertical: 18 },
  ctaTxt:    { fontSize: 17, fontWeight: "800", color: colors.bg },
});
