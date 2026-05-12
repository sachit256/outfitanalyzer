import React, { useState, useEffect, useRef } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  SafeAreaView, Image, ActivityIndicator, Platform,
  Animated, Dimensions,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import {
  ArrowLeft, Camera, Crown, Check, ChevronRight,
  Sparkles, ImagePlus, RotateCcw, TrendingUp, AlertCircle,
  Scissors, Droplets, Eye, User, Aperture,
} from "lucide-react-native";
import { generateObject } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import colors from "@/constants/colors";
import { usePremium } from "@/context/PremiumContext";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import MagicalLoader from "@/components/MagicalLoader";

const { width: SCREEN_W } = Dimensions.get("window");
const ND = Platform.OS !== "web";

// ── Schema ────────────────────────────────────────────────────────────────────

const reportSchema = z.object({
  overallScore:       z.number(),
  overallLabel:       z.string(),
  overallDescription: z.string(),
  categories: z.array(z.object({
    name:        z.string(),
    score:       z.number(),
    description: z.string(),
  })),
  strengths:           z.array(z.string()),
  areasForImprovement: z.array(z.string()),
  recommendations: z.array(z.object({
    category: z.string(),
    tips:     z.array(z.string()),
  })),
  assessmentSummary: z.string(),
});

type FacialReport = z.infer<typeof reportSchema>;

// ── Image → base64 ────────────────────────────────────────────────────────────

async function toBase64(uri: string): Promise<string> {
  if (uri.startsWith("data:")) return uri;

  if (Platform.OS === "web") {
    return new Promise<string>((resolve, reject) => {
      const img = new (window as any).Image() as HTMLImageElement;
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const MAX = 1024;
          const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
          canvas.width  = Math.round(img.naturalWidth  * scale);
          canvas.height = Math.round(img.naturalHeight * scale);
          const ctx = canvas.getContext("2d");
          if (!ctx) { reject(new Error("No canvas context")); return; }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.8));
        } catch (e) { reject(e); }
      };
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = uri;
    });
  }

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.responseType = "blob";
    xhr.onload = () => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror  = reject;
      reader.readAsDataURL(xhr.response);
    };
    xhr.onerror = () => reject(new Error("XHR failed"));
    xhr.open("GET", uri);
    xhr.send();
  });
}

// ── Score helpers ─────────────────────────────────────────────────────────────

function scoreColor(score: number): string {
  if (score >= 8.5) return colors.primary;
  if (score >= 7.5) return "#34D399";
  if (score >= 6.5) return "#60A5FA";
  if (score >= 5.5) return colors.warning;
  return colors.accent;
}

function overallLabel(score: number): string {
  if (score >= 9.0) return "Exceptional";
  if (score >= 8.0) return "High Potential";
  if (score >= 7.0) return "Good Potential";
  if (score >= 6.0) return "Average Potential";
  return "Room to Grow";
}

// ── Category icon map ─────────────────────────────────────────────────────────

const CATEGORY_ICONS: Record<string, any> = {
  "Symmetry":                   Aperture,
  "Facial Thirds & Proportions":User,
  "Eye Area":                   Eye,
  "Nose Harmony":               AlertCircle,
  "Lips":                       Sparkles,
  "Jawline & Chin":             TrendingUp,
  "Cheekbone Structure":        Crown,
  "Skin Quality":               Droplets,
  "Hair & Grooming":            Scissors,
  "Overall Facial Harmony":     Sparkles,
  "Photogenic Potential":       Camera,
};

const REC_ICONS: Record<string, any> = {
  "Grooming & Hair":  Scissors,
  "Skincare":         Droplets,
  "Brows":            Eye,
  "Posture & Presence": TrendingUp,
  "Styling":          Crown,
  "Photo Presentation": Camera,
};

// ── Category Score Card ───────────────────────────────────────────────────────

