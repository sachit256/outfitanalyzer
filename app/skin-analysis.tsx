import React, { useState, useRef } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  SafeAreaView, Image, Platform, Animated, Dimensions,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import {
  ArrowLeft, Camera, ImagePlus, Crown, Droplets, Flame, Layers,
  AlignJustify, Aperture, Sparkles, Shield, Sun, Moon, Star,
  AlertTriangle, CheckCircle2, ChevronRight, Palette,
} from "lucide-react-native";
import { generateObject } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import colors from "@/constants/colors";
import { usePremium } from "@/context/PremiumContext";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import PremiumLockedScreen, { PremiumLoadingScreen } from "@/components/PremiumLockedScreen";
import MagicalLoader from "@/components/MagicalLoader";
import { ensureCameraPermission, ensureMediaLibraryPermission } from "@/lib/mediaPermissions";

const { width: W } = Dimensions.get("window");
const ND = Platform.OS !== "web";
const PAD = 16;
const INNER_W    = W - PAD * 2;
const ORIG_W     = Math.round(INNER_W * 0.42);
const ORIG_H     = Math.round(ORIG_W * 1.38);
const RIGHT_W    = INNER_W - ORIG_W - 10;
const MAP_W      = Math.round(RIGHT_W * 0.44);
const MAP_H      = Math.round(MAP_W * 1.38);
const DOT_R      = 5;

// ── Zone config ──────────────────────────────────────────────────────────────

const ZONES = [
  { key: "forehead",     label: "FOREHEAD",       color: "#F5C842", dotTop: 0.20, dotLeft: 0.46 },
  { key: "under_eye",    label: "UNDER-EYE",       color: "#60A5FA", dotTop: 0.40, dotLeft: 0.30 },
  { key: "cheeks",       label: "CHEEKS",           color: "#F87171", dotTop: 0.54, dotLeft: 0.18 },
  { key: "nose_tzone",   label: "NOSE / T-ZONE",   color: "#FB923C", dotTop: 0.50, dotLeft: 0.48 },
  { key: "chin_jawline", label: "CHIN / JAWLINE",  color: "#4ADE80", dotTop: 0.78, dotLeft: 0.44 },
] as const;

// ── Step badge colors ──────────────────────────────────────────────────────────

const STEP_COLORS: Record<string, string> = {
  cleanse: "#3B82F6",
  hydrate: "#06B6D4",
  balance: "#10B981",
  "barrier support": colors.primary,
  soothe: "#A78BFA",
  protect: "#F97316",
  renew: "#8B5CF6",
  exfoliate: "#F59E0B",
  tone: "#EC4899",
  treat: "#14B8A6",
};

function stepColor(label: string) {
  return STEP_COLORS[label.toLowerCase()] ?? colors.textMuted;
}

// ── Concern icon map ──────────────────────────────────────────────────────────

function ConcernIcon({ name, color }: { name: string; color: string }) {
  const lo = name.toLowerCase();
  if (lo.includes("texture"))    return <Layers size={18} color={color} strokeWidth={1.8} />;
  if (lo.includes("redness"))    return <Flame size={18} color={color} strokeWidth={1.8} />;
  if (lo.includes("dehydrat"))   return <Droplets size={18} color={color} strokeWidth={1.8} />;
  if (lo.includes("fine") || lo.includes("line") || lo.includes("wrinkle"))
                                  return <AlignJustify size={18} color={color} strokeWidth={1.8} />;
  if (lo.includes("pore"))       return <Aperture size={18} color={color} strokeWidth={1.8} />;
  if (lo.includes("tone") || lo.includes("uneven")) return <Palette size={18} color={color} strokeWidth={1.8} />;
  if (lo.includes("sensitiv"))   return <AlertTriangle size={18} color={color} strokeWidth={1.8} />;
  return <Sparkles size={18} color={color} strokeWidth={1.8} />;
}

// ── Schema ────────────────────────────────────────────────────────────────────

