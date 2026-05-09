import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, SafeAreaView,
  Animated, StatusBar, Platform, ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { useFocusEffect } from "expo-router";
import { Sparkles, Camera, Fingerprint, Shirt, Star, Zap, TrendingUp, ChevronRight, Lock } from "lucide-react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import colors from "@/constants/colors";

const ND = Platform.OS !== "web";

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good Morning";
  if (h < 18) return "Good Afternoon";
  return "Good Evening";
}

function getTribe(analyses: any[]) {
  const text = analyses.map((a: any) => a.category.toLowerCase()).join(" ");
  if (text.match(/luxury|quiet|minimal|refined/)) return "Quiet Luxury";
  if (text.match(/street|urban|casual|hype/))     return "Streetcore";
  if (text.match(/classic|formal|elegant/))        return "Classic Elegance";
  if (text.match(/dark|academic|gothic/))          return "Dark Academia";
  if (text.match(/boho|bohemian|romantic/))        return "Bohemian Romance";
  return "Modern Eclectic";
}

export default function DashboardScreen() {
  const router = useRouter();
  const [analyses, setAnalyses]     = useState<any[]>([]);
  const [wardrobeCount, setWardrobe]= useState(0);
  const [dataLoaded, setDataLoaded] = useState(false);

  // Animations
  const headerFade  = useRef(new Animated.Value(0)).current;
  const heroFade    = useRef(new Animated.Value(0)).current;
  const heroY       = useRef(new Animated.Value(24)).current;
  const card1Fade   = useRef(new Animated.Value(0)).current;
  const card1Y      = useRef(new Animated.Value(20)).current;
  const card2Fade   = useRef(new Animated.Value(0)).current;
  const card2Y      = useRef(new Animated.Value(20)).current;
  const statsFade   = useRef(new Animated.Value(0)).current;
  const statsY      = useRef(new Animated.Value(16)).current;
  const shimmer     = useRef(new Animated.Value(0)).current;
  const pulseScale  = useRef(new Animated.Value(1)).current;
  const pulseOp     = useRef(new Animated.Value(0.6)).current;
  const floatAnim   = useRef(new Animated.Value(0)).current;
  const orb1X       = useRef(new Animated.Value(0)).current;
  const orb1Y       = useRef(new Animated.Value(0)).current;
  const orb2X       = useRef(new Animated.Value(0)).current;
  const analyzeScale= useRef(new Animated.Value(1)).current;

  useFocusEffect(useCallback(() => {
    loadData();
  }, []));

  const loadData = async () => {
    try {
      const [dnaRaw, wardrobeRaw, onboarding] = await Promise.all([
        AsyncStorage.getItem("style_dna_history"),
        AsyncStorage.getItem("wardrobe_items"),
        AsyncStorage.getItem("hasSeenOnboarding"),
      ]);
      if (!onboarding) {
        await AsyncStorage.setItem("hasSeenOnboarding", "true");
        router.replace("/onboarding" as any);
        return;
      }
      setAnalyses(dnaRaw ? JSON.parse(dnaRaw) : []);
      const items = wardrobeRaw ? JSON.parse(wardrobeRaw) : [];
      setWardrobe(items.length);
      setDataLoaded(true);
    } catch {
      setDataLoaded(true);
    }
  };

  useEffect(() => {
    // Entrance stagger
    Animated.stagger(80, [
      Animated.parallel([
        Animated.timing(headerFade, { toValue: 1, duration: 600, useNativeDriver: ND }),
      ]),
      Animated.parallel([
        Animated.timing(heroFade, { toValue: 1, duration: 600, useNativeDriver: ND }),
        Animated.timing(heroY,    { toValue: 0, duration: 500, useNativeDriver: ND }),
      ]),
      Animated.parallel([
        Animated.timing(card1Fade,  { toValue: 1, duration: 500, useNativeDriver: ND }),
        Animated.timing(card1Y,     { toValue: 0, duration: 450, useNativeDriver: ND }),
      ]),
      Animated.parallel([
        Animated.timing(card2Fade,  { toValue: 1, duration: 500, useNativeDriver: ND }),
        Animated.timing(card2Y,     { toValue: 0, duration: 450, useNativeDriver: ND }),
      ]),
      Animated.parallel([
        Animated.timing(statsFade,  { toValue: 1, duration: 500, useNativeDriver: ND }),
        Animated.timing(statsY,     { toValue: 0, duration: 450, useNativeDriver: ND }),
      ]),
    ]).start();

    // Looping animations
    Animated.loop(Animated.sequence([
      Animated.timing(shimmer,   { toValue: 1, duration: 2000, useNativeDriver: ND }),
      Animated.timing(shimmer,   { toValue: 0, duration: 2000, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.parallel([
        Animated.timing(pulseScale, { toValue: 1.6, duration: 1800, useNativeDriver: ND }),
        Animated.timing(pulseOp,    { toValue: 0,   duration: 1800, useNativeDriver: ND }),
      ]),
      Animated.parallel([
        Animated.timing(pulseScale, { toValue: 1, duration: 0, useNativeDriver: ND }),
        Animated.timing(pulseOp,    { toValue: 0.6, duration: 0, useNativeDriver: ND }),
      ]),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(floatAnim, { toValue: 1, duration: 3200, useNativeDriver: ND }),
      Animated.timing(floatAnim, { toValue: 0, duration: 3200, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(orb1X, { toValue: 28,  duration: 7000, useNativeDriver: ND }),
      Animated.timing(orb1X, { toValue: -18, duration: 6000, useNativeDriver: ND }),
      Animated.timing(orb1X, { toValue: 0,   duration: 5000, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(orb1Y, { toValue: 20,  duration: 6000, useNativeDriver: ND }),
      Animated.timing(orb1Y, { toValue: -15, duration: 5500, useNativeDriver: ND }),
      Animated.timing(orb1Y, { toValue: 0,   duration: 5000, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(orb2X, { toValue: -22, duration: 8000, useNativeDriver: ND }),
      Animated.timing(orb2X, { toValue: 14,  duration: 7000, useNativeDriver: ND }),
      Animated.timing(orb2X, { toValue: 0,   duration: 6000, useNativeDriver: ND }),
    ])).start();
  }, []);

  const shimmerOp  = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  const floatY     = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -7] });

  const pressIn  = (a: Animated.Value) => Animated.spring(a, { toValue: 0.95, useNativeDriver: ND, speed: 40, bounciness: 4  }).start();
  const pressOut = (a: Animated.Value) => Animated.spring(a, { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 10 }).start();

  const tribe    = analyses.length > 0 ? getTribe(analyses) : null;
  const avgScore = analyses.length > 0 ? Math.round(analyses.reduce((s: number, a: any) => s + a.rating, 0) / analyses.length * 10) / 10 : null;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Background orbs */}
      <Animated.View style={[styles.orb1, { transform: [{ translateX: orb1X }, { translateY: orb1Y }] }]} />
      <Animated.View style={[styles.orb2, { transform: [{ translateX: orb2X }] }]} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* Header */}
        <Animated.View style={[styles.header, { opacity: headerFade }]}>
          <View>
            <Text style={styles.greeting}>{getGreeting()}</Text>
            <Text style={styles.headerTitle}>Your Style Hub</Text>
          </View>
          <Animated.View style={{ opacity: shimmerOp }}>
            <View style={styles.headerBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.headerBadgeText}>LIVE AI</Text>
            </View>
          </Animated.View>
        </Animated.View>

        {/* Hero Analyze CTA */}
        <Animated.View style={[{ opacity: heroFade, transform: [{ translateY: heroY }] }]}>
          <Animated.View style={{ transform: [{ scale: analyzeScale }] }}>
            <TouchableOpacity
              style={styles.analyzeHero}
              onPress={() => router.push("/analyze" as any)}
              onPressIn={() => pressIn(analyzeScale)}
              onPressOut={() => pressOut(analyzeScale)}
              activeOpacity={1}
            >
              <View style={styles.analyzeHeroGlow} />
              <View style={styles.analyzeLeft}>
                <Animated.View style={{ transform: [{ translateY: floatY }] }}>
                  <View style={styles.analyzeIconWrap}>
                    <Animated.View style={[styles.analyzePulse, { transform: [{ scale: pulseScale }], opacity: pulseOp }]} />
                    <Sparkles size={32} color={colors.primary} strokeWidth={1.5} />
                  </View>
                </Animated.View>
                <View style={styles.analyzeText}>
                  <Text style={styles.analyzeTitle}>Analyze Your Outfit</Text>
                  <Text style={styles.analyzeSub}>Tap to upload & get instant AI style feedback</Text>
                </View>
              </View>
              <View style={styles.analyzeArrow}>
                <ChevronRight size={20} color={colors.primary} strokeWidth={2.5} />
              </View>
            </TouchableOpacity>
          </Animated.View>
        </Animated.View>

        {/* Quick-action row: Camera + Gallery */}
        <Animated.View style={[styles.quickRow, { opacity: heroFade }]}>
          <TouchableOpacity style={styles.quickBtn} onPress={() => router.push("/analyze" as any)} activeOpacity={0.85}>
            <Camera size={18} color={colors.primary} strokeWidth={1.8} />
            <Text style={styles.quickBtnText}>Camera</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickBtn} onPress={() => router.push("/analyze" as any)} activeOpacity={0.85}>
            <Sparkles size={18} color={colors.primary} strokeWidth={1.8} />
            <Text style={styles.quickBtnText}>Gallery</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickBtn} onPress={() => router.push("/(tabs)/wardrobe" as any)} activeOpacity={0.85}>
            <Shirt size={18} color={colors.primary} strokeWidth={1.8} />
            <Text style={styles.quickBtnText}>Wardrobe</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Style DNA teaser card */}
        <Animated.View style={[{ opacity: card1Fade, transform: [{ translateY: card1Y }] }]}>
          <TouchableOpacity
            style={[styles.card, tribe ? styles.cardActive : styles.cardLocked]}
            onPress={() => router.push("/(tabs)/dna" as any)}
            activeOpacity={0.88}
          >
            <View style={styles.cardLeft}>
              <View style={[styles.cardIconWrap, tribe ? styles.cardIconActive : styles.cardIconLocked]}>
                {tribe
                  ? <Fingerprint size={22} color={colors.primary} strokeWidth={1.8} />
                  : <Lock size={20} color={colors.textMuted} strokeWidth={1.8} />
                }
              </View>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>Style DNA</Text>
                {tribe
                  ? <Text style={styles.cardSub}>{tribe} · {avgScore}/10 avg</Text>
                  : <Text style={styles.cardSub}>Analyze an outfit to unlock</Text>
                }
              </View>
            </View>
            <ChevronRight size={18} color={tribe ? colors.primary : colors.textMuted} strokeWidth={2} />
          </TouchableOpacity>
        </Animated.View>

        {/* Wardrobe teaser card */}
        <Animated.View style={[{ opacity: card2Fade, transform: [{ translateY: card2Y }] }]}>
          <TouchableOpacity
            style={[styles.card, wardrobeCount > 0 ? styles.cardActive : styles.cardLocked]}
            onPress={() => router.push("/(tabs)/wardrobe" as any)}
            activeOpacity={0.88}
          >
            <View style={styles.cardLeft}>
              <View style={[styles.cardIconWrap, wardrobeCount > 0 ? styles.cardIconActive : styles.cardIconLocked]}>
                <Shirt size={22} color={wardrobeCount > 0 ? colors.primary : colors.textMuted} strokeWidth={1.8} />
              </View>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>My Wardrobe</Text>
                {wardrobeCount > 0
                  ? <Text style={styles.cardSub}>{wardrobeCount} item{wardrobeCount !== 1 ? "s" : ""} scanned</Text>
                  : <Text style={styles.cardSub}>Scan your first clothing item</Text>
                }
              </View>
            </View>
            <ChevronRight size={18} color={wardrobeCount > 0 ? colors.primary : colors.textMuted} strokeWidth={2} />
          </TouchableOpacity>
        </Animated.View>

        {/* Stats strip */}
        <Animated.View style={[styles.statsStrip, { opacity: statsFade, transform: [{ translateY: statsY }] }]}>
          {[
            { icon: <Zap size={14} color={colors.primary} strokeWidth={2} />,       label: "Looks", value: analyses.length.toString()        },
            { icon: <Star size={14} color={colors.primary} fill={colors.primary} strokeWidth={1.5} />, label: "Avg Score", value: avgScore ? `${avgScore}` : "—" },
            { icon: <TrendingUp size={14} color={colors.primary} strokeWidth={2} />, label: "Wardrobe", value: wardrobeCount.toString()        },
          ].map((stat, i) => (
            <View key={i} style={[styles.statBox, i < 2 && { borderRightWidth: 1, borderRightColor: colors.separator }]}>
              {stat.icon}
              <Text style={styles.statVal}>{stat.value}</Text>
              <Text style={styles.statLbl}>{stat.label}</Text>
            </View>
          ))}
        </Animated.View>

        {/* Recent history */}
        {analyses.length > 0 && (
          <Animated.View style={{ opacity: statsFade }}>
            <View style={styles.sectionRow}>
              <View style={styles.sectionDot} />
              <Text style={styles.sectionTitle}>RECENT ANALYSES</Text>
            </View>
            {[...analyses].reverse().slice(0, 3).map((a: any, i: number) => (
              <View key={i} style={styles.historyItem}>
                <View style={styles.historyDot} />
                <View style={styles.historyBody}>
                  <Text style={styles.historyCat}>{a.category}</Text>
                  <Text style={styles.historyDate}>{new Date(a.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</Text>
                </View>
                <View style={styles.historyScore}>
                  <Text style={styles.historyScoreText}>{a.rating}/10</Text>
                </View>
              </View>
            ))}
          </Animated.View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  orb1: { position: "absolute", width: 360, height: 360, borderRadius: 180, backgroundColor: colors.primary, opacity: 0.05, top: -80, right: -100 },
  orb2: { position: "absolute", width: 260, height: 260, borderRadius: 130, backgroundColor: colors.accent,  opacity: 0.03, bottom: 120, left: -80 },

  scroll: { paddingHorizontal: 18, paddingBottom: 16, gap: 14 },

  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 14, paddingBottom: 4 },
  greeting: { fontSize: 13, color: colors.textMuted, fontWeight: "500" as const },
  headerTitle: { fontSize: 24, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.6, marginTop: 2 },
  headerBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
  headerBadgeText: { fontSize: 11, fontWeight: "700" as const, color: colors.textSecondary, letterSpacing: 1.5 },

  // Main CTA
  analyzeHero: { backgroundColor: colors.card, borderRadius: 22, padding: 20, borderWidth: 1.5, borderColor: colors.primary + "33", flexDirection: "row", alignItems: "center", overflow: "hidden" },
  analyzeHeroGlow: { position: "absolute", top: 0, left: 0, right: 0, height: "50%", backgroundColor: colors.primary, opacity: 0.04 },
  analyzeLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 14 },
  analyzeIconWrap: { width: 58, height: 58, borderRadius: 18, backgroundColor: colors.primary + "14", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center", position: "relative" },
  analyzePulse: { position: "absolute", width: 58, height: 58, borderRadius: 18, borderWidth: 1.5, borderColor: colors.primary },
  analyzeText: { flex: 1, gap: 4 },
  analyzeTitle: { fontSize: 18, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.3 },
  analyzeSub: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  analyzeArrow: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.primary + "14", alignItems: "center", justifyContent: "center" },

  // Quick row
  quickRow: { flexDirection: "row", gap: 10 },
  quickBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 14, paddingVertical: 12 },
  quickBtnText: { fontSize: 12, fontWeight: "700" as const, color: colors.textSecondary },

  // Feature cards
  card: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 18, padding: 16, borderWidth: 1 },
  cardActive: { backgroundColor: colors.card, borderColor: colors.primary + "30" },
  cardLocked: { backgroundColor: colors.card, borderColor: colors.cardBorder, opacity: 0.75 },
  cardLeft: { flexDirection: "row", alignItems: "center", gap: 14, flex: 1 },
  cardIconWrap: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  cardIconActive: { backgroundColor: colors.primary + "14", borderWidth: 1, borderColor: colors.primary + "30" },
  cardIconLocked: { backgroundColor: colors.surface },
  cardText: { flex: 1, gap: 3 },
  cardTitle: { fontSize: 16, fontWeight: "700" as const, color: colors.textPrimary },
  cardSub: { fontSize: 12, color: colors.textMuted },

  // Stats strip
  statsStrip: { flexDirection: "row", backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, paddingVertical: 16 },
  statBox: { flex: 1, alignItems: "center", gap: 4 },
  statVal: { fontSize: 18, fontWeight: "800" as const, color: colors.textPrimary },
  statLbl: { fontSize: 10, color: colors.textMuted, letterSpacing: 0.3 },

  // Recent
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4, marginTop: 4 },
  sectionDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary },
  sectionTitle: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  historyItem: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.separator },
  historyDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, flexShrink: 0 },
  historyBody: { flex: 1, gap: 2 },
  historyCat: { fontSize: 14, fontWeight: "600" as const, color: colors.textPrimary },
  historyDate: { fontSize: 11, color: colors.textMuted },
  historyScore: { backgroundColor: colors.card, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: colors.cardBorder },
  historyScoreText: { fontSize: 13, fontWeight: "700" as const, color: colors.primary },
});
