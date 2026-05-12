import React, { useState, useRef, useCallback } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Animated,
  ScrollView, Dimensions, Platform, StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Camera, Sparkles, Wand2, Crown, Shirt, Fingerprint,
  ArrowRight, Star, ShoppingBag, Zap,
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

// ── Visual compositions ──────────────────────────────────────────────────────

function Slide1Visual() {
  const pulse = useRef(new Animated.Value(1)).current;
  React.useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1.08, duration: 1600, useNativeDriver: ND }),
      Animated.timing(pulse, { toValue: 1,    duration: 1600, useNativeDriver: ND }),
    ])).start();
  }, []);

  return (
    <View style={vis.root}>
      {/* Glow orb */}
      <Animated.View style={[vis.orb, { transform: [{ scale: pulse }] }]} />

      {/* Main large icon */}
      <View style={vis.mainIcon}>
        <Sparkles size={52} color={colors.primary} strokeWidth={1.4} />
      </View>

      {/* Floating item cards */}
      <View style={[vis.chip, vis.chipTL]}>
        <Camera size={16} color={colors.primary} strokeWidth={2} />
        <Text style={vis.chipTxt}>Analyse</Text>
      </View>
      <View style={[vis.chip, vis.chipBR]}>
        <Star size={16} color="#FFD700" strokeWidth={2} />
        <Text style={vis.chipTxt}>9.2 / 10</Text>
      </View>
      <View style={[vis.chip, vis.chipBL]}>
        <Zap size={16} color="#9B7FE8" strokeWidth={2} />
        <Text style={vis.chipTxt}>Smart</Text>
      </View>
      <View style={[vis.scoreBadge]}>
        <Text style={vis.scoreNum}>9.2</Text>
        <Text style={vis.scoreLabel}>Style Score</Text>
      </View>
    </View>
  );
}