const skinSchema = z.object({
  skin_type:        z.string(),
  overall_condition:z.string(),
  undertone:        z.string(),
  hydration_pct:    z.number().min(0).max(100),
  hydration_label:  z.string(),
  barrier_pct:      z.number().min(0).max(100),
  barrier_label:    z.string(),
  zone_notes: z.object({
    forehead:     z.array(z.string()),
    under_eye:    z.array(z.string()),
    cheeks:       z.array(z.string()),
    nose_tzone:   z.array(z.string()),
    chin_jawline: z.array(z.string()),
  }),
  concerns:          z.array(z.string()).max(5),
  texture_level:     z.number().min(1).max(10),
  pores_level:       z.number().min(1).max(10),
  sensitivity_level: z.number().min(1).max(10),
  current_issues:    z.array(z.string()).max(5),
  target_goals:      z.array(z.string()).max(5),
  am_routine: z.array(z.object({
    product:    z.string(),
    step_label: z.string(),
  })).max(5),
  pm_routine: z.array(z.object({
    product:    z.string(),
    step_label: z.string(),
  })).max(4),
  avoid_list:    z.array(z.string()).max(4),
  expert_notes:  z.array(z.object({
    title: z.string(),
    note:  z.string(),
  })).max(4),
});

type SkinResult = z.infer<typeof skinSchema>;

// ── toBase64 ──────────────────────────────────────────────────────────────────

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

// ── Sub-components ────────────────────────────────────────────────────────────

function SectionHeader({ label, icon }: { label: string; icon?: React.ReactNode }) {
  return (
    <View style={ss.secHeader}>
      {icon}
      <Text style={ss.secLabel}>{label}</Text>
      <View style={ss.secLine} />
    </View>
  );
}

