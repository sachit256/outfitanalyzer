import React, { useState, useEffect, useRef } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, Platform,
  Animated, Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import {
  Camera, Crown, Check, ChevronRight, ChevronDown,
  ImagePlus, RotateCcw, TrendingUp, AlertCircle,
  Scissors, Droplets, Eye, User, Aperture, Smile, CircleUser, ClipboardList, ScanFace,
} from "lucide-react-native";
import ScreenHeader from "@/components/ScreenHeader";
import { generateObject } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import { usePremium } from "@/context/PremiumContext";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import PremiumLockedScreen, { PremiumLoadingScreen } from "@/components/PremiumLockedScreen";
import MagicalLoader from "@/components/MagicalLoader";
import { ensureCameraPermission, ensureMediaLibraryPermission } from "@/lib/mediaPermissions";
import { FadeSlideIn } from "@/components/StudioMotion";
import { CountUpText, MeterBar, RadarChart, ScoreRing } from "@/components/ReportVisuals";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const { width: SCREEN_W } = Dimensions.get("window");
const ND = Platform.OS !== "web";
const { width: W } = Dimensions.get("window");
const RADAR_SIZE = Math.min(SCREEN_W - 64, 310);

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

function scoreColor(score: number, colors: AppColors): string {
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

// ── Category icon + short-label maps ──────────────────────────────────────────

const CATEGORY_ICONS: Record<string, any> = {
  "Symmetry":                   Aperture,
  "Facial Thirds & Proportions":User,
  "Eye Area":                   Eye,
  "Nose Harmony":               AlertCircle,
  "Lips":                       Smile,
  "Jawline & Chin":             TrendingUp,
  "Cheekbone Structure":        Crown,
  "Skin Quality":               Droplets,
  "Hair & Grooming":            Scissors,
  "Overall Facial Harmony":     CircleUser,
  "Photogenic Potential":       Camera,
};

/** Compact axis labels for the radar chart. */
const CATEGORY_SHORT: Record<string, string> = {
  "Symmetry":                    "Symmetry",
  "Facial Thirds & Proportions": "Thirds",
  "Eye Area":                    "Eyes",
  "Nose Harmony":                "Nose",
  "Lips":                        "Lips",
  "Jawline & Chin":              "Jawline",
  "Cheekbone Structure":         "Cheeks",
  "Skin Quality":                "Skin",
  "Hair & Grooming":             "Hair",
  "Overall Facial Harmony":      "Harmony",
  "Photogenic Potential":        "Photo",
};

function shortLabel(name: string): string {
  return CATEGORY_SHORT[name] ?? name.split(" ")[0];
}

const REC_ICONS: Record<string, any> = {
  "Grooming & Hair":  Scissors,
  "Skincare":         Droplets,
  "Brows":            Eye,
  "Posture & Presence": TrendingUp,
  "Styling":          Crown,
  "Photo Presentation": Camera,
};

// ── Feature row (tap to expand the description) ───────────────────────────────

function FeatureRow({
  name, score, description, index,
}: { name: string; score: number; description: string; index: number }) {
  const fr = useThemedStyles(createfrStyles);
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const color = scoreColor(score, colors);
  const Icon  = CATEGORY_ICONS[name] ?? ClipboardList;

  return (
    <TouchableOpacity style={fr.row} onPress={() => setOpen(o => !o)} activeOpacity={0.7}>
      <View style={fr.head}>
        <View style={[fr.iconWrap, { backgroundColor: color + "18", borderColor: color + "33" }]}>
          <Icon size={13} color={color} strokeWidth={1.8} />
        </View>
        <Text style={fr.name} numberOfLines={1}>{name}</Text>
        <Text style={[fr.score, { color }]}>{score.toFixed(1)}</Text>
        <ChevronDown
          size={13}
          color={colors.textMuted}
          strokeWidth={2}
          style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}
        />
      </View>
      <MeterBar value01={score / 10} color={color} height={4} delay={300 + index * 60} style={fr.bar} />
      {open && (
        <FadeSlideIn dy={4}>
          <Text style={fr.desc}>{description}</Text>
        </FadeSlideIn>
      )}
    </TouchableOpacity>
  );
}

