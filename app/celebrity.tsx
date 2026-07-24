import React, { useRef, useState, useCallback, useEffect } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, Dimensions, Platform, Linking, Animated, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Crown, Image as ImageIcon, Camera, ExternalLink,
  Tag, RotateCcw, ShoppingBag, Star, User, CheckCircle2,
  AlertCircle, ChevronDown, ChevronUp, Palette, Ruler, Download,
  ClipboardList, Layers, Shirt, ScanFace, Loader2, Lightbulb, TrendingUp, Sparkles,
} from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";
import { generateObject } from "@rork-ai/toolkit-sdk";
import { requestImageEdit } from "@/lib/imageEdit";
import { stripRorkWatermark } from "@/lib/rorkWatermark";
import { z } from "zod";
import ScreenHeader from "@/components/ScreenHeader";
import ReferencePhotoGuide from "@/components/ReferencePhotoGuide";
import MagicalLoader from "@/components/MagicalLoader";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import { useAiCredits } from "@/context/CreditsContext";
import { useMaybeShowInterstitial } from "@/lib/ads/useMaybeShowInterstitial";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";
import colors from "@/constants/colors";
import { loadStylePreferences, buildPrefsPromptSnippet, StylePreferences, DEFAULT_PREFS } from "@/lib/stylePreferences";
import {
  ensureCameraPermission,
  ensureMediaLibraryPermission,
  ensureSaveToGalleryPermission,
} from "@/lib/mediaPermissions";
import { useProfile } from "@/context/ProfileContext";
import { RETAILERS, googleShoppingUrl } from "@/lib/retailers";

const { width } = Dimensions.get("window");
const ND = Platform.OS !== "web";
const COMP_W = width - 32; // tryOnCard has marginHorizontal:16

/** Empty-state hero — same geometry as Wardrobe / Analyze (clipped emblem + pulse). */
const EMP_EMBLEM = 152;
const EMP_GLOW_SZ = 130;
const EMP_RING_SZ = 100;
const EMP_INNER_SZ = 78;
const EMP_GLOW_OFF = (EMP_EMBLEM - EMP_GLOW_SZ) / 2;
const EMP_RING_OFF = (EMP_EMBLEM - EMP_RING_SZ) / 2;
const EMP_PULSE_MAX = 1.55;

// ── Schemas ─────────────────────────────────────────────────────────────────

const celebSchema = z.object({
  look_name: z.string(),
  vibe: z.string(),
  style_era: z.string(),
  overall_aesthetic: z.string(),
  items: z.array(z.object({
    name: z.string(),
    description: z.string(),
    color: z.string(),
    price_range: z.string(),
    search_query: z.string(),
    dupe_tip: z.string(),
  })),
  styling_notes: z.string(),
});

const tryOnSchema = z.object({
  compatibility_score: z.number().min(1).max(10),
  verdict: z.string(),
  overall_vibe_on_you: z.string(),
  what_works: z.array(z.string()),
  what_to_adjust: z.array(z.string()),
  color_compatibility: z.string(),
  fit_advice: z.string(),
  confidence_boost: z.string(),
});

type CelebResult = z.infer<typeof celebSchema>;
type TryOnResult = z.infer<typeof tryOnSchema>;

// ── Helpers ──────────────────────────────────────────────────────────────────

function getPriceColor(range: string) {
  const lo = range.toLowerCase();
  if (lo.includes("budget")) return colors.success;
  if (lo.includes("luxury") || lo.includes("designer") || lo.includes("premium")) return colors.primary;
  return colors.warning;
}

function colorFromName(c: string): string {
  const lo = c.toLowerCase();
  if (lo.includes("black")) return "#2a2a2a";
  if (lo.includes("white")) return "#e8e8e8";
  if (lo.includes("navy")) return "#1a2a4a";
  if (lo.includes("red")) return "#c0392b";
  if (lo.includes("blue")) return "#2980b9";
  if (lo.includes("green")) return "#27ae60";
  if (lo.includes("beige") || lo.includes("cream")) return "#d4c5a0";
  if (lo.includes("grey") || lo.includes("gray")) return "#808080";
  if (lo.includes("brown")) return "#7b5230";
  if (lo.includes("pink")) return "#e91e8c";
  if (lo.includes("purple")) return "#8e44ad";
  if (lo.includes("yellow")) return "#f1c40f";
  if (lo.includes("orange")) return "#e67e22";
  return colors.primary;
}

async function toBase64(uri: string): Promise<string> {
  // Already a data URL — return immediately
  if (uri.startsWith("data:")) return uri;

  // Web: draw the image onto a canvas and export as JPEG base64.
  // This works for blob: URLs without needing fetch or XHR.
  if (Platform.OS === "web") {
    return new Promise<string>((resolve, reject) => {
      const img = new (window as any).Image() as HTMLImageElement;
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const MAX = 1024;
          const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
          canvas.width = Math.round(img.naturalWidth * scale);
          canvas.height = Math.round(img.naturalHeight * scale);
          const ctx = canvas.getContext("2d");
          if (!ctx) { reject(new Error("No canvas context")); return; }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.75));
        } catch (e) { reject(e); }
      };
      img.onerror = () => reject(new Error("Failed to load image onto canvas"));
      img.src = uri;
    });
  }

  // Native: use XMLHttpRequest + FileReader
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.responseType = "blob";
    xhr.onload = () => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(xhr.response);
    };
    xhr.onerror = () => reject(new Error("XHR failed"));
    xhr.open("GET", uri);
    xhr.send();
  });
}

// ── Sparkle flow animation ────────────────────────────────────────────────────

const SPARK_CHARS = ["✦", "✧", "★", "✦", "·", "✧", "✦", "✦"];
const SPARK_COLORS = [colors.primary, "#E8D090", "rgba(255,255,255,0.85)", colors.primary];