function CategoryCard({ name, score, description }: { name: string; score: number; description: string }) {
  const color = scoreColor(score);
  const Icon  = CATEGORY_ICONS[name] ?? Sparkles;
  const barW  = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(barW, { toValue: score / 10, duration: 700, delay: 200, useNativeDriver: false }).start();
  }, [score]);

  const width = barW.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });

  return (
    <View style={cc.card}>
      <View style={cc.top}>
        <View style={[cc.iconWrap, { backgroundColor: color + "18", borderColor: color + "33" }]}>
          <Icon size={14} color={color} strokeWidth={1.8} />
        </View>
        <Text style={[cc.score, { color }]}>{score.toFixed(1)}<Text style={cc.scoreOf}>/10</Text></Text>
      </View>
      <Text style={cc.name}>{name}</Text>
      <View style={cc.track}>
        <Animated.View style={[cc.fill, { width, backgroundColor: color }]} />
      </View>
      <Text style={cc.desc} numberOfLines={2}>{description}</Text>
    </View>
  );
}

const cc = StyleSheet.create({
  card:    { flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.cardBorder, gap: 5 },
  top:     { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  iconWrap:{ width: 28, height: 28, borderRadius: 9, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  score:   { fontSize: 22, fontWeight: "800" as const, letterSpacing: -0.5 },
  scoreOf: { fontSize: 11, fontWeight: "600" as const, color: colors.textMuted },
  name:    { fontSize: 11, fontWeight: "700" as const, color: colors.textPrimary, letterSpacing: 0.2 },
  track:   { height: 3, backgroundColor: colors.cardBorder, borderRadius: 2, overflow: "hidden" },
  fill:    { height: 3, borderRadius: 2 },
  desc:    { fontSize: 10, color: colors.textMuted, lineHeight: 14 },
});

// ── Recommendation Card ───────────────────────────────────────────────────────

function RecommendationCard({ category, tips }: { category: string; tips: string[] }) {
  const Icon = REC_ICONS[category] ?? Sparkles;
  return (
    <View style={rc.card}>
      <View style={rc.header}>
        <View style={rc.iconWrap}>
          <Icon size={14} color={colors.primary} strokeWidth={2} />
        </View>
        <Text style={rc.title}>{category}</Text>
      </View>
      {tips.map((tip, i) => (
        <View key={i} style={rc.tipRow}>
          <View style={rc.dot} />
          <Text style={rc.tip}>{tip}</Text>
        </View>
      ))}
    </View>
  );
}

const rc = StyleSheet.create({
  card:    { flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.cardBorder, gap: 8 },
  header:  { flexDirection: "row", alignItems: "center", gap: 8 },
  iconWrap:{ width: 26, height: 26, borderRadius: 8, backgroundColor: colors.primary + "15", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center" },
  title:   { fontSize: 11, fontWeight: "800" as const, color: colors.primary, letterSpacing: 0.5 },
  tipRow:  { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  dot:     { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.primary, marginTop: 5, flexShrink: 0 },
  tip:     { flex: 1, fontSize: 11, color: colors.textSecondary, lineHeight: 16 },
});

// ── Overall Score Hero ────────────────────────────────────────────────────────

function ScoreHero({ score, label, description }: { score: number; label: string; description: string }) {
  const color   = scoreColor(score);
  const scaleAnim = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: ND, speed: 8, bounciness: 12 }).start();
  }, []);

  return (
    <View style={sh.wrap}>
      <View style={sh.inner}>
        <View style={sh.left}>
          <Text style={sh.reportLabel}>FACIAL AESTHETICS REPORT</Text>
          <Text style={sh.assessLabel}>OBJECTIVE ATTRACTIVENESS-POTENTIAL ASSESSMENT</Text>
          <View style={sh.verdict}>
            <Text style={sh.verdictTxt}>{label}</Text>
          </View>
          <Text style={sh.description}>{description}</Text>
        </View>
        <View style={sh.scoreBox}>
          <Text style={sh.scoreBoxLabel}>OVERALL</Text>
          <Animated.Text style={[sh.scoreNum, { color, transform: [{ scale: scaleAnim }] }]}>
            {score.toFixed(1)}
          </Animated.Text>
          <Text style={sh.scoreOf}>/10</Text>
          <View style={[sh.labelPill, { backgroundColor: color + "18", borderColor: color + "44" }]}>
            <Text style={[sh.labelPillTxt, { color }]}>{label}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const sh = StyleSheet.create({
  wrap:        { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.primary + "33", overflow: "hidden", marginBottom: 16 },
  inner:       { padding: 18, flexDirection: "row", gap: 14, alignItems: "flex-start" },
  left:        { flex: 1, gap: 8 },
  reportLabel: { fontSize: 15, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.3 },
  assessLabel: { fontSize: 9, fontWeight: "600" as const, color: colors.textMuted, letterSpacing: 0.5 },
  verdict:     { alignSelf: "flex-start", backgroundColor: colors.primary + "15", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: colors.primary + "33" },
  verdictTxt:  { fontSize: 11, fontWeight: "700" as const, color: colors.primary },
  description: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  scoreBox:    { alignItems: "center", gap: 2, minWidth: 80 },
  scoreBoxLabel:{ fontSize: 8, fontWeight: "700" as const, color: colors.textMuted, letterSpacing: 1 },
  scoreNum:    { fontSize: 52, fontWeight: "900" as const, letterSpacing: -2, lineHeight: 56 },
  scoreOf:     { fontSize: 14, color: colors.textMuted, fontWeight: "600" as const, marginTop: -6 },
  labelPill:   { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, marginTop: 4 },
  labelPillTxt:{ fontSize: 9, fontWeight: "800" as const, letterSpacing: 0.5 },
});

// ── Section header ────────────────────────────────────────────────────────────

function SectionHead({ label, icon: Icon, color = colors.primary }: { label: string; icon?: any; color?: string }) {
  return (
    <View style={sec.row}>
      {Icon && (
        <View style={[sec.iconWrap, { backgroundColor: color + "15", borderColor: color + "33" }]}>
          <Icon size={14} color={color} strokeWidth={2} />
        </View>
      )}
      <Text style={sec.label}>{label}</Text>
      <View style={[sec.line, { backgroundColor: color + "30" }]} />
    </View>
  );
}

const sec = StyleSheet.create({
  row:     { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  iconWrap:{ width: 28, height: 28, borderRadius: 9, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  label:   { fontSize: 11, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: 1.5 },
  line:    { flex: 1, height: 1 },
});

// ── Main Screen ───────────────────────────────────────────────────────────────

export default function FacialReportScreen() {
  const { isPremium, loading: premiumLoading } = usePremium();

  const [photo,        setPhoto]        = useState<string | null>(null);
  const [report,       setReport]       = useState<FacialReport | null>(null);
  const [showPaywall,  setShowPaywall]  = useState(false);
  const [generating,   setGenerating]   = useState(false);
  const [error,        setError]        = useState<string | null>(null);

  const camScale = useRef(new Animated.Value(1)).current;
  const galScale = useRef(new Animated.Value(1)).current;
  const pressIn  = (a: Animated.Value) => Animated.spring(a, { toValue: 0.92, useNativeDriver: ND, speed: 40, bounciness: 4 }).start();
  const pressOut = (a: Animated.Value) => Animated.spring(a, { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 8 }).start();

  // Show paywall once premium status is resolved and user is not premium
  useEffect(() => {
    if (!premiumLoading && !isPremium) {
      setShowPaywall(true);
    }
  }, [premiumLoading, isPremium]);

  // ── Photo picker ──────────────────────────────────────────────────────────

  const pickFromLibrary = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.85,
    });
    if (!result.canceled) {
      setPhoto(result.assets[0].uri);
      setReport(null);
      setError(null);
    }
  };

  const pickFromCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") return;
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.85,
    });
    if (!result.canceled) {
      setPhoto(result.assets[0].uri);
      setReport(null);
      setError(null);
    }
  };

  // ── Generate report ───────────────────────────────────────────────────────

  const generate = async () => {
    if (!photo) return;
    setGenerating(true);
    setError(null);
    try {
      const base64 = await toBase64(photo);
      const result = await generateObject({
        messages: [{
          role: "user",
          content: [
            { type: "image", image: base64 },
            {
              type: "text",
              text: `You are an expert facial aesthetics analyst. Analyze this face photo and produce a detailed, objective Facial Aesthetics Report.

Evaluate exactly these 11 categories (in this order):
1. Symmetry
2. Facial Thirds & Proportions
3. Eye Area
4. Nose Harmony
5. Lips
6. Jawline & Chin
7. Cheekbone Structure
8. Skin Quality
9. Hair & Grooming
10. Overall Facial Harmony
11. Photogenic Potential

For each category: provide a realistic score (5.0–9.8, one decimal place) that reflects what you actually see — vary the scores based on genuine observations, not all categories should be the same. Write a 1-2 sentence specific description.

Calculate overallScore as the weighted average (weight Photogenic Potential and Overall Facial Harmony 1.3x, others 1x). Round to one decimal.

Set overallLabel based on score: <6.5 = "Average Potential", 6.5–7.4 = "Good Potential", 7.5–8.4 = "High Potential", ≥8.5 = "Exceptional Potential".

Write overallDescription: 2-3 sentences summarising key strengths and the primary growth opportunity.

Provide 4-6 specific strengths (what genuinely stands out positively).
Provide 4-6 specific areas for improvement (be constructive, focus on achievable changes).

Provide exactly 6 recommendation objects with these category names (in order):
- Grooming & Hair
- Skincare
- Brows
- Posture & Presence
- Styling
- Photo Presentation
Each with 2-3 concise, actionable tips tailored to this person's face.

Write assessmentSummary: 3-4 sentences giving an honest overall conclusion, highlighting the face's strongest assets and the most impactful areas to address.

Be specific to what you actually see. Do not be generic. Be objective, professional, and encouraging.`,
            },
          ],
        }],
        schema: reportSchema,
      });
      setReport(result);
    } catch (e: any) {
      setError("Analysis failed. Please try with a clearer front-facing photo.");
    } finally {
      setGenerating(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (premiumLoading) {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.center}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <View style={s.headerAccent} />
        <View style={s.headerRow}>
          <TouchableOpacity style={s.backBtn} onPress={() => router.back()}>
            <ArrowLeft size={18} color={colors.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
          <View style={s.headerText}>
            <Text style={s.appLabel}>STYLESENSE AI</Text>
            <Text style={s.headerTitle}>Facial Report</Text>
            <Text style={s.headerSub}>Objective Aesthetics Assessment</Text>
          </View>
          <View style={s.premiumBadge}>
            <Crown size={11} color={colors.primary} strokeWidth={2.5} />
            <Text style={s.premiumBadgeTxt}>PREMIUM</Text>
          </View>
        </View>
      </View>

      <MagicalLoader
        visible={generating}
        text="Analysing your facial features…"
      />

      {!isPremium ? (
        // ── Not premium: locked state ──────────────────────────────────────
        <View style={s.center}>
          <View style={s.lockIconWrap}>
            <Crown size={36} color={colors.primary} strokeWidth={1.5} />
          </View>
          <Text style={s.lockTitle}>Premium Feature</Text>
          <Text style={s.lockSub}>Unlock detailed facial aesthetics analysis with a Premium subscription</Text>
          <TouchableOpacity style={s.unlockBtn} onPress={() => setShowPaywall(true)} activeOpacity={0.85}>
            <Crown size={16} color={colors.bg} strokeWidth={2} />
            <Text style={s.unlockBtnTxt}>Unlock Premium</Text>
          </TouchableOpacity>
        </View>
      ) : report ? (
        // ── Report results ─────────────────────────────────────────────────
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

          {/* Photo + Overall Score */}
          <View style={s.photoReportRow}>
            <Image source={{ uri: photo! }} style={s.reportPhoto} resizeMode="cover" />
            <ScoreHero
              score={report.overallScore}
              label={report.overallLabel || overallLabel(report.overallScore)}
              description={report.overallDescription}
            />
          </View>

          {/* Category Scores */}
          <View style={s.section}>
            <SectionHead label="CATEGORY SCORES" icon={Sparkles} />
            <View style={s.categoryGrid}>
              {report.categories.map((cat, i) => (
                <View key={i} style={s.categoryCell}>
                  <CategoryCard
                    name={cat.name}
                    score={cat.score}
                    description={cat.description}
                  />
                </View>
              ))}
            </View>
          </View>

          {/* Strengths + Areas */}
          <View style={s.section}>
            <View style={s.twoCol}>
              <View style={s.halfCol}>
                <SectionHead label="STRENGTHS" icon={Check} color={colors.success} />
                <View style={s.listCard}>
                  {report.strengths.map((item, i) => (
                    <View key={i} style={s.listRow}>
                      <View style={[s.listDot, { backgroundColor: colors.success }]} />
                      <Text style={s.listTxt}>{item}</Text>
                    </View>
                  ))}
                </View>
              </View>
              <View style={s.halfCol}>
                <SectionHead label="IMPROVE" icon={TrendingUp} color={colors.warning} />
                <View style={s.listCard}>
                  {report.areasForImprovement.map((item, i) => (
                    <View key={i} style={s.listRow}>
                      <View style={[s.listDot, { backgroundColor: colors.warning }]} />
                      <Text style={s.listTxt}>{item}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
          </View>

          {/* Recommendations */}
          <View style={s.section}>
            <SectionHead label="RECOMMENDATIONS" icon={ChevronRight} />
            <View style={s.categoryGrid}>
              {report.recommendations.map((rec, i) => (
                <View key={i} style={s.categoryCell}>
                  <RecommendationCard category={rec.category} tips={rec.tips} />
                </View>
              ))}
            </View>
          </View>

          {/* Assessment Summary */}
          <View style={s.section}>
            <SectionHead label="ASSESSMENT SUMMARY" icon={Sparkles} />
            <View style={s.summaryCard}>
              <View style={s.summaryGlow} />
              <Text style={s.summaryTxt}>{report.assessmentSummary}</Text>
            </View>
          </View>

          {/* Disclaimer */}
          <View style={s.disclaimer}>
            <AlertCircle size={12} color={colors.textMuted} strokeWidth={1.5} />
            <Text style={s.disclaimerTxt}>
              This report is an AI aesthetic assessment. Scores are subjective guidance, not absolutes.
              Any aesthetic procedures are optional and should be discussed with a qualified professional.
            </Text>
          </View>

          {/* New analysis */}
          <TouchableOpacity style={s.resetBtn} onPress={() => { setReport(null); setPhoto(null); }} activeOpacity={0.8}>
            <RotateCcw size={14} color={colors.textMuted} strokeWidth={2} />
            <Text style={s.resetTxt}>Start New Analysis</Text>
          </TouchableOpacity>

        </ScrollView>
      ) : (
        // ── Photo upload + generate ────────────────────────────────────────
        <ScrollView contentContainerStyle={s.scrollCenter} showsVerticalScrollIndicator={false}>

          {/* Intro card */}
          <View style={s.introCard}>
            <View style={s.introGlow} />
            <Crown size={28} color={colors.primary} strokeWidth={1.5} />
            <Text style={s.introTitle}>Facial Aesthetics Report</Text>
            <Text style={s.introSub}>
              Upload a clear, front-facing photo to receive an objective 11-point
              facial aesthetics analysis with personalised recommendations.
            </Text>
          </View>

          {/* Photo area */}
          {photo ? (
            <View style={s.photoPreviewWrap}>
              <Image source={{ uri: photo }} style={s.photoPreview} resizeMode="cover" />
              <TouchableOpacity style={s.changePhotoBtn} onPress={pickFromLibrary} activeOpacity={0.8}>
                <ImagePlus size={14} color={colors.bg} strokeWidth={2} />
                <Text style={s.changePhotoBtnTxt}>Change Photo</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={s.uploadArea}>
              <View style={s.uploadIconWrap}>
                <User size={36} color={colors.primary} strokeWidth={1.2} />
              </View>
              <Text style={s.uploadTitle}>Upload your photo</Text>
              <Text style={s.uploadSub}>For best results: front-facing, good lighting, neutral expression</Text>
              <View style={s.tilesRow}>
                <Animated.View style={[{ flex: 1.5 }, { transform: [{ scale: camScale }] }]}>
                  <TouchableOpacity style={s.cameraTile} onPress={pickFromCamera}
                    onPressIn={() => pressIn(camScale)} onPressOut={() => pressOut(camScale)} activeOpacity={1}>
                    <View style={s.camGlow} />
                    <View style={s.camIconWrap}><Camera size={28} color={colors.bg} strokeWidth={1.8} /></View>
                    <Text style={s.camTitle}>Take Photo</Text>
                    <Text style={s.camSub}>Use your camera</Text>
                    <View style={s.camArrow}><Text style={s.camArrowTxt}>→</Text></View>
                  </TouchableOpacity>
                </Animated.View>
                <Animated.View style={[{ flex: 1 }, { transform: [{ scale: galScale }] }]}>
                  <TouchableOpacity style={s.galTile} onPress={pickFromLibrary}
                    onPressIn={() => pressIn(galScale)} onPressOut={() => pressOut(galScale)} activeOpacity={1}>
                    <View style={s.galIconWrap}><ImagePlus size={24} color={colors.primary} strokeWidth={1.8} /></View>
                    <Text style={s.galTitle}>Gallery</Text>
                    <Text style={s.galSub}>Pick a photo</Text>
                  </TouchableOpacity>
                </Animated.View>
              </View>
            </View>
          )}

          {/* Tips */}
          <View style={s.tipsCard}>
            <Text style={s.tipsLabel}>PHOTO TIPS FOR BEST RESULTS</Text>
            {[
              "Face the camera directly, chin parallel to floor",
              "Soft, even lighting — avoid harsh shadows",
              "Neutral expression, mouth relaxed and closed",
              "Hair away from face if possible",
              "No filters, sunglasses, or heavy make-up artifacts",
            ].map((tip, i) => (
              <View key={i} style={s.tipRow}>
                <View style={s.tipDot} />
                <Text style={s.tipTxt}>{tip}</Text>
              </View>
            ))}
          </View>

          {/* Error */}
          {error && (
            <View style={s.errorCard}>
              <AlertCircle size={14} color={colors.accent} strokeWidth={2} />
              <Text style={s.errorTxt}>{error}</Text>
            </View>
          )}

          {/* Generate button */}
          <TouchableOpacity
            style={[s.generateBtn, !photo && s.generateBtnDisabled]}
            onPress={generate}
            disabled={!photo || generating}
            activeOpacity={0.85}
          >
            <Sparkles size={18} color={photo ? colors.bg : colors.textMuted} strokeWidth={2} />
            <Text style={[s.generateBtnTxt, !photo && s.generateBtnTxtDisabled]}>
              {generating ? "Analysing…" : "Generate Facial Report"}
            </Text>
          </TouchableOpacity>

        </ScrollView>
      )}

      {/* Paywall */}
      <PremiumPaywallModal
        visible={showPaywall}
        onClose={() => {
          setShowPaywall(false);
          if (!isPremium) router.back();
        }}
        onSuccess={() => setShowPaywall(false)}
      />
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  // Header
  header:       { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.separator, paddingBottom: 10 },
  headerAccent: { height: 2, width: 40, backgroundColor: colors.primary, marginLeft: 20, marginBottom: 10, borderRadius: 2, opacity: 0.7 },
  headerRow:    { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 12 },
  backBtn:      { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  headerText:   { flex: 1, gap: 1 },
  appLabel:     { fontSize: 10, fontWeight: "700" as const, color: colors.primary, letterSpacing: 1.2 },
  headerTitle:  { fontSize: 18, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.4 },
  headerSub:    { fontSize: 11, color: colors.textMuted, marginTop: 1 },
  premiumBadge: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.primary + "15", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: colors.primary + "33" },
  premiumBadgeTxt: { fontSize: 9, fontWeight: "800" as const, color: colors.primary, letterSpacing: 0.8 },

  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 16 },
  lockIconWrap: { width: 90, height: 90, borderRadius: 28, backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.primary + "44", alignItems: "center", justifyContent: "center" },
  lockTitle:   { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary },
  lockSub:     { fontSize: 14, color: colors.textMuted, textAlign: "center", lineHeight: 22 },
  unlockBtn:   { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.primary, borderRadius: 14, paddingHorizontal: 28, paddingVertical: 14 },
  unlockBtnTxt:{ fontSize: 15, fontWeight: "800" as const, color: colors.bg },

  // Upload flow
  scrollCenter: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40, gap: 16 },
  introCard:    { backgroundColor: colors.card, borderRadius: 20, padding: 20, alignItems: "center", gap: 10, borderWidth: 1, borderColor: colors.primary + "33", overflow: "hidden" as const },
  introGlow:    { ...StyleSheet.absoluteFillObject, backgroundColor: colors.primary, opacity: 0.04 },
  introTitle:   { fontSize: 20, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.3 },
  introSub:     { fontSize: 13, color: colors.textMuted, textAlign: "center", lineHeight: 20 },

  photoPreviewWrap: { borderRadius: 20, overflow: "hidden" as const, borderWidth: 1, borderColor: colors.primary + "44" },
  photoPreview:     { width: "100%", height: SCREEN_W - 32, borderRadius: 20 },
  changePhotoBtn:   { position: "absolute" as const, bottom: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.7)", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  changePhotoBtnTxt:{ fontSize: 12, fontWeight: "700" as const, color: "#fff" },

  uploadArea:    { backgroundColor: colors.card, borderRadius: 20, borderWidth: 2, borderColor: colors.primary + "33", borderStyle: "dashed" as const, padding: 20, alignItems: "center", gap: 14 },
  uploadIconWrap:{ width: 80, height: 80, borderRadius: 24, backgroundColor: colors.primary + "12", borderWidth: 1.5, borderColor: colors.primary + "33", alignItems: "center", justifyContent: "center" },
  uploadTitle:   { fontSize: 17, fontWeight: "700" as const, color: colors.textPrimary },
  uploadSub:     { fontSize: 12, color: colors.textMuted, textAlign: "center", lineHeight: 18 },

  tilesRow:   { flexDirection: "row", gap: 12, width: "100%" },
  cameraTile: { backgroundColor: colors.primary, borderRadius: 22, padding: 20, overflow: "hidden" as const, minHeight: 148, justifyContent: "flex-end", gap: 4 },
  camGlow:    { position: "absolute" as const, top: 0, left: 0, right: 0, height: "45%", backgroundColor: "rgba(255,255,255,0.12)", borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  camIconWrap:{ width: 50, height: 50, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.18)", alignItems: "center", justifyContent: "center", marginBottom: 6 },
  camTitle:   { fontSize: 16, fontWeight: "800" as const, color: colors.bg },
  camSub:     { fontSize: 11, color: "rgba(8,8,8,0.5)" as const },
  camArrow:   { position: "absolute" as const, top: 14, right: 14, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.14)", alignItems: "center", justifyContent: "center" },
  camArrowTxt:{ fontSize: 14, color: colors.bg, fontWeight: "700" as const },
  galTile:    { backgroundColor: colors.card, borderRadius: 22, padding: 18, borderWidth: 1.5, borderColor: colors.primary + "44", minHeight: 148, justifyContent: "flex-end", gap: 4 },
  galIconWrap:{ width: 46, height: 46, borderRadius: 13, backgroundColor: colors.primary + "15", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center", marginBottom: 6 },
  galTitle:   { fontSize: 15, fontWeight: "800" as const, color: colors.textPrimary },
  galSub:     { fontSize: 11, color: colors.textMuted },

  tipsCard:  { backgroundColor: colors.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.cardBorder, gap: 10 },
  tipsLabel: { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1.5 },
  tipRow:    { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  tipDot:    { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 5, flexShrink: 0 },
  tipTxt:    { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 18 },

  errorCard: { flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: colors.accent + "15", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.accent + "30" },
  errorTxt:  { flex: 1, fontSize: 13, color: colors.accent, lineHeight: 18 },

  generateBtn:         { backgroundColor: colors.primary, borderRadius: 16, height: 56, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  generateBtnDisabled: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  generateBtnTxt:      { fontSize: 16, fontWeight: "800" as const, color: colors.bg },
  generateBtnTxtDisabled:{ color: colors.textMuted },

  // Results flow
  scroll:        { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 40, gap: 0 },
  photoReportRow:{ marginBottom: 16, gap: 12 },
  reportPhoto:   { width: "100%", height: SCREEN_W * 0.8, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder },
  section:       { marginBottom: 20 },

  categoryGrid:{ flexDirection: "row", flexWrap: "wrap" as const, gap: 10 },
  categoryCell:{ width: (SCREEN_W - 32 - 10) / 2 },

  twoCol:  { flexDirection: "row", gap: 10 },
  halfCol: { flex: 1 },

  listCard: { backgroundColor: colors.card, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.cardBorder, gap: 8 },
  listRow:  { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  listDot:  { width: 6, height: 6, borderRadius: 3, marginTop: 5, flexShrink: 0 },
  listTxt:  { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 17 },

  summaryCard: { backgroundColor: colors.card, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: colors.primary + "33", overflow: "hidden" as const },
  summaryGlow: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.primary, opacity: 0.04 },
  summaryTxt:  { fontSize: 14, color: colors.textSecondary, lineHeight: 22 },

  disclaimer:    { flexDirection: "row", gap: 8, alignItems: "flex-start", marginBottom: 20 },
  disclaimerTxt: { flex: 1, fontSize: 11, color: colors.textMuted, lineHeight: 17, fontStyle: "italic" as const },

  resetBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14 },
  resetTxt: { fontSize: 13, color: colors.textMuted, fontWeight: "600" as const },
});