const ss = StyleSheet.create({
  secHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  secLabel:  { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  secLine:   { flex: 1, height: 1, backgroundColor: colors.separator },
});

function GlanceCard({ icon, value, label, sub }: { icon: React.ReactNode; value: string; label: string; sub?: string }) {
  return (
    <View style={gc.card}>
      <View style={gc.iconWrap}>{icon}</View>
      <Text style={gc.value} numberOfLines={1}>{value}</Text>
      <Text style={gc.label}>{label}</Text>
      {sub && <Text style={gc.sub}>{sub}</Text>}
    </View>
  );
}

const gc = StyleSheet.create({
  card:    { backgroundColor: colors.card, borderRadius: 14, padding: 12, alignItems: "center", gap: 5, width: 88, borderWidth: 1, borderColor: colors.cardBorder },
  iconWrap:{ width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primary + "15", borderWidth: 1, borderColor: colors.primary + "33", alignItems: "center", justifyContent: "center" },
  value:   { fontSize: 13, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center" },
  label:   { fontSize: 9, fontWeight: "700" as const, color: colors.textMuted, letterSpacing: 1, textAlign: "center", textTransform: "uppercase" as const },
  sub:     { fontSize: 10, color: colors.primary, fontWeight: "600" as const, textAlign: "center" },
});

function MetricSlider({ label, level }: { label: string; level: number }) {
  const fill = Math.max(0, Math.min(1, (level - 1) / 9));
  const TRACK_W = (W - PAD * 2 - 32) / 3 - 10;
  const fillW   = TRACK_W * fill;

  const markerColor =
    fill < 0.38 ? "#4ADE80" :
    fill < 0.68 ? colors.primary :
    colors.accent;

  return (
    <View style={sl.wrap}>
      <Text style={sl.label}>{label}</Text>
      <View style={[sl.track, { width: TRACK_W }]}>
        <View style={[sl.fill, { width: fillW, backgroundColor: markerColor }]} />
        <View style={[sl.dot, { left: Math.max(0, fillW - 5), backgroundColor: markerColor }]} />
      </View>
      <View style={[sl.tickRow, { width: TRACK_W }]}>
        <Text style={sl.tick}>Low</Text>
        <Text style={sl.tick}>Mid</Text>
        <Text style={sl.tick}>High</Text>
      </View>
    </View>
  );
}

const sl = StyleSheet.create({
  wrap:    { alignItems: "center", gap: 6 },
  label:   { fontSize: 10, fontWeight: "700" as const, color: colors.textSecondary, letterSpacing: 0.8 },
  track:   { height: 6, backgroundColor: colors.surface, borderRadius: 3, overflow: "hidden" as const, position: "relative" as const },
  fill:    { position: "absolute" as const, left: 0, top: 0, bottom: 0, borderRadius: 3 },
  dot:     { position: "absolute" as const, top: -3, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.bg },
  tickRow: { flexDirection: "row", justifyContent: "space-between" },
  tick:    { fontSize: 9, color: colors.textMuted, fontWeight: "600" as const },
});

function RoutineStep({ product, stepLabel, isLast }: { product: string; stepLabel: string; isLast: boolean }) {
  const col = stepColor(stepLabel);
  return (
    <View style={rs.wrap}>
      <View style={rs.card}>
        <View style={[rs.badge, { backgroundColor: col + "22", borderColor: col + "55" }]}>
          <Text style={[rs.badgeTxt, { color: col }]}>{stepLabel.toUpperCase()}</Text>
        </View>
        <Text style={rs.product} numberOfLines={2}>{product}</Text>
      </View>
      {!isLast && (
        <View style={rs.arrow}>
          <Text style={rs.arrowTxt}>→</Text>
        </View>
      )}
    </View>
  );
}

const rs = StyleSheet.create({
  wrap:     { flexDirection: "row", alignItems: "center" },
  card:     { width: 100, backgroundColor: colors.card, borderRadius: 14, padding: 10, gap: 6, borderWidth: 1, borderColor: colors.cardBorder, minHeight: 76 },
  badge:    { alignSelf: "flex-start", borderRadius: 6, borderWidth: 1, paddingHorizontal: 6, paddingVertical: 2 },
  badgeTxt: { fontSize: 8, fontWeight: "800" as const, letterSpacing: 0.5 },
  product:  { fontSize: 11, fontWeight: "600" as const, color: colors.textSecondary, lineHeight: 15 },
  arrow:    { paddingHorizontal: 4, alignItems: "center" },
  arrowTxt: { fontSize: 16, color: colors.primary, fontWeight: "700" as const },
});

// ── Main Screen ───────────────────────────────────────────────────────────────

export default function SkinAnalysisScreen() {
  const { isPremium, loading: premiumLoading } = usePremium();

  const [photo,       setPhoto]       = useState<string | null>(null);
  const [result,      setResult]      = useState<SkinResult | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [error,       setError]       = useState<string | null>(null);

  const camScale = useRef(new Animated.Value(1)).current;
  const galScale = useRef(new Animated.Value(1)).current;
  const pressIn  = (a: Animated.Value) => Animated.spring(a, { toValue: 0.92, useNativeDriver: ND, speed: 40, bounciness: 4 }).start();
  const pressOut = (a: Animated.Value) => Animated.spring(a, { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 8 }).start();

  React.useEffect(() => {
    if (!premiumLoading && !isPremium) setShowPaywall(true);
  }, [premiumLoading, isPremium]);

  const pickFromLibrary = async () => {
    if (!(await ensureMediaLibraryPermission())) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.85,
    });
    if (!res.canceled) { setPhoto(res.assets[0].uri); setResult(null); setError(null); }
  };

  const pickFromCamera = async () => {
    if (!(await ensureCameraPermission())) return;
    const res = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [3, 4], quality: 0.85 });
    if (!res.canceled) { setPhoto(res.assets[0].uri); setResult(null); setError(null); }
  };

  const mutation = useMutation({
    mutationFn: async (uri: string) => {
      const base64 = await toBase64(uri);
      return generateObject({
        messages: [{
          role: "user", content: [
            { type: "image", image: base64 },
            { type: "text",  text: `You are a professional dermatologist conducting a premium skincare consultation. Analyze this portrait photo thoroughly. Provide:

1. skin_type: e.g. "Normal-Combination", "Oily", "Dry", "Sensitive", "Normal"
2. overall_condition: e.g. "Healthy", "Dehydrated", "Congested", "Balanced"
3. undertone: e.g. "Neutral-Warm", "Cool", "Warm", "Neutral"
4. hydration_pct: 0-100 estimate of skin hydration visible
5. hydration_label: short label e.g. "Well Hydrated", "Mildly Dehydrated", "Dehydrated"
6. barrier_pct: 0-100 estimate of skin barrier health
7. barrier_label: e.g. "Excellent", "Good", "Fair", "Compromised"
8. zone_notes: 2 short observations per facial zone (forehead, under_eye, cheeks, nose_tzone, chin_jawline)
9. concerns: 5 most visible skin concerns from: Texture, Redness, Dehydration, Fine Lines, Pores, Uneven Tone, Sensitivity, Dark Circles, Oiliness, Dullness
10. texture_level: 1-10 (1=very smooth, 10=very rough)
11. pores_level: 1-10 (1=invisible, 10=very visible)
12. sensitivity_level: 1-10 (1=low, 10=very sensitive)
13. current_issues: 5 bullet points of current skin state
14. target_goals: 5 bullet points of target skin goals
15. am_routine: 5 personalised morning skincare steps with exact product types and step labels (CLEANSE, HYDRATE, BALANCE, BARRIER SUPPORT, PROTECT, SOOTHE, TREAT, TONE)
16. pm_routine: 4 personalised evening skincare steps
17. avoid_list: 4 ingredients or habits to avoid for this skin type
18. expert_notes: 4 professional tips with a short title and 1 sentence note` },
          ]
        }],
        schema: skinSchema,
      });
    },
    onSuccess: (data) => setResult(data),
    onError:   () => setError("Analysis failed — please try a clearer photo."),
  });

  const analyse = () => {
    if (!isPremium || !photo) return;
    setError(null);
    mutation.mutate(photo);
  };

  const reset = () => { setPhoto(null); setResult(null); setError(null); mutation.reset(); };

  const zoneNotes = (key: string): string[] => {
    if (!result) return [];
    return (result.zone_notes as any)[key] ?? [];
  };

  // ── Upload state ─────────────────────────────────────────────────────────

  const renderUpload = () => (
    <ScrollView contentContainerStyle={s.uploadScroll} showsVerticalScrollIndicator={false}>
      <View style={s.introCard}>
        <View style={s.introGlow} />
        <Droplets size={28} color={colors.primary} strokeWidth={1.5} />
        <Text style={s.introTitle}>Skin Analysis & Consultation</Text>
        <Text style={s.introSub}>
          Upload a clear, front-facing portrait for a full dermatology-grade skin assessment
          with a personalised skincare routine.
        </Text>
      </View>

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
            <Droplets size={34} color={colors.primary} strokeWidth={1.2} />
          </View>
          <Text style={s.uploadTitle}>Upload your photo</Text>
          <Text style={s.uploadSub}>Front-facing, good lighting, no filters for best results</Text>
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

      {error && (
        <View style={s.errorCard}>
          <AlertTriangle size={14} color={colors.accent} strokeWidth={2} />
          <Text style={s.errorTxt}>{error}</Text>
        </View>
      )}

      <TouchableOpacity
        style={[s.analyseBtn, !photo && s.analyseBtnOff]}
        onPress={analyse}
        disabled={!photo || mutation.isPending}
        activeOpacity={0.85}
      >
        <Sparkles size={18} color={photo ? colors.bg : colors.textMuted} strokeWidth={2} />
        <Text style={[s.analyseBtnTxt, !photo && s.analyseBtnTxtOff]}>
          Analyse My Skin
        </Text>
      </TouchableOpacity>

      <View style={s.tipsCard}>
        <Text style={s.tipsLabel}>PHOTO TIPS FOR BEST RESULTS</Text>
        {[
          "Face the camera directly, even lighting",
          "No heavy makeup, filters, or accessories",
          "Clean skin shows the most accurate results",
          "Natural light gives the clearest skin read",
        ].map((tip, i) => (
          <View key={i} style={s.tipRow}>
            <View style={s.tipDot} />
            <Text style={s.tipTxt}>{tip}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );

  // ── Results state ─────────────────────────────────────────────────────────

  const renderResults = () => {
    if (!result) return null;
    return (
      <ScrollView contentContainerStyle={s.resultScroll} showsVerticalScrollIndicator={false}>

        {/* ── Report header ── */}
        <View style={s.reportHeader}>
          <View style={s.reportHeaderGlow} />
          <Text style={s.reportTitle}>SKIN ANALYSIS & CONSULTATION</Text>
          <Text style={s.reportSub}>PERSONALISED SKIN INSIGHTS</Text>
        </View>

        {/* ── Photos row: Original + Facial Map ── */}
        <View style={s.photosCard}>
          {/* Original photo */}
          <View style={{ width: ORIG_W }}>
            <Image source={{ uri: photo! }} style={{ width: ORIG_W, height: ORIG_H, borderRadius: 14 }} resizeMode="cover" />
            <View style={s.photoLabel}>
              <Text style={s.photoLabelTxt}>ORIGINAL</Text>
            </View>
          </View>

          {/* Facial map */}
          <View style={{ flex: 1 }}>
            <View style={s.mapHeader}>
              <Aperture size={11} color={colors.primary} strokeWidth={2} />
              <Text style={s.mapTitle}>FACIAL MAP</Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8, flex: 1 }}>
              {/* Annotated photo */}
              <View style={{ width: MAP_W, height: MAP_H, borderRadius: 10, overflow: "hidden" as const, position: "relative" as const }}>
                <Image source={{ uri: photo! }} style={{ width: MAP_W, height: MAP_H }} resizeMode="cover" />
                {/* Zone dot overlays */}
                {ZONES.map((z) => (
                  <View key={z.key} style={{
                    position: "absolute",
                    top:  MAP_H * z.dotTop  - DOT_R,
                    left: MAP_W * z.dotLeft - DOT_R,
                    width: DOT_R * 2, height: DOT_R * 2, borderRadius: DOT_R,
                    backgroundColor: z.color,
                    borderWidth: 1.5, borderColor: "rgba(0,0,0,0.5)",
                    shadowColor: z.color, shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 0.9, shadowRadius: 4,
                  }} />
                ))}
              </View>

              {/* Zone label list */}
              <View style={{ flex: 1, justifyContent: "space-between" }}>
                {ZONES.map((z) => {
                  const notes = zoneNotes(z.key);
                  return (
                    <View key={z.key} style={s.zoneRow}>
                      <View style={[s.zoneDot, { backgroundColor: z.color }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={s.zoneName}>{z.label}</Text>
                        {notes.slice(0, 1).map((n, i) => (
                          <Text key={i} style={s.zoneNote} numberOfLines={2}>{n}</Text>
                        ))}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>
        </View>

        {/* ── At a Glance ── */}
        <View style={s.section}>
          <SectionHeader label="AT A GLANCE" icon={<Star size={11} color={colors.primary} strokeWidth={2} />} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <GlanceCard
              icon={<Droplets size={16} color={colors.primary} strokeWidth={1.8} />}
              value={result.skin_type}
              label="Skin Type"
            />
            <GlanceCard
              icon={<CheckCircle2 size={16} color="#4ADE80" strokeWidth={2} />}
              value={result.overall_condition}
              label="Condition"
            />
            <GlanceCard
              icon={<Sun size={16} color="#F5C842" strokeWidth={1.8} />}
              value={result.undertone}
              label="Undertone"
            />
            <GlanceCard
              icon={<Droplets size={16} color="#60A5FA" strokeWidth={1.8} />}
              value={`${result.hydration_pct}%`}
              label="Hydration"
              sub={result.hydration_label}
            />
            <GlanceCard
              icon={<Shield size={16} color="#A78BFA" strokeWidth={1.8} />}
              value={`${result.barrier_pct}%`}
              label="Barrier"
              sub={result.barrier_label}
            />
          </ScrollView>
        </View>

        {/* ── Concerns ── */}
        <View style={s.section}>
          <SectionHeader label="CONCERNS" icon={<AlertTriangle size={11} color={colors.accent} strokeWidth={2} />} />
          <View style={s.concernsRow}>
            {result.concerns.map((c, i) => (
              <View key={i} style={s.concernBadge}>
                <ConcernIcon name={c} color={colors.primary} />
                <Text style={s.concernTxt}>{c.toUpperCase()}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ── Metric sliders ── */}
        <View style={[s.section, s.slidersCard]}>
          <SectionHeader label="SKIN METRICS" />
          <View style={s.slidersRow}>
            <MetricSlider label="TEXTURE"     level={result.texture_level} />
            <MetricSlider label="PORES"       level={result.pores_level} />
            <MetricSlider label="SENSITIVITY" level={result.sensitivity_level} />
          </View>
        </View>

        {/* ── Current vs Target Balance ── */}
        <View style={s.section}>
          <SectionHeader label="CURRENT VS TARGET BALANCE" icon={<ChevronRight size={11} color={colors.primary} strokeWidth={2} />} />
          <View style={s.balanceCard}>
            <View style={s.balanceGlow} />
            <View style={s.balanceCol}>
              <Image source={{ uri: photo! }} style={s.balanceThumb} resizeMode="cover" />
              <Text style={s.balanceColTitle}>CURRENT</Text>
              {result.current_issues.map((item, i) => (
                <View key={i} style={s.bulletRow}>
                  <View style={[s.bulletDot, { backgroundColor: colors.accent }]} />
                  <Text style={s.bulletTxt}>{item}</Text>
                </View>
              ))}
            </View>

            <View style={s.balanceArrow}>
              <View style={s.balanceArrowLine} />
              <View style={s.balanceArrowCircle}>
                <Text style={s.balanceArrowTxt}>→</Text>
              </View>
              <View style={s.balanceArrowLine} />
            </View>

            <View style={s.balanceCol}>
              <Image source={{ uri: photo! }} style={[s.balanceThumb, s.balanceThumbRight]} resizeMode="cover" />
              <Text style={[s.balanceColTitle, { color: "#4ADE80" }]}>TARGET</Text>
              {result.target_goals.map((item, i) => (
                <View key={i} style={s.bulletRow}>
                  <View style={[s.bulletDot, { backgroundColor: "#4ADE80" }]} />
                  <Text style={s.bulletTxt}>{item}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* ── Personalised Routine ── */}
        <View style={s.section}>
          <SectionHeader label="PERSONALISED ROUTINE" icon={<Sparkles size={11} color={colors.primary} strokeWidth={2} />} />

          {/* AM */}
          <View style={s.routineBlock}>
            <View style={s.routineTimeTag}>
              <Sun size={12} color="#F5C842" strokeWidth={2} />
              <Text style={[s.routineTimeTxt, { color: "#F5C842" }]}>AM ROUTINE</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 0, paddingRight: 16 }}>
              {result.am_routine.map((step, i) => (
                <RoutineStep key={i} product={step.product} stepLabel={step.step_label} isLast={i === result.am_routine.length - 1} />
              ))}
            </ScrollView>
          </View>

          {/* PM */}
          <View style={[s.routineBlock, { marginTop: 10 }]}>
            <View style={s.routineTimeTag}>
              <Moon size={12} color="#A78BFA" strokeWidth={2} />
              <Text style={[s.routineTimeTxt, { color: "#A78BFA" }]}>PM ROUTINE</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 0, paddingRight: 16 }}>
              {result.pm_routine.map((step, i) => (
                <RoutineStep key={i} product={step.product} stepLabel={step.step_label} isLast={i === result.pm_routine.length - 1} />
              ))}
            </ScrollView>
          </View>
        </View>

        {/* ── Avoid / Caution ── */}
        <View style={s.section}>
          <SectionHeader label="AVOID / CAUTION" icon={<AlertTriangle size={11} color={colors.accent} strokeWidth={2} />} />
          <View style={s.avoidGrid}>
            {result.avoid_list.map((item, i) => (
              <View key={i} style={s.avoidCard}>
                <View style={s.avoidIcon}>
                  <AlertTriangle size={14} color={colors.accent} strokeWidth={2} />
                </View>
                <Text style={s.avoidTxt}>{item}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ── Expert Notes ── */}
        <View style={s.section}>
          <SectionHeader label="EXPERT NOTES" icon={<Crown size={11} color={colors.primary} strokeWidth={2} />} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 16 }}>
            {result.expert_notes.map((note, i) => (
              <View key={i} style={s.expertCard}>
                <View style={s.expertIconWrap}>
                  <Star size={13} color={colors.primary} strokeWidth={2} />
                </View>
                <Text style={s.expertTitle}>{note.title}</Text>
                <Text style={s.expertNote}>{note.note}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* ── Reset ── */}
        <TouchableOpacity style={s.resetBtn} onPress={reset} activeOpacity={0.7}>
          <Text style={s.resetTxt}>Start New Analysis</Text>
        </TouchableOpacity>

      </ScrollView>
    );
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (premiumLoading) {
    return (
      <SafeAreaView style={s.container}>
        <PremiumLoadingScreen />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <View style={s.headerAccent} />
        <View style={s.headerRow}>
          <TouchableOpacity style={s.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
            <ArrowLeft size={18} color={colors.textPrimary} strokeWidth={2.2} />
          </TouchableOpacity>
          <View style={s.headerText}>
            <Text style={s.appLabel}>STYLESENSE AI</Text>
            <Text style={s.headerTitle}>Skin Analysis</Text>
          </View>
          <View style={s.premiumBadge}>
            <Crown size={9} color={colors.primary} strokeWidth={2.5} />
            <Text style={s.premiumBadgeTxt}>PREMIUM</Text>
          </View>
        </View>
      </View>

      {!isPremium ? (
        <PremiumLockedScreen
          subtitle="Unlock AI skin analysis and a personalised skincare routine with Premium."
          onUnlock={() => setShowPaywall(true)}
        />
      ) : result ? renderResults() : renderUpload()}

      <MagicalLoader text="Analysing your skin..." fullScreen visible={mutation.isPending} />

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

  header:       { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.separator, paddingBottom: 10 },
  headerAccent: { height: 2, width: 40, backgroundColor: colors.primary, marginLeft: 20, marginBottom: 10, borderRadius: 2, opacity: 0.7 },
  headerRow:    { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 12 },
  backBtn:      { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  headerText:   { flex: 1, gap: 1 },
  appLabel:     { fontSize: 10, fontWeight: "700" as const, color: colors.primary, letterSpacing: 1.2 },
  headerTitle:  { fontSize: 18, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.4 },
  premiumBadge: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.primary + "15", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: colors.primary + "33" },
  premiumBadgeTxt: { fontSize: 9, fontWeight: "800" as const, color: colors.primary, letterSpacing: 0.8 },

  // Upload state
  uploadScroll: { paddingHorizontal: PAD, paddingTop: 20, paddingBottom: 40, gap: 16 },
  introCard:    { backgroundColor: colors.card, borderRadius: 20, padding: 20, alignItems: "center", gap: 10, borderWidth: 1, borderColor: colors.primary + "33", overflow: "hidden" as const },
  introGlow:    { ...StyleSheet.absoluteFillObject, backgroundColor: colors.primary, opacity: 0.04 },
  introTitle:   { fontSize: 20, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.3 },
  introSub:     { fontSize: 13, color: colors.textMuted, textAlign: "center", lineHeight: 20 },

  photoPreviewWrap: { borderRadius: 20, overflow: "hidden" as const, borderWidth: 1, borderColor: colors.primary + "44", height: W - 32 },
  photoPreview:     { width: "100%", height: "100%" },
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

  analyseBtn:      { backgroundColor: colors.primary, borderRadius: 16, height: 56, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  analyseBtnOff:   { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  analyseBtnTxt:   { fontSize: 16, fontWeight: "800" as const, color: colors.bg },
  analyseBtnTxtOff:{ color: colors.textMuted },

  errorCard: { flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: colors.accent + "15", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.accent + "30" },
  errorTxt:  { flex: 1, fontSize: 13, color: colors.accent, lineHeight: 18 },

  tipsCard:  { backgroundColor: colors.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.cardBorder, gap: 10 },
  tipsLabel: { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1.5 },
  tipRow:    { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  tipDot:    { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 5, flexShrink: 0 },
  tipTxt:    { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 18 },

  // Results
  resultScroll: { paddingBottom: 48 },
  section:      { paddingHorizontal: PAD, marginTop: 20 },

  reportHeader:     { backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.primary + "33", paddingVertical: 16, alignItems: "center", gap: 4, overflow: "hidden" as const },
  reportHeaderGlow: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.primary, opacity: 0.05 },
  reportTitle:      { fontSize: 16, fontWeight: "800" as const, color: colors.primary, letterSpacing: 1.5 },
  reportSub:        { fontSize: 10, fontWeight: "700" as const, color: colors.textMuted, letterSpacing: 3 },

  // Photos row
  photosCard:  { flexDirection: "row", gap: 10, paddingHorizontal: PAD, marginTop: 16, alignItems: "flex-start" },
  photoLabel:  { backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, alignSelf: "flex-start", marginTop: 6 },
  photoLabelTxt:{ fontSize: 9, fontWeight: "700" as const, color: "rgba(255,255,255,0.7)", letterSpacing: 1.5 },

  mapHeader: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 8 },
  mapTitle:  { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },

  zoneRow:  { flexDirection: "row", alignItems: "flex-start", gap: 5 },
  zoneDot:  { width: 7, height: 7, borderRadius: 4, marginTop: 3, flexShrink: 0 },
  zoneName: { fontSize: 8, fontWeight: "800" as const, color: colors.textSecondary, letterSpacing: 0.8 },
  zoneNote: { fontSize: 8, color: colors.textMuted, lineHeight: 11, marginTop: 1 },

  // Concerns
  concernsRow:  { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  concernBadge: { alignItems: "center", gap: 6, backgroundColor: colors.card, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.primary + "33" },
  concernTxt:   { fontSize: 9, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1 },

  // Sliders
  slidersCard: { },
  slidersRow:  { flexDirection: "row", justifyContent: "space-between", backgroundColor: colors.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.cardBorder },

  // Balance
  balanceCard:    { backgroundColor: colors.card, borderRadius: 18, padding: 16, borderWidth: 1.5, borderColor: colors.primary + "33", flexDirection: "row", alignItems: "flex-start", gap: 8, overflow: "hidden" as const },
  balanceGlow:    { ...StyleSheet.absoluteFillObject, backgroundColor: colors.primary, opacity: 0.03 },
  balanceCol:     { flex: 1, gap: 6 },
  balanceThumb:   { width: 52, height: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.accent + "55" },
  balanceThumbRight: { borderColor: "#4ADE80" + "55" },
  balanceColTitle:{ fontSize: 10, fontWeight: "800" as const, color: colors.accent, letterSpacing: 1.5 },
  bulletRow:      { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  bulletDot:      { width: 4, height: 4, borderRadius: 2, marginTop: 5, flexShrink: 0 },
  bulletTxt:      { flex: 1, fontSize: 11, color: colors.textSecondary, lineHeight: 16 },
  balanceArrow:   { width: 28, alignItems: "center", justifyContent: "center", gap: 6, paddingTop: 52 },
  balanceArrowLine:  { flex: 1, width: 1, backgroundColor: colors.primary + "44" },
  balanceArrowCircle:{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary + "22", borderWidth: 1, borderColor: colors.primary + "66", alignItems: "center", justifyContent: "center" },
  balanceArrowTxt:   { fontSize: 12, color: colors.primary, fontWeight: "700" as const },

  // Routine
  routineBlock:   { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, padding: 12, gap: 10 },
  routineTimeTag: { flexDirection: "row", alignItems: "center", gap: 6 },
  routineTimeTxt: { fontSize: 10, fontWeight: "800" as const, letterSpacing: 1.5 },

  // Avoid
  avoidGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  avoidCard: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.card, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.accent + "30", flex: 1, minWidth: (W - 48) / 2 },
  avoidIcon: { width: 32, height: 32, borderRadius: 9, backgroundColor: colors.accent + "15", alignItems: "center", justifyContent: "center" },
  avoidTxt:  { flex: 1, fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary, lineHeight: 16 },

  // Expert notes
  expertCard:    { width: 150, backgroundColor: colors.card, borderRadius: 16, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.primary + "33" },
  expertIconWrap:{ width: 30, height: 30, borderRadius: 9, backgroundColor: colors.primary + "18", borderWidth: 1, borderColor: colors.primary + "33", alignItems: "center", justifyContent: "center" },
  expertTitle:   { fontSize: 12, fontWeight: "800" as const, color: colors.primary, letterSpacing: -0.2 },
  expertNote:    { fontSize: 11, color: colors.textSecondary, lineHeight: 16 },

  resetBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 18, marginTop: 10 },
  resetTxt: { fontSize: 13, color: colors.textMuted, fontWeight: "600" as const },
});