function SparkleFlow({ active }: { active: boolean }) {
  const NUM = 16;
  const particles = useRef(
    Array.from({ length: NUM }, (_, i) => ({
      progress: new Animated.Value(0),
      topPct:   10 + Math.round((i / (NUM - 1)) * 80),
      delay:    i * 120,
      char:     SPARK_CHARS[i % SPARK_CHARS.length],
      fontSize: 8 + (i % 4) * 4,
      colorIdx: i % 4,
    }))
  ).current;

  useEffect(() => {
    if (!active) {
      particles.forEach(p => p.progress.setValue(0));
      return;
    }
    const loops = particles.map(p =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(p.delay % 1000),
          Animated.timing(p.progress, { toValue: 1, duration: 850 + (p.delay % 5) * 120, useNativeDriver: ND }),
          Animated.timing(p.progress, { toValue: 0, duration: 0, useNativeDriver: ND }),
        ])
      )
    );
    loops.forEach(l => l.start());
    return () => { loops.forEach(l => l.stop()); particles.forEach(p => p.progress.setValue(0)); };
  }, [active]);

  if (!active) return null;

  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden", pointerEvents: "none" }]}>
      {particles.map((p, i) => {
        const translateX = p.progress.interpolate({ inputRange: [0, 1], outputRange: [-24, COMP_W + 24] });
        const opacity    = p.progress.interpolate({ inputRange: [0, 0.1, 0.75, 1], outputRange: [0, 1, 0.9, 0] });
        const scale      = p.progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.3, 1.6, 0.4] });
        return (
          <Animated.Text
            key={i}
            style={{
              position: "absolute" as const,
              top: `${p.topPct}%` as any,
              left: 0,
              fontSize: p.fontSize,
              color: SPARK_COLORS[p.colorIdx],
              opacity,
              transform: [{ translateX }, { scale }],
              textShadow: `0 0 10px ${colors.primary}`,
            }}
          >
            {p.char}
          </Animated.Text>
        );
      })}
      {/* central glow bloom */}
      <View
        style={{
          position: "absolute" as const,
          top: "20%",
          left: "30%",
          right: "30%",
          height: "60%",
          borderRadius: 60,
          backgroundColor: colors.primary,
          opacity: 0.07,
        }}
      />
    </View>
  );
}

// ── Collapsible analytics section ──────────────────────────────────────────