function createfrStyles(colors: AppColors) {
  return StyleSheet.create({
  row:     { paddingVertical: 10, gap: 7, borderBottomWidth: 1, borderBottomColor: colors.separator },
  head:    { flexDirection: "row", alignItems: "center", gap: 9 },
  iconWrap:{ width: 26, height: 26, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  name:    { flex: 1, fontSize: 12.5, fontWeight: "700" as const, color: colors.textPrimary },
  score:   { fontSize: 15, fontWeight: "800" as const, letterSpacing: -0.3 },
  bar:     { marginLeft: 35 },
  desc:    { fontSize: 11.5, color: colors.textSecondary, lineHeight: 16, marginLeft: 35 },
});
}
// ── Recommendation Card ───────────────────────────────────────────────────────

function RecommendationCard({ category, tips }: { category: string; tips: string[] }) {
  const rc = useThemedStyles(creatercStyles);
  const { colors } = useTheme();
  const Icon = REC_ICONS[category] ?? ClipboardList;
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

function creatercStyles(colors: AppColors) {
  return StyleSheet.create({
  card:    { flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.cardBorder, gap: 8 },
  header:  { flexDirection: "row", alignItems: "center", gap: 8 },
  iconWrap:{ width: 26, height: 26, borderRadius: 8, backgroundColor: colors.primary + "15", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center" },
  title:   { fontSize: 11, fontWeight: "800" as const, color: colors.primary, letterSpacing: 0.5 },
  tipRow:  { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  dot:     { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.primary, marginTop: 5, flexShrink: 0 },
  tip:     { flex: 1, fontSize: 11, color: colors.textSecondary, lineHeight: 16 },
});
}
// ── Overall Score Hero — photo + animated ring gauge ─────────────────────────

function ScoreHero({
  photo, score, label, description,
}: { photo: string; score: number; label: string; description: string }) {
  const sh = useThemedStyles(createshStyles);
  const { colors } = useTheme();
  const color = scoreColor(score, colors);

  return (
    <View style={sh.wrap}>
      <View style={sh.glow} />
      <View style={sh.inner}>
        <Image source={{ uri: photo }} style={sh.photo} resizeMode="cover" />
        <View style={sh.gauge}>
          <ScoreRing progress={score / 10} color={color} size={124} stroke={10}>
            <View style={sh.gaugeCenter}>
              <CountUpText value={score} decimals={1} style={[sh.scoreNum, { color }]} />
              <Text style={sh.scoreOf}>/10</Text>
            </View>
          </ScoreRing>
          <View style={[sh.labelPill, { backgroundColor: color + "18", borderColor: color + "44" }]}>
            <Text style={[sh.labelPillTxt, { color }]}>{label}</Text>
          </View>
        </View>
      </View>
      <Text style={sh.description}>{description}</Text>
    </View>
  );
}

function createshStyles(colors: AppColors) {
  return StyleSheet.create({
  wrap:        { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.primary + "33", overflow: "hidden", padding: 16, gap: 12 },
  glow:        { ...StyleSheet.absoluteFillObject, backgroundColor: colors.primary, opacity: 0.04 },
  inner:       { flexDirection: "row", alignItems: "center", justifyContent: "space-around", gap: 14 },
  photo:       { width: 108, height: 138, borderRadius: 16, backgroundColor: colors.imagePlaceholder, borderWidth: 1, borderColor: colors.cardBorder },
  gauge:       { alignItems: "center", gap: 10 },
  gaugeCenter: { alignItems: "center" },
  scoreNum:    { fontSize: 32, fontWeight: "900" as const, letterSpacing: -1.2 },
  scoreOf:     { fontSize: 11, color: colors.textMuted, fontWeight: "600" as const, marginTop: -2 },
  labelPill:   { borderRadius: 9, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1 },
  labelPillTxt:{ fontSize: 10, fontWeight: "800" as const, letterSpacing: 0.5 },
  description: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
});
}
// ── Section header ────────────────────────────────────────────────────────────

function SectionHead({ label, icon: Icon, color }: { label: string; icon?: any; color?: string }) {
  const sec = useThemedStyles(createsecStyles);
  const { colors } = useTheme();
  const resolved = color ?? colors.primary;
  return (
    <View style={sec.row}>
      {Icon && (
        <View style={[sec.iconWrap, { backgroundColor: resolved + "15", borderColor: resolved + "33" }]}>
          <Icon size={14} color={resolved} strokeWidth={2} />
        </View>
      )}
      <Text style={sec.label}>{label}</Text>
      <View style={[sec.line, { backgroundColor: resolved + "30" }]} />
    </View>
  );
}

function createsecStyles(colors: AppColors) {
  return StyleSheet.create({
  row:     { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  iconWrap:{ width: 28, height: 28, borderRadius: 9, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  label:   { fontSize: 11, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: 1.5 },
  line:    { flex: 1, height: 1 },
});
}
// ── Main Screen ───────────────────────────────────────────────────────────────

export default function FacialReportScreen() {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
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
    if (!(await ensureMediaLibraryPermission())) return;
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
    if (!(await ensureCameraPermission())) return;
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
    if (!isPremium || !photo) return;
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
    } catch {
      setError("Analysis failed. Please try with a clearer front-facing photo.");
    } finally {
      setGenerating(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (premiumLoading) {
    return (
      <SafeAreaView style={s.container} edges={["top", "bottom"]}>
        <PremiumLoadingScreen />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      <ScreenHeader
        kicker="STUDIO"
        title="Facial Report"
        subtitle="Aesthetics breakdown"
        dense
      />

      <MagicalLoader
        fullScreen
        visible={generating}
        text="Analysing your facial features…"
      />

      {!isPremium ? (
        <PremiumLockedScreen
          subtitle="Unlock detailed facial aesthetics analysis with a Premium subscription."
          onUnlock={() => setShowPaywall(true)}
        />
      ) : report ? (
        // ── Report results ─────────────────────────────────────────────────
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

          {/* Photo + animated overall gauge */}
          <FadeSlideIn dy={14} style={s.section}>
            <ScoreHero
              photo={photo!}
              score={report.overallScore}
              label={report.overallLabel || overallLabel(report.overallScore)}
              description={report.overallDescription}
            />
          </FadeSlideIn>

          {/* Feature radar — the whole report in one picture */}
          <FadeSlideIn dy={14} delay={90} style={s.section}>
            <SectionHead label="FEATURE RADAR" icon={Aperture} />
            <View style={s.radarCard}>
              <RadarChart
                size={RADAR_SIZE}
                labels={report.categories.map((c) => shortLabel(c.name))}
                values={report.categories.map((c) => c.score / 10)}
              />
              <Text style={s.radarHint}>The fuller the shape, the stronger the feature</Text>
            </View>
          </FadeSlideIn>

          {/* Feature breakdown — tap a row for its note */}
          <FadeSlideIn dy={14} delay={170} style={s.section}>
            <SectionHead label="FEATURE BREAKDOWN" icon={ClipboardList} />
            <View style={s.breakdownCard}>
              {report.categories.map((cat, i) => (
                <FeatureRow
                  key={cat.name + i}
                  name={cat.name}
                  score={cat.score}
                  description={cat.description}
                  index={i}
                />
              ))}
              <Text style={s.breakdownHint}>Tap any feature to read the analyst&apos;s note</Text>
            </View>
          </FadeSlideIn>

          {/* Strengths */}
          <FadeSlideIn dy={14} delay={240} style={s.section}>
            <SectionHead label="STRENGTHS" icon={Check} color={colors.success} />
            <View style={s.listCard}>
              {report.strengths.map((item, i) => (
                <View key={i} style={s.listRow}>
                  <View style={[s.listIcon, { backgroundColor: colors.success + "18" }]}>
                    <Check size={11} color={colors.success} strokeWidth={2.5} />
                  </View>
                  <Text style={s.listTxt}>{item}</Text>
                </View>
              ))}
            </View>
          </FadeSlideIn>

          {/* Focus areas */}
          <FadeSlideIn dy={14} delay={300} style={s.section}>
            <SectionHead label="FOCUS AREAS" icon={TrendingUp} color={colors.warning} />
            <View style={s.listCard}>
              {report.areasForImprovement.map((item, i) => (
                <View key={i} style={s.listRow}>
                  <View style={[s.listIcon, { backgroundColor: colors.warning + "18" }]}>
                    <TrendingUp size={11} color={colors.warning} strokeWidth={2.5} />
                  </View>
                  <Text style={s.listTxt}>{item}</Text>
                </View>
              ))}
            </View>
          </FadeSlideIn>

          {/* Recommendations */}
          <FadeSlideIn dy={14} delay={360} style={s.section}>
            <SectionHead label="RECOMMENDATIONS" icon={ChevronRight} />
            <View style={s.categoryGrid}>
              {report.recommendations.map((rec, i) => (
                <View key={i} style={s.categoryCell}>
                  <RecommendationCard category={rec.category} tips={rec.tips} />
                </View>
              ))}
            </View>
          </FadeSlideIn>

          {/* Assessment Summary */}
          <FadeSlideIn dy={14} delay={420} style={s.section}>
            <SectionHead label="ASSESSMENT SUMMARY" icon={ClipboardList} />
            <View style={s.summaryCard}>
              <View style={s.summaryGlow} />
              <Text style={s.summaryTxt}>{report.assessmentSummary}</Text>
            </View>
          </FadeSlideIn>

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
              <Image source={{ uri: photo }} style={s.photoPreview} resizeMode="contain" />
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
              "Soft, even lighting avoid harsh shadows",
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
            <ScanFace size={18} color={photo ? colors.bg : colors.textMuted} strokeWidth={2} />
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
        onSuccess={() => {
          setShowPaywall(false);
        }}
      />
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  // Upload flow
  scrollCenter: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40, gap: 16 },
  introCard:    { backgroundColor: colors.card, borderRadius: 20, padding: 20, alignItems: "center", gap: 10, borderWidth: 1, borderColor: colors.primary + "33", overflow: "hidden" as const },
  introGlow:    { ...StyleSheet.absoluteFillObject, backgroundColor: colors.primary, opacity: 0.04 },
  introTitle:   { fontSize: 20, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.3 },
  introSub:     { fontSize: 13, color: colors.textMuted, textAlign: "center", lineHeight: 20 },

  photoPreviewWrap: { borderRadius: 20, overflow: "hidden" as const, borderWidth: 1, borderColor: colors.primary + "44", height: W - 32 },
  photoPreview:     { width: "100%", height: "100%" },
  changePhotoBtn:   { position: "absolute" as const, bottom: 12, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.7)", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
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
  scroll:  { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 40 },
  section: { marginBottom: 20 },

  radarCard: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", paddingVertical: 14, gap: 4 },
  radarHint: { fontSize: 10, color: colors.textMuted, fontStyle: "italic" as const },

  breakdownCard: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 14, paddingTop: 2, paddingBottom: 10 },
  breakdownHint: { fontSize: 10, color: colors.textMuted, fontStyle: "italic" as const, textAlign: "center", marginTop: 10 },

  categoryGrid:{ flexDirection: "row", flexWrap: "wrap" as const, gap: 10 },
  categoryCell:{ width: (SCREEN_W - 32 - 10) / 2 },

  listCard: { backgroundColor: colors.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.cardBorder, gap: 10 },
  listRow:  { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  listIcon: { width: 20, height: 20, borderRadius: 7, alignItems: "center", justifyContent: "center", marginTop: 1, flexShrink: 0 },
  listTxt:  { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 17 },

  summaryCard: { backgroundColor: colors.card, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: colors.primary + "33", overflow: "hidden" as const },
  summaryGlow: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.primary, opacity: 0.04 },
  summaryTxt:  { fontSize: 14, color: colors.textSecondary, lineHeight: 22 },

  disclaimer:    { flexDirection: "row", gap: 8, alignItems: "flex-start", marginBottom: 20 },
  disclaimerTxt: { flex: 1, fontSize: 11, color: colors.textMuted, lineHeight: 17, fontStyle: "italic" as const },

  resetBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14 },
  resetTxt: { fontSize: 13, color: colors.textMuted, fontWeight: "600" as const },
});
}