function Slide2Visual() {
  return (
    <View style={vis.root}>
      <View style={[vis.orb, { backgroundColor: "#9B7FE820" }]} />

      <View style={vis.gridWrap}>
        {[
          { Icon: Shirt,   label: "Tops",      color: colors.primary },
          { Icon: Crown,   label: "Celebrity", color: colors.primary },
          { Icon: ShoppingBag, label: "Shop",  color: colors.primary },
          { Icon: Fingerprint, label: "DNA",   color: colors.primary },
        ].map(({ Icon, label, color }, i) => (
          <View key={i} style={[vis.gridCard, { borderColor: color + "30" }]}>
            <View style={[vis.gridIcon, { backgroundColor: color + "16" }]}>
              <Icon size={24} color={color} strokeWidth={1.6} />
            </View>
            <Text style={[vis.gridLabel, { color }]}>{label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Slide3Visual() {
  const spin  = useRef(new Animated.Value(0)).current;
  const glow  = useRef(new Animated.Value(0.5)).current;

  React.useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1,   duration: 1800, useNativeDriver: ND }),
      Animated.timing(glow, { toValue: 0.5, duration: 1800, useNativeDriver: ND }),
    ])).start();
  }, []);

  const sparklePositions = [
    { top: "18%", left: "20%" },
    { top: "22%", right: "16%" },
    { top: "62%", left: "18%" },
    { top: "65%", right: "22%" },
    { top: "42%", left: "12%" },
    { top: "40%", right: "10%" },
  ] as const;

  return (
    <View style={vis.root}>
      <Animated.View style={[vis.orb, vis.orbLarge, { opacity: glow }]} />

      {/* Floating sparkles */}
      {sparklePositions.map((pos, i) => (
        <View key={i} style={[vis.spark, pos as any]}>
          <Sparkles size={12 + (i % 3) * 4} color={colors.primary} strokeWidth={1.5} />
        </View>
      ))}

      {/* Center Muse icon */}
      <View style={vis.museCenter}>
        <Animated.View style={[vis.museBorder, { opacity: glow, transform: [{ scale: glow.interpolate({ inputRange: [0.5, 1], outputRange: [0.95, 1.05] }) }] }]} />
        <View style={vis.museInner}>
          <Wand2 size={44} color={colors.bg} strokeWidth={1.8} />
        </View>
      </View>

      <View style={[vis.chip, vis.chipTL]}>
        <Wand2 size={13} color={colors.primary} strokeWidth={2} />
        <Text style={vis.chipTxt}>Muse</Text>
      </View>
      <View style={[vis.chip, vis.chipBR]}>
        <Text style={vis.chipTxt}>✨ Ask me anything</Text>
      </View>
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

  const goTo = (i: number) => {
    scrollRef.current?.scrollTo({ x: i * SW, animated: true });
    setIdx(i);
    animateText();
  };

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

      {/* Visuals — horizontal pageable */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEnabled={false}
        style={s.visualScroll}
      >
        {SLIDES.map((sl, i) => (
          <View key={i} style={[s.visualPage, { width: SW }]}>
            <sl.Visual />
          </View>
        ))}
      </ScrollView>

      {/* Text content */}
      <Animated.View style={[s.textBlock, { opacity: textFade, transform: [{ translateY: textY }] }]}>
        <Text style={[s.title, { color: colors.textPrimary }]}>
          {slide.title.split("\n").map((line, li) => (
            <Text key={li}>
              {li === 0 ? <Text style={{ color: slide.accent }}>{line}</Text> : line}
              {"\n"}
            </Text>
          ))}
        </Text>
        <Text style={s.body}>{slide.body}</Text>
      </Animated.View>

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
  root:      { flex: 1, alignItems: "center", justifyContent: "center" },
  orb:       { position: "absolute", width: 220, height: 220, borderRadius: 110, backgroundColor: colors.primary + "18" },
  orbLarge:  { width: 260, height: 260, borderRadius: 130, backgroundColor: colors.primary + "20" },
  mainIcon:  { width: 120, height: 120, borderRadius: 30, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.primary + "40", alignItems: "center", justifyContent: "center" },

  chip:      { position: "absolute", flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7 },
  chipTL:    { top: "20%", left: "10%" },
  chipBR:    { bottom: "22%", right: "8%" },
  chipBL:    { bottom: "26%", left: "8%" },
  chipTxt:   { fontSize: 12, fontWeight: "700", color: colors.textSecondary },

  scoreBadge:{ position: "absolute", top: "16%", right: "12%", backgroundColor: colors.primary, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, alignItems: "center" },
  scoreNum:  { fontSize: 20, fontWeight: "800", color: colors.bg },
  scoreLabel:{ fontSize: 10, fontWeight: "700", color: colors.bg + "CC" },

  gridWrap:  { flexDirection: "row", flexWrap: "wrap", gap: 14, width: 220 },
  gridCard:  { width: 96, height: 96, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  gridIcon:  { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  gridLabel: { fontSize: 11, fontWeight: "700" },

  spark:     { position: "absolute" },

  museCenter:{ alignItems: "center", justifyContent: "center" },
  museBorder:{ position: "absolute", width: 120, height: 120, borderRadius: 60, borderWidth: 1.5, borderColor: colors.primary + "60" },
  museInner: { width: 90, height: 90, borderRadius: 45, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
});

// ── Screen styles ────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  topBar:    { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 22, paddingTop: 8, paddingBottom: 4 },
  tagPill:   { backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 1, borderColor: colors.cardBorder },
  tagTxt:    { fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  skipBtn:   { paddingHorizontal: 8, paddingVertical: 6 },
  skipTxt:   { fontSize: 14, fontWeight: "600", color: colors.textMuted },

  visualScroll:{ flex: 1 },
  visualPage:  { height: "100%", alignItems: "center", justifyContent: "center" },

  textBlock: { paddingHorizontal: 26, paddingBottom: 8, gap: 10 },
  title:     { fontSize: 38, fontWeight: "800", letterSpacing: -1.5, lineHeight: 44, color: colors.textPrimary },
  body:      { fontSize: 15, color: colors.textSecondary, lineHeight: 24 },

  footer:    { paddingHorizontal: 22, paddingBottom: Platform.OS === "ios" ? 10 : 16, gap: 18, paddingTop: 16 },
  dots:      { flexDirection: "row", gap: 8, alignSelf: "center" },
  dot:       { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.cardBorder },
  dotActive: { width: 28, height: 8, borderRadius: 4 },
  cta:       { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 18, paddingVertical: 18 },
  ctaTxt:    { fontSize: 17, fontWeight: "800", color: colors.bg },
});