function AnalyticsAccordion({ result, scoreAnim }: { result: TryOnResult; scoreAnim: Animated.Value }) {
  const [open, setOpen] = useState(false);
  const heightAnim = useRef(new Animated.Value(0)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;

  const toggle = () => {
    const toValue = open ? 0 : 1;
    Animated.parallel([
      Animated.spring(heightAnim, { toValue, useNativeDriver: false, speed: 20, bounciness: 4 }),
      Animated.timing(rotateAnim, { toValue, duration: 250, useNativeDriver: ND }),
    ]).start();
    setOpen(!open);
  };

  const maxH = heightAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 900] });
  const rotate = rotateAnim.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });

  const score = result.compatibility_score;
  const scoreColor = score >= 8 ? colors.success : score >= 6 ? colors.warning : colors.accent;
  const scoreWidth = scoreAnim.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });

  return (
    <View style={acc.wrapper}>
      <TouchableOpacity style={acc.header} onPress={toggle} activeOpacity={0.8}>
        <View style={acc.headerLeft}>
          <ClipboardList size={14} color={colors.primary} strokeWidth={2} />
          <Text style={acc.headerTitle}>AI STYLE ANALYSIS</Text>
          <View style={[acc.scorePill, { backgroundColor: scoreColor + "22", borderColor: scoreColor + "55" }]}>
            <Text style={[acc.scorePillTxt, { color: scoreColor }]}>{score}/10</Text>
          </View>
        </View>
        <Animated.View style={{ transform: [{ rotate }] }}>
          <ChevronDown size={18} color={colors.textMuted} strokeWidth={2} />
        </Animated.View>
      </TouchableOpacity>

      <Animated.View style={[acc.body, { maxHeight: maxH, overflow: "hidden" }]}>
        <View style={acc.bodyInner}>
          {/* Verdict */}
          <View style={[acc.verdictBox, { borderColor: scoreColor + "44", backgroundColor: scoreColor + "0E" }]}>
            <Text style={[acc.verdictTxt, { color: scoreColor }]}>{result.verdict}</Text>
          </View>

          {/* Score bar */}
          <View style={acc.scoreWrap}>
            <View style={acc.scoreTopRow}>
              <Text style={acc.scoreLabel}>COMPATIBILITY SCORE</Text>
              <Text style={[acc.scoreVal, { color: scoreColor }]}>{score}/10</Text>
            </View>
            <View style={acc.scoreTrack}>
              <Animated.View style={[acc.scoreFill, { width: scoreWidth, backgroundColor: scoreColor }]} />
            </View>
          </View>

          {/* Overall vibe */}
          <Text style={acc.vibeText}>{result.overall_vibe_on_you}</Text>

          {/* What works */}
          <View style={acc.block}>
            <View style={acc.blockHeader}>
              <CheckCircle2 size={13} color={colors.success} strokeWidth={2} />
              <Text style={acc.blockTitle}>WHAT WORKS ON YOU</Text>
            </View>
            {result.what_works.map((w, i) => (
              <View key={i} style={acc.listRow}>
                <View style={[acc.dot, { backgroundColor: colors.success }]} />
                <Text style={acc.listTxt}>{w}</Text>
              </View>
            ))}
          </View>

          {/* Adjust */}
          <View style={acc.block}>
            <View style={acc.blockHeader}>
              <AlertCircle size={13} color={colors.warning} strokeWidth={2} />
              <Text style={acc.blockTitle}>STYLE IT YOUR WAY</Text>
            </View>
            {result.what_to_adjust.map((w, i) => (
              <View key={i} style={acc.listRow}>
                <View style={[acc.dot, { backgroundColor: colors.warning }]} />
                <Text style={acc.listTxt}>{w}</Text>
              </View>
            ))}
          </View>

          {/* Color + Fit */}
          <View style={acc.twoCol}>
            <View style={[acc.colCard, { flex: 1 }]}>
              <View style={acc.colHeader}>
                <Palette size={11} color={colors.primary} strokeWidth={2} />
                <Text style={acc.colTitle}>COLOUR</Text>
              </View>
              <Text style={acc.colTxt}>{result.color_compatibility}</Text>
            </View>
            <View style={[acc.colCard, { flex: 1 }]}>
              <View style={acc.colHeader}>
                <Ruler size={11} color={colors.primary} strokeWidth={2} />
                <Text style={acc.colTitle}>FIT</Text>
              </View>
              <Text style={acc.colTxt}>{result.fit_advice}</Text>
            </View>
          </View>

          {/* Boost */}
          <View style={acc.boostBox}>
            <TrendingUp size={12} color={colors.primary} strokeWidth={2} />
            <Text style={acc.boostTxt}>{result.confidence_boost}</Text>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const acc = StyleSheet.create({
  wrapper: { marginTop: 12, borderTopWidth: 1, borderTopColor: colors.separator },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 14 },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerTitle: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  scorePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, borderWidth: 1 },
  scorePillTxt: { fontSize: 11, fontWeight: "800" as const },
  body: {},
  bodyInner: { padding: 14, paddingTop: 0, gap: 14 },
  verdictBox: { borderWidth: 1, borderRadius: 12, padding: 12 },
  verdictTxt: { fontSize: 14, fontWeight: "700" as const, textAlign: "center", lineHeight: 21 },
  scoreWrap: { gap: 8 },
  scoreTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  scoreLabel: { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  scoreVal: { fontSize: 15, fontWeight: "800" as const },
  scoreTrack: { height: 5, backgroundColor: colors.surface, borderRadius: 3, overflow: "hidden" },
  scoreFill: { height: "100%", borderRadius: 3 },
  vibeText: { fontSize: 13, color: colors.textSecondary, lineHeight: 21 },
  block: { gap: 8 },
  blockHeader: { flexDirection: "row", alignItems: "center", gap: 7 },
  blockTitle: { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  listRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8, flexShrink: 0 },
  listTxt: { fontSize: 13, color: colors.textSecondary, lineHeight: 20, flex: 1 },
  twoCol: { flexDirection: "row", gap: 10 },
  colCard: { backgroundColor: colors.surface, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.cardBorder, gap: 6 },
  colHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  colTitle: { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  colTxt: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  boostBox: { flexDirection: "row", alignItems: "flex-start", gap: 8, backgroundColor: colors.primary + "0F", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.primary + "33" },
  boostTxt: { fontSize: 13, color: colors.primary, lineHeight: 19, flex: 1, fontStyle: "italic" as const },
});

// ── Main Component ────────────────────────────────────────────────────────────

export default function CelebrityScreen() {
  const [photo, setPhoto] = useState<string | null>(null);
  const [result, setResult] = useState<CelebResult | null>(null);
  const { profilePhoto: myPhoto, setProfilePhoto: setMyPhoto } = useProfile();
  const [tryOnResult, setTryOnResult] = useState<TryOnResult | null>(null);
  const [tryOnImage, setTryOnImage] = useState<string | null>(null);
  const [showAfter, setShowAfter] = useState(true);
  const {
    balance,
    unlimited,
    ensureCreditsForGeneration,
    commitGenerationCredit,
    refundGenerationCredit,
  } = useAiCredits();
  const maybeShowInterstitial = useMaybeShowInterstitial();
  const [showPaywall, setShowPaywall] = useState(false);

  const camScale = useRef(new Animated.Value(1)).current;
  const galScale = useRef(new Animated.Value(1)).current;
  const scoreAnim = useRef(new Animated.Value(0)).current;
  const emptyFloat = useRef(new Animated.Value(0)).current;
  const emptyPulse = useRef(new Animated.Value(0)).current;
  const emptyPulseScale = useRef(new Animated.Value(1)).current;
  const emptyPulseOp = useRef(new Animated.Value(0.7)).current;

  const pressIn = (a: Animated.Value) => Animated.spring(a, { toValue: 0.92, useNativeDriver: ND, speed: 40, bounciness: 4 }).start();
  const pressOut = (a: Animated.Value) => Animated.spring(a, { toValue: 1, useNativeDriver: ND, speed: 20, bounciness: 8 }).start();

  const prefsRef = React.useRef<StylePreferences>({ ...DEFAULT_PREFS });

  useFocusEffect(useCallback(() => {
    loadStylePreferences().then((p) => { prefsRef.current = p; });
  }, []));

  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(emptyFloat, { toValue: 1, duration: 2800, useNativeDriver: ND }),
      Animated.timing(emptyFloat, { toValue: 0, duration: 2800, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(emptyPulse, { toValue: 1, duration: 1400, useNativeDriver: ND }),
      Animated.timing(emptyPulse, { toValue: 0, duration: 1400, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.parallel([
        Animated.timing(emptyPulseScale, { toValue: EMP_PULSE_MAX, duration: 1600, useNativeDriver: ND }),
        Animated.timing(emptyPulseOp, { toValue: 0, duration: 1600, useNativeDriver: ND }),
      ]),
      Animated.parallel([
        Animated.timing(emptyPulseScale, { toValue: 1, duration: 0, useNativeDriver: ND }),
        Animated.timing(emptyPulseOp, { toValue: 0.6, duration: 0, useNativeDriver: ND }),
      ]),
    ])).start();
  }, []);

  const animateScore = (score: number) => {
    scoreAnim.setValue(0);
    Animated.timing(scoreAnim, { toValue: score / 10, duration: 900, delay: 300, useNativeDriver: false }).start();
  };

  const emptyFloatY = emptyFloat.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
  const emptyGlow = emptyPulse.interpolate({ inputRange: [0, 1], outputRange: [0.05, 0.16] });

  // ── Celeb analysis
  const mutation = useMutation({
    mutationFn: async ({ uri, base64Raw }: { uri: string; base64Raw?: string | null }) => {
      const base64 = base64Raw ? `data:image/jpeg;base64,${base64Raw}` : await toBase64(uri);
      return generateObject({
        messages: [{
          role: "user", content: [
            { type: "image", image: base64 },
            { type: "text", text:
              "This is a celebrity or influencer outfit photo. Analyse the OUTFIT IN THIS PHOTO (do NOT generalise — describe what you actually see).\n\n" +
              "Return JSON with:\n" +
              "1) look_name — creative 2-4 word name.\n" +
              "2) vibe — 2-3 words (e.g. 'Street Luxe', 'Red Carpet Glam').\n" +
              "3) style_era — e.g. '2020s Minimalism'.\n" +
              "4) overall_aesthetic — 2-3 sentences.\n" +
              "5) items — 4-6 entries, one per visible clothing piece or accessory. For EACH item:\n" +
              "   • name — concise, e.g. 'Cropped Faux-Leather Jacket'.\n" +
              "   • description — fabric, cut, detail, fit, length.\n" +
              "   • color — single dominant colour from the photo (e.g. 'black', 'ivory', 'olive').\n" +
              "   • price_range — Indian Rupees (₹) with a category label. Use ONLY these tiers and INR ranges that reflect Indian retail (Myntra/Ajio/Amazon.in/Flipkart):\n" +
              "       - 'Budget: ₹500–₹1,500'\n" +
              "       - 'Mid: ₹1,500–₹4,000'\n" +
              "       - 'Premium: ₹4,000–₹10,000'\n" +
              "       - 'Designer: ₹10,000+'\n" +
              "     Pick the tier that matches a realistic AFFORDABLE dupe a person could buy in India today.\n" +
              "   • search_query — 4-7 lowercase words, NO punctuation, NO brand names, NO words like 'buy/shop/cheap/india/online'. Order: [color] [key detail] [fabric/style] [garment type] [optional fit/length]. Example: 'black cropped faux leather biker jacket'. The query MUST be specific enough that Myntra/Amazon India returns visually similar pieces in the first row.\n" +
              "   • dupe_tip — one short sentence naming a category or store hint (e.g. 'Look under Myntra's Roadster or H&M for the same silhouette under ₹2,000').\n" +
              "6) styling_notes — how to pull the whole look together.\n\n" +
              "Rules: prices in ₹ INR ONLY. Search queries describe THIS outfit's pieces (match the photo, not generic items)."
            },
          ]
        }],
        schema: celebSchema,
      });
    },
    onSuccess: (data) => { setResult(data); setTryOnResult(null); },
  });

  // ── Try-on (image generation + text analysis in parallel)
  const tryOnMutation = useMutation({
    mutationFn: async ({ celebBase64, myBase64 }: { celebBase64: string; myBase64: string }) => {
      interstitialAdService.beginGeneration();
      const outfitItems = result?.items ?? [];
      const outfitDesc = outfitItems.map(it => `${it.name} (${it.color}): ${it.description}`).join("; ");

      const editPrompt = `ABSOLUTE PRIORITY: The person's face must remain 100% IDENTICAL. DO NOT change facial features, skin tone, or face structure in ANY way.

Dress this person in this complete celebrity-inspired outfit: ${outfitDesc}.

Apply ONLY the described clothing and accessories. Do not alter the person's face, hair (unless the outfit includes a specific hairstyle), or body proportions. The person must look exactly the same from the neck up.

RULES: Zero face modifications. Only change outfit and accessories as described.`;

      const [imageUri, analysis] = await Promise.all([
        requestImageEdit(editPrompt, [{ type: "image", image: myBase64 }]),
        generateObject({
          messages: [{
            role: "user", content: [
              { type: "image", image: celebBase64 },
              { type: "image", image: myBase64 },
              { type: "text", text: `TWO photos are shown. FIRST = celebrity outfit. SECOND = the person who wants to wear it. Analyze how this outfit looks on this specific person without changing their face. Consider their body type, skin tone, hair, face shape. Provide: 1) compatibility_score 1-10, 2) A bold one-sentence verdict, 3) overall_vibe_on_you (2 sentences of how they'd look), 4) what_works (3 specifics), 5) what_to_adjust (2-3 tweaks for their features), 6) color_compatibility (how outfit colors work with their complexion), 7) fit_advice (tailored to their build), 8) confidence_boost (encouraging closing statement).${buildPrefsPromptSnippet(prefsRef.current)}` },
            ]
          }],
          schema: tryOnSchema,
        }),
      ]);

      return { imageUri, analysis };
    },
    onSuccess: ({ imageUri, analysis }) => {
      setTryOnImage(imageUri);
      setTryOnResult(analysis);
      animateScore(analysis.compatibility_score);
      interstitialAdService.endGeneration();
      commitGenerationCredit();
      void maybeShowInterstitial("celebrity_look");
    },
    onError: () => {
      void refundGenerationCredit();
    },
    onSettled: () => {
      interstitialAdService.endGeneration();
    },
  });

  // ── Pickers
  const pickCelebPhoto = async (useCamera: boolean) => {
    const ok = useCamera
      ? await ensureCameraPermission()
      : await ensureMediaLibraryPermission();
    if (!ok) return;
    if (useCamera) interstitialAdService.setBlocked("camera", true);
    try {
      const picked = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.8, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.8, base64: true });
      if (!picked.canceled) {
        const asset = picked.assets[0];
        setPhoto(asset.uri); setResult(null); setTryOnResult(null);
        mutation.mutate({ uri: asset.uri, base64Raw: asset.base64 });
      }
    } finally {
      if (useCamera) interstitialAdService.setBlocked("camera", false);
    }
  };

  const pickMyPhoto = async (useCamera = false) => {
    const ok = useCamera
      ? await ensureCameraPermission()
      : await ensureMediaLibraryPermission();
    if (!ok) return;
    if (useCamera) interstitialAdService.setBlocked("camera", true);
    try {
      const picked = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.8, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.8, base64: true });
      if (!picked.canceled) {
        const uri = picked.assets[0].uri;
        setMyPhoto(uri);
        setTryOnResult(null);
        setTryOnImage(null);
        tryOnMutation.reset();
        const { saveProfilePhoto: savePhoto } = await import("@/supabase/photoStorage");
        await savePhoto(uri);
      }
    } finally {
      if (useCamera) interstitialAdService.setBlocked("camera", false);
    }
  };

  const runTryOn = async (myUri: string, celebUri: string) => {
    if (!(await ensureCreditsForGeneration())) return;
    setTryOnResult(null);
    const [celebBase64, myBase64] = await Promise.all([toBase64(celebUri), toBase64(myUri)]);
    tryOnMutation.mutate({ celebBase64, myBase64 });
  };

  const reset = () => {
    setPhoto(null); setResult(null); setTryOnResult(null); setTryOnImage(null);
    mutation.reset(); tryOnMutation.reset(); setShowAfter(true);
  };

  const handleDownloadResult = async () => {
    if (!tryOnImage) return;
    try {
      const cleanUri = await stripRorkWatermark(tryOnImage);
      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.href = cleanUri;
        link.download = `celebrity_look_${Date.now()}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        if (!(await ensureSaveToGalleryPermission())) return;
        const fileUri = `${FileSystem.cacheDirectory}celebrity_look_${Date.now()}.jpg`;
        const base64Data = cleanUri.startsWith("data:") ? cleanUri.split(",")[1] : cleanUri;
        await FileSystem.writeAsStringAsync(fileUri, base64Data, { encoding: FileSystem.EncodingType.Base64 });
        await MediaLibrary.saveToLibraryAsync(fileUri);
        Alert.alert("Saved!", "AI look saved to your photo library.");
      }
    } catch {
      Alert.alert("Error", "Could not save the image. Please try again.");
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      <ScreenHeader
        kicker="STUDIO"
        title="Celebrity Match"
        subtitle="Dupes + see how it looks on you"
        dense
        rightContent={
          result ? (
            <TouchableOpacity style={s.resetBtn} onPress={reset}>
              <RotateCcw size={15} color={colors.primary} strokeWidth={2} />
            </TouchableOpacity>
          ) : null
        }
      />

      {!unlimited && (
        <View style={s.creditBanner}>
          <Sparkles size={13} color={colors.primary} strokeWidth={2} />
          <Text style={s.creditBannerTxt}>
            {balance} AI credit{balance === 1 ? "" : "s"} left · try-on uses 1
          </Text>
          <TouchableOpacity onPress={() => setShowPaywall(true)} hitSlop={8}>
            <Crown size={13} color={colors.primary} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      )}

      {/* ── EMPTY STATE ───────────────────────────────── */}
      {!photo && !mutation.isPending && (
        <ScrollView contentContainerStyle={s.emptyWrap} showsVerticalScrollIndicator={false}>
          <View style={s.emblemClip}>
            <Animated.View style={[s.emblemStage, { transform: [{ translateY: emptyFloatY }] }]}>
              <Animated.View style={[s.emblemGlow, { opacity: emptyGlow }]} />
              <Animated.View
                style={[
                  s.emblemPulseRing,
                  { transform: [{ scale: emptyPulseScale }], opacity: emptyPulseOp },
                ]}
              />
              <View style={s.emblemIconRing}>
                <View style={s.emblemIconInner}>
                  <Crown size={40} color={colors.primary} strokeWidth={1.4} />
                </View>
              </View>
            </Animated.View>
          </View>
          <Text style={s.emptyTitle}>Celebrity Style Match</Text>
          <Text style={s.emptySub}>Upload any celebrity or influencer outfit get affordable dupes for every item AND see how the look works on YOU.</Text>
          <View style={s.pillsRow}>
            {["AI-Powered", "Budget Dupes", "Try On You"].map((p) => (
              <View key={p} style={s.pill}><Text style={s.pillText}>{p}</Text></View>
            ))}
          </View>
          <View style={s.tilesRow}>
            <Animated.View style={[{ flex: 1.5 }, { transform: [{ scale: camScale }] }]}>
              <TouchableOpacity style={s.cameraTile} onPress={() => pickCelebPhoto(true)}
                onPressIn={() => pressIn(camScale)} onPressOut={() => pressOut(camScale)} activeOpacity={1}>
                <View style={s.camGlow} />
                <View style={s.camIconWrap}><Camera size={30} color={colors.bg} strokeWidth={1.8} /></View>
                <Text style={s.camTitle}>Take Photo</Text>
                <Text style={s.camSub}>Photograph a look</Text>
                <View style={s.camArrow}><Text style={s.camArrowTxt}>→</Text></View>
              </TouchableOpacity>
            </Animated.View>
            <Animated.View style={[{ flex: 1 }, { transform: [{ scale: galScale }] }]}>
              <TouchableOpacity style={s.galTile} onPress={() => pickCelebPhoto(false)}
                onPressIn={() => pressIn(galScale)} onPressOut={() => pressOut(galScale)} activeOpacity={1}>
                <View style={s.galIconWrap}><ImageIcon size={26} color={colors.primary} strokeWidth={1.8} /></View>
                <Text style={s.galTitle}>Upload</Text>
                <Text style={s.galSub}>From gallery</Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
          {mutation.isError && <View style={s.errorBox}><Text style={s.errorText}>Analysis failed — try another photo.</Text></View>}
          <View style={s.howCard}>
            <Text style={s.howTitle}>HOW IT WORKS</Text>
            {[
              { n: "1", t: "Upload celeb photo", d: "Any outfit from Instagram, TikTok or red carpet" },
              { n: "2", t: "AI identifies items", d: "Every clothing piece and accessory broken down" },
              { n: "3", t: "Shop affordable dupes", d: "Direct links to Myntra, Ajio, Amazon.in, Flipkart & more" },
              { n: "4", t: "Try it on yourself", d: "Upload your photo see how YOU look in the outfit" },
            ].map((step) => (
              <View key={step.n} style={s.howRow}>
                <View style={s.howNum}><Text style={s.howNumTxt}>{step.n}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.howStep}>{step.t}</Text>
                  <Text style={s.howDesc}>{step.d}</Text>
                </View>
              </View>
            ))}
          </View>
          <Text style={s.privacyNote}>✦ Photos are never stored on servers</Text>
        </ScrollView>
      )}

      {/* ── ANALYZING ─────────────────────────────────── */}
      {photo && !result && !mutation.isError && (
        <View style={s.analyzingWrap}>
          <Image source={{ uri: photo }} style={s.analyzingImg} resizeMode="contain" />
          <View style={s.analyzingOverlay} />
        </View>
      )}

      {/* ── RESULTS ───────────────────────────────────── */}
      {result && photo && (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.resultsContent}>

          {/* Celebrity photo — full image, no cropping */}
          <View style={s.celebPhotoWrap}>
            <Image source={{ uri: photo }} style={s.celebPhoto} resizeMode="cover" />
            <View style={s.photoOverlay}>
              <View style={s.lookBadge}>
                <Crown size={13} color={colors.bg} strokeWidth={2} />
                <Text style={s.lookBadgeTxt}>{result.look_name}</Text>
              </View>
              <View style={s.vibeBadge}><Text style={s.vibeTxt}>{result.vibe}</Text></View>
            </View>
            <View style={s.eraBadge}><Text style={s.eraText}>{result.style_era}</Text></View>
          </View>

          {/* Aesthetic */}
          <View style={s.card}>
            <View style={s.rowLabel}><View style={s.dot} /><Text style={s.labelTxt}>THE LOOK</Text></View>
            <Text style={s.aestheticTxt}>{result.overall_aesthetic}</Text>
          </View>

          {/* ── TRY ON ME ───────────────────────────────── */}
          <View style={s.section}>
            <View style={[s.rowLabel, { paddingHorizontal: 16 }]}>
              <User size={13} color={colors.primary} strokeWidth={2} />
              <Text style={s.labelTxt}>TRY THIS LOOK ON YOU</Text>
            </View>

            <View style={s.tryOnCard}>
              {/* ── COMPARISON: two photos side by side ── */}
              <View style={s.compRow}>
                {/* Celebrity slot */}
                <View style={s.compSlot}>
                  <Image source={{ uri: photo }} style={s.compImg} resizeMode="cover" />
                  <View style={s.compLabel}>
                    <Crown size={10} color={colors.primary} strokeWidth={2} />
                    <Text style={s.compLabelTxt}>Celebrity</Text>
                  </View>
                </View>

                {/* Divider — pulses gold during generation */}
                <View style={[s.compDivider, tryOnMutation.isPending && s.compDividerActive]}>
                  <View style={[s.compDividerLine, tryOnMutation.isPending && { backgroundColor: colors.primary + "70" }]} />
                  <View style={[s.compArrowCircle, tryOnMutation.isPending && { backgroundColor: colors.primary + "44", borderColor: colors.primary }]}>
                    {tryOnMutation.isPending
                      ? <Loader2 size={13} color={colors.primary} strokeWidth={2} />
                      : <Text style={s.compArrowTxt}>→</Text>
                    }
                  </View>
                  <View style={[s.compDividerLine, tryOnMutation.isPending && { backgroundColor: colors.primary + "70" }]} />
                </View>

                {/* You slot — before / after toggle once AI result arrives */}
                <View style={s.compSlot}>
                  {tryOnImage ? (
                    /* ── After result: tappable toggle ── */
                    <TouchableOpacity style={{ flex: 1 }} onPress={() => setShowAfter(p => !p)} activeOpacity={0.85}>
                      <Image
                        source={{ uri: showAfter ? tryOnImage : myPhoto! }}
                        style={s.compImg}
                        resizeMode={showAfter ? "contain" : "cover"}
                      />
                      {/* Before / After label */}
                      <View style={[s.compLabel, showAfter ? s.compLabelAfter : s.compLabelBefore]}>
                        {showAfter ? (
                          <>
                            <Layers size={10} color={colors.bg} strokeWidth={2} />
                            <Text style={[s.compLabelTxt, { color: colors.bg }]}>AI Look</Text>
                          </>
                        ) : (
                          <>
                            <User size={10} color={colors.textSecondary} strokeWidth={2} />
                            <Text style={s.compLabelTxt}>Original</Text>
                          </>
                        )}
                      </View>
                      {/* Tap hint */}
                      <View style={s.tapHint}>
                        <Text style={s.tapHintTxt}>tap to {showAfter ? "see original" : "see AI look"}</Text>
                      </View>
                      {/* Download button */}
                      <TouchableOpacity style={s.dlBtn} onPress={handleDownloadResult}>
                        <Download size={13} color="#fff" strokeWidth={2} />
                      </TouchableOpacity>
                    </TouchableOpacity>
                  ) : myPhoto ? (
                    /* ── Photo picked, not yet generated ── */
                    <>
                      <Image
                        source={{ uri: myPhoto }}
                        style={[s.compImg, tryOnMutation.isPending && { opacity: 0.28 }]}
                        resizeMode="cover"
                      />
                      {/* Blur/dim overlay during generation */}
                      {tryOnMutation.isPending && <View style={s.pendingOverlay} />}
                      <View style={[s.compLabel, { backgroundColor: colors.primary + "CC" }]}>
                        <User size={10} color={colors.bg} strokeWidth={2} />
                        <Text style={[s.compLabelTxt, { color: colors.bg }]}>You</Text>
                      </View>
                      {!tryOnMutation.isPending && (
                        <TouchableOpacity style={s.changeBtn} onPress={() => pickMyPhoto(false)}>
                          <Text style={s.changeBtnTxt}>Change</Text>
                        </TouchableOpacity>
                      )}
                    </>
                  ) : (
                    /* ── Empty: no photo yet ── */
                    <View style={s.compEmpty}>
                      <User size={32} color={colors.textMuted} strokeWidth={1.2} />
                      <Text style={s.compEmptyTxt}>Your photo</Text>
                      <Text style={s.compEmptyHint}>Tap to upload</Text>
                    </View>
                  )}
                </View>

                {/* ── Sparkle magic flow during generation ── */}
                <SparkleFlow active={tryOnMutation.isPending} />
              </View>

              {/* ── Upload / Analyse CTA ── */}
              {!tryOnImage && !tryOnMutation.isPending && (
                <View style={s.ctaSection}>
                  {!myPhoto ? (
                    <>
                      <ReferencePhotoGuide feature="Celebrity try-on" compact />
                      <View style={s.tilesRow}>
                        <Animated.View style={[{ flex: 1.5 }, { transform: [{ scale: camScale }] }]}>
                          <TouchableOpacity style={s.cameraTile} onPress={() => pickMyPhoto(true)}
                            onPressIn={() => pressIn(camScale)} onPressOut={() => pressOut(camScale)} activeOpacity={1}>
                            <View style={s.camGlow} />
                            <View style={s.camIconWrap}><Camera size={28} color={colors.bg} strokeWidth={1.8} /></View>
                            <Text style={s.camTitle}>Take Photo</Text>
                            <Text style={s.camSub}>Use your camera</Text>
                            <View style={s.camArrow}><Text style={s.camArrowTxt}>→</Text></View>
                          </TouchableOpacity>
                        </Animated.View>
                        <Animated.View style={[{ flex: 1 }, { transform: [{ scale: galScale }] }]}>
                          <TouchableOpacity style={s.galTile} onPress={() => pickMyPhoto(false)}
                            onPressIn={() => pressIn(galScale)} onPressOut={() => pressOut(galScale)} activeOpacity={1}>
                            <View style={s.galIconWrap}><ImageIcon size={24} color={colors.primary} strokeWidth={1.8} /></View>
                            <Text style={s.galTitle}>Gallery</Text>
                            <Text style={s.galSub}>Pick a photo</Text>
                          </TouchableOpacity>
                        </Animated.View>
                      </View>
                    </>
                  ) : (
                    <TouchableOpacity style={s.analyzeBtn} onPress={() => { setShowAfter(true); runTryOn(myPhoto!, photo!); }}>
                      <Shirt size={16} color={colors.bg} strokeWidth={2} />
                      <Text style={s.analyzeBtnTxt}>Try This Look On Me</Text>
                    </TouchableOpacity>
                  )}
                  {tryOnMutation.isError && <Text style={s.tryOnErr}>Analysis failed — please try again.</Text>}
                </View>
              )}

              {/* ── Loading label during generation ── */}
              {tryOnMutation.isPending && (
                <View style={s.loadingRow}>
                  <Loader2 size={14} color={colors.primary} strokeWidth={2} />
                  <Text style={s.loadingTxt}>Weaving the magic on you...</Text>
                </View>
              )}

              {/* ── Regenerate row once result is shown ── */}
              {tryOnImage && !tryOnMutation.isPending && (
                <View style={s.regenRow}>
                  <TouchableOpacity style={s.regenBtn} onPress={() => { setShowAfter(true); runTryOn(myPhoto!, photo!); }}>
                    <RotateCcw size={13} color={colors.textSecondary} strokeWidth={2} />
                    <Text style={s.regenTxt}>Regenerate</Text>
                  </TouchableOpacity>
                  <View style={s.faceBadge}>
                    <ScanFace size={10} color={colors.primary} strokeWidth={2} />
                    <Text style={s.faceBadgeTxt}>Face Preserved</Text>
                  </View>
                </View>
              )}

              {/* ── Collapsible AI analysis ── */}
              {tryOnResult && (
                <AnalyticsAccordion result={tryOnResult} scoreAnim={scoreAnim} />
              )}
            </View>
          </View>

          {/* ── SHOP THE LOOK ───────────────────────────── */}
          <View style={s.section}>
            <View style={[s.rowLabel, { paddingHorizontal: 16, marginBottom: 10 }]}>
              <ShoppingBag size={13} color={colors.primary} strokeWidth={2} />
              <Text style={s.labelTxt}>SHOP THE LOOK · {result.items.length} ITEMS</Text>
            </View>
            {result.items.map((item, i) => (
              <View key={i} style={s.itemCard}>
                <View style={s.itemHeader}>
                  <View style={s.itemNum}><Text style={s.itemNumTxt}>{i + 1}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.itemName}>{item.name}</Text>
                    <View style={s.itemMeta}>
                      <View style={[s.colorDot, { backgroundColor: colorFromName(item.color) }]} />
                      <Text style={s.itemColor}>{item.color}</Text>
                    </View>
                  </View>
                  <View style={[s.priceTag, { borderColor: getPriceColor(item.price_range) + "55", backgroundColor: getPriceColor(item.price_range) + "12" }]}>
                    <Tag size={9} color={getPriceColor(item.price_range)} strokeWidth={2} />
                    <Text style={[s.priceTxt, { color: getPriceColor(item.price_range) }]}>{item.price_range}</Text>
                  </View>
                </View>
                <Text style={s.itemDesc}>{item.description}</Text>
                <View style={s.dupeTip}>
                  <Lightbulb size={11} color={colors.primary} strokeWidth={2} />
                  <Text style={s.dupeTipTxt}>{item.dupe_tip}</Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
                  {RETAILERS.map((r) => (
                    <TouchableOpacity key={r.name} style={s.pill2} onPress={() => Linking.openURL(r.url(item.search_query))}>
                      <Text style={s.pill2Txt}>{r.name}</Text>
                      <ExternalLink size={9} color={colors.textMuted} strokeWidth={2} />
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={[s.pill2, { borderColor: colors.primary + "55", backgroundColor: colors.primary + "15" }]}
                    onPress={() => Linking.openURL(googleShoppingUrl(item.search_query))}
                  >
                    <Text style={[s.pill2Txt, { color: colors.primary }]}>All Stores</Text>
                    <ExternalLink size={9} color={colors.primary} strokeWidth={2} />
                  </TouchableOpacity>
                </ScrollView>
              </View>
            ))}
          </View>

          {/* Styling notes */}
          <View style={s.card}>
            <View style={s.rowLabel}>
              <Star size={13} color={colors.primary} strokeWidth={2} />
              <Text style={s.labelTxt}>STYLIST NOTES</Text>
            </View>
            <Text style={s.aestheticTxt}>{result.styling_notes}</Text>
          </View>

          <View style={s.bottomRow}>
            <TouchableOpacity style={s.bottomBtn} onPress={() => pickCelebPhoto(false)}>
              <ImageIcon size={16} color={colors.bg} strokeWidth={2} />
              <Text style={s.bottomBtnTxt}>Try Another Look</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.bottomOutline} onPress={reset}>
              <RotateCcw size={14} color={colors.textSecondary} strokeWidth={2} />
              <Text style={s.bottomOutlineTxt}>Start Over</Text>
            </TouchableOpacity>
          </View>

          <Text style={s.privacyNote}>✦ Prices and availability vary by retailer</Text>
        </ScrollView>
      )}

      {mutation.isError && photo && (
        <View style={s.errFull}>
          <Text style={s.errTitle}>Analysis failed</Text>
          <Text style={s.errSub}>Try a clearer, well-lit photo</Text>
          <TouchableOpacity style={s.retryBtn} onPress={reset}>
            <Text style={s.retryTxt}>Try Again</Text>
          </TouchableOpacity>
        </View>
      )}

      <PremiumPaywallModal
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onSuccess={() => setShowPaywall(false)}
      />

      <MagicalLoader text="Identifying celebrity look & finding dupes..." fullScreen visible={mutation.isPending} />
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const CELEB_H = width * 1.3;
const COMP_H = Math.round(width * 0.72);

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  resetBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  creditBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 5,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.primary + "12",
    borderWidth: 1,
    borderColor: colors.primary + "28",
  },
  creditBannerTxt: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600" as const,
    color: colors.textSecondary,
  },

  // Empty
  emptyWrap: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40, gap: 20 },
  emblemClip: { width: EMP_EMBLEM, height: EMP_EMBLEM, overflow: "hidden", alignSelf: "center" },
  emblemStage: { width: EMP_EMBLEM, height: EMP_EMBLEM, position: "relative" },
  emblemGlow: {
    position: "absolute",
    width: EMP_GLOW_SZ,
    height: EMP_GLOW_SZ,
    borderRadius: EMP_GLOW_SZ / 2,
    top: EMP_GLOW_OFF,
    left: EMP_GLOW_OFF,
    backgroundColor: colors.primary,
    zIndex: 0,
  },
  emblemPulseRing: {
    position: "absolute",
    width: EMP_RING_SZ,
    height: EMP_RING_SZ,
    borderRadius: EMP_RING_SZ / 2,
    top: EMP_RING_OFF,
    left: EMP_RING_OFF,
    borderWidth: 1.5,
    borderColor: colors.primary,
    zIndex: 1,
  },
  emblemIconRing: {
    position: "absolute",
    width: EMP_RING_SZ,
    height: EMP_RING_SZ,
    borderRadius: EMP_RING_SZ / 2,
    top: EMP_RING_OFF,
    left: EMP_RING_OFF,
    borderWidth: 1.5,
    borderColor: colors.primary + "55",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  emblemIconInner: {
    width: EMP_INNER_SZ,
    height: EMP_INNER_SZ,
    borderRadius: EMP_INNER_SZ / 2,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 26, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.5 },
  emptySub: { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 22 },
  pillsRow: { flexDirection: "row", gap: 8, justifyContent: "center", flexWrap: "wrap" },
  pill: { paddingHorizontal: 14, paddingVertical: 6, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder },
  pillText: { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary },
  tilesRow: { flexDirection: "row", gap: 12 },
  cameraTile: { backgroundColor: colors.primary, borderRadius: 22, padding: 20, overflow: "hidden", minHeight: 155, justifyContent: "flex-end", gap: 4 },
  camGlow: { position: "absolute", top: 0, left: 0, right: 0, height: "45%", backgroundColor: "rgba(255,255,255,0.12)", borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  camIconWrap: { width: 50, height: 50, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.16)", alignItems: "center", justifyContent: "center", marginBottom: 8 },
  camTitle: { fontSize: 17, fontWeight: "800" as const, color: colors.bg },
  camSub: { fontSize: 11, color: "rgba(8,8,8,0.5)" },
  camArrow: { position: "absolute", top: 14, right: 14, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.14)", alignItems: "center", justifyContent: "center" },
  camArrowTxt: { fontSize: 14, color: colors.bg, fontWeight: "700" as const },
  galTile: { backgroundColor: colors.card, borderRadius: 22, padding: 18, borderWidth: 1.5, borderColor: colors.primary + "44", minHeight: 155, justifyContent: "flex-end", gap: 4 },
  galIconWrap: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.primary + "15", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center", marginBottom: 8 },
  galTitle: { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary },
  galSub: { fontSize: 11, color: colors.textMuted },
  errorBox: { backgroundColor: "#2A0A0A", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#5C1A1A" },
  errorText: { fontSize: 13, color: colors.accent, textAlign: "center" },
  howCard: { backgroundColor: colors.card, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: colors.cardBorder, gap: 14 },
  howTitle: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  howRow: { flexDirection: "row", alignItems: "flex-start", gap: 14 },
  howNum: { width: 26, height: 26, borderRadius: 8, backgroundColor: colors.primary + "20", borderWidth: 1, borderColor: colors.primary + "40", alignItems: "center", justifyContent: "center" },
  howNumTxt: { fontSize: 12, fontWeight: "800" as const, color: colors.primary },
  howStep: { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary, marginBottom: 2 },
  howDesc: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
  privacyNote: { fontSize: 12, color: colors.textMuted, textAlign: "center", letterSpacing: 0.4 },

  // Analyzing
  analyzingWrap: { flex: 1, backgroundColor: colors.bg },
  analyzingImg: { width: "100%", height: "100%" },
  analyzingOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.bg, opacity: 0.55 },

  // Results
  resultsContent: { paddingBottom: 40 },

  // Celebrity photo — contain, full image shown
  celebPhotoWrap: { width, height: CELEB_H, backgroundColor: "#0a0a0a", position: "relative" },
  celebPhoto: { width: "100%", height: "100%" },
  photoOverlay: { position: "absolute", bottom: 14, left: 14, right: 14, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  lookBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 22, maxWidth: "68%" },
  lookBadgeTxt: { fontSize: 13, fontWeight: "800" as const, color: colors.bg, flexShrink: 1 },
  vibeBadge: { backgroundColor: "rgba(0,0,0,0.8)", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder },
  vibeTxt: { fontSize: 11, fontWeight: "700" as const, color: colors.textSecondary },
  eraBadge: { position: "absolute", top: 12, right: 12, backgroundColor: "rgba(0,0,0,0.75)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder },
  eraText: { fontSize: 11, color: colors.textMuted, fontWeight: "600" as const },

  // Shared
  card: { marginHorizontal: 16, marginTop: 14, backgroundColor: colors.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.cardBorder, gap: 10 },
  section: { marginTop: 20 },
  rowLabel: { flexDirection: "row", alignItems: "center", gap: 8 },
  labelTxt: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary },
  aestheticTxt: { fontSize: 14, color: colors.textSecondary, lineHeight: 22 },

  // Try-on card
  tryOnCard: { marginHorizontal: 16, marginTop: 12, backgroundColor: colors.card, borderRadius: 18, borderWidth: 1.5, borderColor: colors.primary + "44", overflow: "hidden" },

  // Comparison row
  compRow: { flexDirection: "row", height: COMP_H, position: "relative" },
  compSlot: { flex: 1, overflow: "hidden", backgroundColor: "#111", alignItems: "center", justifyContent: "center" },
  compImg: { width: "100%", height: "100%" },
  compLabel: { position: "absolute", bottom: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, backgroundColor: "rgba(0,0,0,0.72)", paddingVertical: 7 },
  compLabelAfter: { backgroundColor: colors.primary + "CC" },
  compLabelBefore: { backgroundColor: "rgba(0,0,0,0.72)" },
  compLabelTxt: { fontSize: 11, fontWeight: "700" as const, color: colors.textSecondary },
  compEmpty: { flex: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", gap: 8 },
  compEmptyTxt: { fontSize: 13, fontWeight: "600" as const, color: colors.textMuted },
  compEmptyHint: { fontSize: 11, color: colors.textMuted, opacity: 0.6 },
  changeBtn: { position: "absolute", top: 8, right: 8, backgroundColor: "rgba(0,0,0,0.78)", paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: colors.cardBorder },
  changeBtnTxt: { fontSize: 10, fontWeight: "700" as const, color: colors.textSecondary },
  compDivider: { width: 28, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg, gap: 6, zIndex: 2 },
  compDividerActive: { backgroundColor: "#0d0a02" },
  compDividerLine: { flex: 1, width: 1, backgroundColor: colors.separator },
  compArrowCircle: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary + "22", borderWidth: 1, borderColor: colors.primary + "55", alignItems: "center", justifyContent: "center" },
  compArrowTxt: { fontSize: 13, color: colors.primary, fontWeight: "700" as const },
  tapHint: { position: "absolute", top: 8, left: 0, right: 0, alignItems: "center" },
  tapHintTxt: { fontSize: 9, fontWeight: "600" as const, color: "rgba(255,255,255,0.55)", letterSpacing: 0.3 },
  dlBtn: { position: "absolute", top: 6, right: 6, width: 30, height: 30, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.72)", borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  pendingOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(6,4,2,0.62)" },

  // CTA section
  ctaSection: { padding: 14, gap: 12, borderTopWidth: 1, borderTopColor: colors.separator },
  ctaHint: { fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 20 },
  analyzeBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14 },
  analyzeBtnTxt: { fontSize: 14, fontWeight: "800" as const, color: colors.bg },
  tryOnErr: { fontSize: 12, color: colors.accent, textAlign: "center" },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 16, justifyContent: "center", borderTopWidth: 1, borderTopColor: colors.separator },
  loadingTxt: { fontSize: 13, color: colors.primary, fontWeight: "600" as const },

  // Regenerate row
  regenRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.separator },
  regenBtn: { flexDirection: "row", alignItems: "center", gap: 6 },
  regenTxt: { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary },
  faceBadge: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primary + "18", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.primary + "40" },
  faceBadgeTxt: { fontSize: 10, fontWeight: "700" as const, color: colors.primary },

  // Items
  itemCard: { marginHorizontal: 16, marginBottom: 12, backgroundColor: colors.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.cardBorder, gap: 10 },
  itemHeader: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  itemNum: { width: 26, height: 26, borderRadius: 8, backgroundColor: colors.primary + "20", borderWidth: 1, borderColor: colors.primary + "44", alignItems: "center", justifyContent: "center" },
  itemNumTxt: { fontSize: 12, fontWeight: "800" as const, color: colors.primary },
  itemName: { fontSize: 15, fontWeight: "700" as const, color: colors.textPrimary, flex: 1 },
  itemMeta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  colorDot: { width: 11, height: 11, borderRadius: 6, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  itemColor: { fontSize: 12, color: colors.textMuted },
  priceTag: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12, borderWidth: 1, marginLeft: "auto" as any },
  priceTxt: { fontSize: 11, fontWeight: "700" as const },
  itemDesc: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
  dupeTip: { flexDirection: "row", alignItems: "flex-start", gap: 7, backgroundColor: colors.primary + "0D", borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.primary + "22" },
  dupeTipTxt: { fontSize: 12, color: colors.primary, lineHeight: 18, flex: 1, fontStyle: "italic" as const },
  pill2: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.surface, marginRight: 6 },
  pill2Txt: { fontSize: 12, fontWeight: "700" as const, color: colors.textSecondary },

  bottomRow: { flexDirection: "row", gap: 10, marginHorizontal: 16, marginTop: 20, marginBottom: 8 },
  bottomBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 15 },
  bottomBtnTxt: { fontSize: 14, fontWeight: "800" as const, color: colors.bg },
  bottomOutline: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 18, borderRadius: 14, paddingVertical: 15, borderWidth: 1.5, borderColor: colors.cardBorder },
  bottomOutlineTxt: { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary },

  errFull: { flex: 1, alignItems: "center", justifyContent: "center", padding: 40, gap: 12 },
  errTitle: { fontSize: 18, fontWeight: "700" as const, color: colors.textPrimary },
  errSub: { fontSize: 14, color: colors.textMuted, textAlign: "center" },
  retryBtn: { marginTop: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 14, paddingHorizontal: 28, paddingVertical: 13 },
  retryTxt: { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
});
