import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Platform,
  Alert,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system/legacy";
import { useMutation } from "@tanstack/react-query";
import {
  Camera,
  Crown,
  Download,
  ExternalLink,
  Image as ImageIcon,
  RotateCcw,
  ScanSearch,
  ShieldCheck,
  Shirt,
  Sparkles,
  User,
} from "lucide-react-native";
import ScreenHeader from "@/components/ScreenHeader";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import ReferencePhotoGuide from "@/components/ReferencePhotoGuide";
import MagicalLoader from "@/components/MagicalLoader";
import { useProfile } from "@/context/ProfileContext";
import { useAiCredits } from "@/context/CreditsContext";
import {
  ensureCameraPermission,
  ensureMediaLibraryPermission,
  ensureSaveToGalleryPermission,
} from "@/lib/mediaPermissions";
import { uriToDataUrl } from "@/lib/imageBase64";
import { stripRorkWatermark } from "@/lib/rorkWatermark";
import { RETAILERS, googleShoppingUrl } from "@/lib/retailers";
import { useMaybeShowInterstitial } from "@/lib/ads/useMaybeShowInterstitial";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";
import {
  analyzeScanLook,
  analyzeScanLookTryOnResult,
  generateScanLookTryOn,
  shouldShowShopping,
  type ScanLook,
  type ScanTryOnFeedback,
  type ShopItem,
} from "@/lib/styleLookScan";

const LOADER_MESSAGES = [
  "Scanning the look…",
  "Checking if the outfit is visible enough…",
  "Pinning silhouette and coverage…",
  "Transferring the look to your photo…",
  "Polishing the final try-on…",
];

function shortPriceLabel(range: string): string {
  return range.split(":")[0]?.trim() || range;
}

function priceColor(range: string, colors: AppColors): string {
  const lo = range.toLowerCase();
  if (lo.includes("budget")) return colors.success;
  if (lo.includes("premium") || lo.includes("designer")) return colors.primary;
  return colors.warning;
}

function colorFromName(c: string, colors: AppColors): string {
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
  if (lo.includes("yellow") || lo.includes("gold")) return "#d4af37";
  return colors.primary;
}

function ShopPanel({ items }: { items: ShopItem[] }) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <View style={s.shopWrap}>
      <View style={s.shopHeader}>
        <Shirt size={13} color={colors.primary} strokeWidth={2} />
        <Text style={s.shopHeaderTxt}>SHOP THE LOOK</Text>
        <View style={s.shopCount}><Text style={s.shopCountTxt}>{items.length}</Text></View>
      </View>
      {items.map((item, idx) => {
        const expanded = open === idx;
        const pColor = priceColor(item.price_range, colors);
        return (
          <View key={`${item.name}-${idx}`} style={[s.shopRow, idx < items.length - 1 && s.shopRowBorder]}>
            <TouchableOpacity style={s.shopRowMain} onPress={() => setOpen(expanded ? null : idx)} activeOpacity={0.8}>
              <View style={s.shopNum}><Text style={s.shopNumTxt}>{idx + 1}</Text></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.shopName} numberOfLines={1}>{item.name}</Text>
                <View style={s.shopMeta}>
                  <View style={[s.shopColorDot, { backgroundColor: colorFromName(item.color, colors) }]} />
                  <Text style={s.shopMetaTxt}>{item.color}</Text>
                  <Text style={s.shopMetaDot}>·</Text>
                  <Text style={[s.shopPriceTxt, { color: pColor }]}>{shortPriceLabel(item.price_range)}</Text>
                </View>
              </View>
              <Text style={s.shopChevron}>{expanded ? "−" : "+"}</Text>
            </TouchableOpacity>
            {expanded ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.storeRow}>
                {RETAILERS.map((r) => (
                  <TouchableOpacity
                    key={r.name}
                    style={s.storePill}
                    onPress={() => Linking.openURL(r.url(item.search_query))}
                    activeOpacity={0.8}
                  >
                    <Text style={s.storeTxt}>{r.name}</Text>
                    <ExternalLink size={9} color={colors.textMuted} strokeWidth={2} />
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={[s.storePill, s.storePillPrimary]}
                  onPress={() => Linking.openURL(googleShoppingUrl(item.search_query))}
                  activeOpacity={0.8}
                >
                  <Text style={[s.storeTxt, { color: colors.primary }]}>All Stores</Text>
                  <ExternalLink size={9} color={colors.primary} strokeWidth={2} />
                </TouchableOpacity>
              </ScrollView>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

export default function ScanLookScreen() {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const { profilePhoto } = useProfile();
  const [scanUri, setScanUri] = useState<string | null>(null);
  const [scanBase64, setScanBase64] = useState<string | null>(null);
  const [look, setLook] = useState<ScanLook | null>(null);
  const [resultUri, setResultUri] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<ScanTryOnFeedback | null>(null);
  const [showAfter, setShowAfter] = useState(true);
  const [showPaywall, setShowPaywall] = useState(false);
  const [sourceKind, setSourceKind] = useState<"camera" | "gallery" | null>(null);
  const {
    balance,
    unlimited,
    ensureCreditsForGeneration,
    commitGenerationCredit,
    refundGenerationCredit,
  } = useAiCredits();
  const maybeShowInterstitial = useMaybeShowInterstitial();

  const analyzeMutation = useMutation({
    mutationFn: async ({ uri, base64Raw }: { uri: string; base64Raw?: string | null }) => {
      interstitialAdService.beginGeneration();
      const base64 = base64Raw ? `data:image/jpeg;base64,${base64Raw}` : await uriToDataUrl(uri);
      const analyzed = await analyzeScanLook(base64);
      return { base64, analyzed };
    },
    onSuccess: ({ base64, analyzed }) => {
      setScanBase64(base64);
      setLook(analyzed);
      setResultUri(null);
      setFeedback(null);
    },
    onSettled: () => {
      interstitialAdService.endGeneration();
    },
  });

  const tryOnMutation = useMutation({
    mutationFn: async () => {
      interstitialAdService.beginGeneration();
      const generated = await generateScanLookTryOn(look!, scanBase64!, await uriToDataUrl(profilePhoto!));
      const resultBase64 = await uriToDataUrl(generated.imageUri);
      const checked = await analyzeScanLookTryOnResult(look!, scanBase64!, resultBase64, generated.usedFallback);
      return { imageUri: generated.imageUri, checked };
    },
    onSuccess: ({ imageUri, checked }) => {
      setResultUri(imageUri);
      setFeedback(checked);
      setShowAfter(true);
      interstitialAdService.endGeneration();
      commitGenerationCredit();
      void maybeShowInterstitial("scan_look_try_on");
    },
    onError: () => {
      void refundGenerationCredit();
    },
    onSettled: () => {
      interstitialAdService.endGeneration();
    },
  });

  const pickSource = async (useCamera: boolean) => {
    const ok = useCamera ? await ensureCameraPermission() : await ensureMediaLibraryPermission();
    if (!ok) return;
    try {
      const picked = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.85, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.85, base64: true });
      if (!picked.canceled) {
        const asset = picked.assets[0];
        setSourceKind(useCamera ? "camera" : "gallery");
        setScanUri(asset.uri);
        setLook(null);
        setResultUri(null);
        setFeedback(null);
        analyzeMutation.mutate({ uri: asset.uri, base64Raw: asset.base64 });
      }
    } catch {
      Alert.alert("Could not open picker", "Please try again.");
    }
  };

  const runTryOn = async () => {
    if (!profilePhoto || !look || !scanBase64) return;
    if (!look.quality.usable) {
      Alert.alert("Retake this look", look.quality.reason || "The source image is not clear enough for a clean try-on.");
      return;
    }
    if (!(await ensureCreditsForGeneration())) return;
    tryOnMutation.mutate();
  };

  const handleReset = () => {
    setScanUri(null);
    setScanBase64(null);
    setLook(null);
    setResultUri(null);
    setFeedback(null);
    setShowAfter(true);
    analyzeMutation.reset();
    tryOnMutation.reset();
  };

  const handleDownload = async () => {
    if (!resultUri) return;
    try {
      const cleanUri = await stripRorkWatermark(resultUri);
      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.href = cleanUri;
        link.download = `scan_look_${Date.now()}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return;
      }
      if (!(await ensureSaveToGalleryPermission())) return;
      let fileUri = cleanUri;
      if (cleanUri.startsWith("data:")) {
        fileUri = `${FileSystem.cacheDirectory}scan_look_${Date.now()}.jpg`;
        await FileSystem.writeAsStringAsync(fileUri, cleanUri.split(",")[1], {
          encoding: FileSystem.EncodingType.Base64,
        });
      } else if (!cleanUri.startsWith("file:")) {
        fileUri = `${FileSystem.cacheDirectory}scan_look_${Date.now()}.jpg`;
        const dl = await FileSystem.downloadAsync(cleanUri, fileUri);
        fileUri = dl.uri;
      }
      await MediaLibrary.saveToLibraryAsync(fileUri);
      Alert.alert("Saved!", "AI look saved to your photo library.");
    } catch {
      Alert.alert("Could not save", "Please try again.");
    }
  };

  if (!profilePhoto) {
    return (
      <SafeAreaView style={s.container} edges={["bottom"]}>
        <ScreenHeader kicker="STUDIO" title="Scan a Look" subtitle="Capture a style anywhere" dense />
        <View style={s.guideWrap}>
          <ReferencePhotoGuide feature="Scan a Look" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      <ScreenHeader
        kicker="STUDIO"
        title="Scan a Look"
        subtitle="Capture, analyze, try it on"
        dense
        rightContent={scanUri ? (
          <TouchableOpacity style={s.resetBtn} onPress={handleReset} activeOpacity={0.8}>
            <RotateCcw size={15} color={colors.primary} strokeWidth={2} />
          </TouchableOpacity>
        ) : null}
      />

      {!unlimited ? (
        <View style={s.creditBanner}>
          <Sparkles size={13} color={colors.primary} strokeWidth={2} />
          <Text style={s.creditBannerTxt}>
            {balance} AI credit{balance === 1 ? "" : "s"} left · try-on uses 1
          </Text>
          <TouchableOpacity onPress={() => setShowPaywall(true)} hitSlop={8}>
            <Crown size={13} color={colors.primary} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {!scanUri ? (
          <>
            <View style={s.heroCard}>
              <View style={s.heroIcon}><ScanSearch size={34} color={colors.primary} strokeWidth={1.7} /></View>
              <Text style={s.heroTitle}>Scan any look you like</Text>
              <Text style={s.heroSub}>
                Capture a mannequin, a celebrity screenshot, or any outfit photo. We’ll transfer the visible style onto your Profile photo.
              </Text>
            </View>

            <View style={s.tilesRow}>
              <TouchableOpacity style={s.cameraTile} onPress={() => void pickSource(true)} activeOpacity={0.9}>
                <View style={s.cameraIcon}><Camera size={28} color={colors.black} strokeWidth={1.8} /></View>
                <Text style={s.cameraTitle}>Scan with Camera</Text>
                <Text style={s.cameraSub}>Freeze one clean frame</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.galleryTile} onPress={() => void pickSource(false)} activeOpacity={0.9}>
                <View style={s.galleryIcon}><ImageIcon size={26} color={colors.primary} strokeWidth={1.8} /></View>
                <Text style={s.galleryTitle}>Import Photo</Text>
                <Text style={s.gallerySub}>Use screenshots or saved looks</Text>
              </TouchableOpacity>
            </View>

            <View style={s.howCard}>
              <Text style={s.howTitle}>BEST RESULTS</Text>
              {[
                "Use a full outfit shot with clear lighting",
                "Front or 3/4 pose works best",
                "Avoid motion blur and crowded backgrounds",
                "Transparent fabrics and hidden hems may vary",
              ].map((tip) => (
                <View key={tip} style={s.tipRow}>
                  <View style={s.tipDot} />
                  <Text style={s.tipTxt}>{tip}</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <>
            <View style={s.sourceCard}>
              <Image source={{ uri: scanUri }} style={s.sourceImage} resizeMode="contain" />
              {sourceKind ? <View style={s.sourceBadge}><Text style={s.sourceBadgeTxt}>{sourceKind === "camera" ? "Camera scan" : "Imported look"}</Text></View> : null}
            </View>

            {look ? (
              <>
                <View style={s.summaryCard}>
                  <View style={s.summaryTop}>
                    <View>
                      <Text style={s.summaryKicker}>SCANNED LOOK</Text>
                      <Text style={s.summaryTitle}>{look.look_name}</Text>
                    </View>
                    <View style={[
                      s.qualityPill,
                      look.quality.usable
                        ? { backgroundColor: colors.success + "18", borderColor: colors.success + "44" }
                        : { backgroundColor: colors.accent + "18", borderColor: colors.accent + "44" },
                    ]}>
                      <Text style={[
                        s.qualityPillTxt,
                        { color: look.quality.usable ? colors.success : colors.accent },
                      ]}>
                        {look.quality.usable ? `${look.quality.visibility_score}/10 ready` : "Retake"}
                      </Text>
                    </View>
                  </View>
                  <Text style={s.summaryVibe}>{look.vibe}</Text>
                  <Text style={s.summaryBody}>{look.silhouette_summary}</Text>
                  <View style={s.qualityRow}>
                    <ShieldCheck size={13} color={colors.primary} strokeWidth={2} />
                    <Text style={s.qualityTxt}>
                      {look.quality.reason} · {look.quality.pose.replace("_", "/")} pose · occlusion {look.quality.occlusion_risk}
                    </Text>
                  </View>
                </View>

                {!resultUri ? (
                  <TouchableOpacity
                    style={[s.tryBtn, !look.quality.usable && { opacity: 0.55 }]}
                    onPress={() => void runTryOn()}
                    activeOpacity={0.85}
                    disabled={!look.quality.usable}
                  >
                    <Shirt size={16} color={colors.black} strokeWidth={2} />
                    <Text style={s.tryBtnTxt}>Try This Look On Me</Text>
                  </TouchableOpacity>
                ) : null}
              </>
            ) : null}

            {resultUri && feedback ? (
              <>
                <View style={s.compareCard}>
                  <View style={s.compareRow}>
                    <View style={s.compareSlot}>
                      <Image source={{ uri: scanUri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
                      <View style={s.compareLabel}><Text style={s.compareLabelTxt}>Source</Text></View>
                    </View>
                    <View style={s.compareDivider}>
                      <View style={s.compareDividerLine} />
                      <View style={s.compareDividerBadge}><Text style={s.compareDividerBadgeTxt}>→</Text></View>
                      <View style={s.compareDividerLine} />
                    </View>
                    <TouchableOpacity style={s.compareSlot} onPress={() => setShowAfter((p) => !p)} activeOpacity={0.85}>
                      <Image source={{ uri: showAfter ? resultUri : profilePhoto }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
                      <View style={[s.compareLabel, showAfter && s.compareLabelActive]}>
                        <Text style={[s.compareLabelTxt, showAfter && { color: colors.black }]}>{showAfter ? "AI Look" : "Original"}</Text>
                      </View>
                      <TouchableOpacity style={s.downloadBtn} onPress={handleDownload} activeOpacity={0.8}>
                        <Download size={13} color={colors.white} strokeWidth={2} />
                      </TouchableOpacity>
                    </TouchableOpacity>
                  </View>
                  <View style={s.actionRow}>
                    <TouchableOpacity style={s.regenBtn} onPress={() => void runTryOn()} activeOpacity={0.85}>
                      <RotateCcw size={13} color={colors.textSecondary} strokeWidth={2} />
                      <Text style={s.regenTxt}>Regenerate</Text>
                    </TouchableOpacity>
                    <View style={s.faceBadge}>
                      <User size={10} color={colors.primary} strokeWidth={2} />
                      <Text style={s.faceBadgeTxt}>Face preserved</Text>
                    </View>
                  </View>
                </View>

                <View style={s.feedbackCard}>
                  <View style={s.feedbackTop}>
                    <Text style={s.feedbackKicker}>MATCH CONFIDENCE</Text>
                    <View style={s.matchPill}>
                      <Text style={s.matchPillTxt}>{feedback.match_label}</Text>
                    </View>
                  </View>
                  <Text style={s.feedbackVerdict}>{feedback.verdict}</Text>
                  <View style={s.feedbackGrid}>
                    <View style={s.feedbackCol}>
                      <Text style={s.feedbackColTitle}>What matched</Text>
                      {feedback.what_matched.map((item) => (
                        <View key={item} style={s.feedbackBulletRow}>
                          <View style={[s.feedbackBullet, { backgroundColor: colors.success }]} />
                          <Text style={s.feedbackBulletTxt}>{item}</Text>
                        </View>
                      ))}
                    </View>
                    <View style={s.feedbackCol}>
                      <Text style={s.feedbackColTitle}>May differ</Text>
                      {feedback.what_may_differ.map((item) => (
                        <View key={item} style={s.feedbackBulletRow}>
                          <View style={[s.feedbackBullet, { backgroundColor: colors.warning }]} />
                          <Text style={s.feedbackBulletTxt}>{item}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>
              </>
            ) : null}

            {look && shouldShowShopping(look) ? <ShopPanel items={look.items} /> : null}

            {look && !shouldShowShopping(look) ? (
              <View style={s.noteCard}>
                <Text style={s.noteTitle}>Shopping hidden for this source</Text>
                <Text style={s.noteTxt}>
                  The scanned look is usable for try-on, but not clean enough yet for reliable item-by-item shopping links.
                </Text>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <PremiumPaywallModal
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onSuccess={() => setShowPaywall(false)}
      />

      <MagicalLoader
        messages={LOADER_MESSAGES}
        fullScreen
        visible={analyzeMutation.isPending || tryOnMutation.isPending}
      />
    </SafeAreaView>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  guideWrap: { flex: 1, paddingHorizontal: 16 },
  resetBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  creditBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 5,
    marginHorizontal: 16,
    marginBottom: 6,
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
  scroll: { padding: 16, paddingBottom: 48, gap: 16 },
  heroCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 18,
    alignItems: "center",
    gap: 10,
  },
  heroIcon: {
    width: 70,
    height: 70,
    borderRadius: 22,
    backgroundColor: colors.primary + "14",
    borderWidth: 1,
    borderColor: colors.primary + "33",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center" },
  heroSub: { fontSize: 13, color: colors.textSecondary, lineHeight: 20, textAlign: "center" },
  tilesRow: { flexDirection: "row", gap: 12 },
  cameraTile: {
    flex: 1.3,
    backgroundColor: colors.primary,
    borderRadius: 22,
    padding: 18,
    minHeight: 154,
    justifyContent: "flex-end",
    gap: 5,
  },
  cameraIcon: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  cameraTitle: { fontSize: 17, fontWeight: "800" as const, color: colors.black },
  cameraSub: { fontSize: 11, color: colors.overlayScrim },
  galleryTile: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 18,
    minHeight: 154,
    justifyContent: "flex-end",
    gap: 5,
    borderWidth: 1.5,
    borderColor: colors.primary + "44",
  },
  galleryIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary + "15",
    borderWidth: 1,
    borderColor: colors.primary + "30",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  galleryTitle: { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary },
  gallerySub: { fontSize: 11, color: colors.textMuted },
  howCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 16,
    gap: 10,
  },
  howTitle: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1.6 },
  tipRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  tipDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 7 },
  tipTxt: { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  sourceCard: {
    backgroundColor: colors.imagePlaceholder,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: "hidden",
    aspectRatio: 3 / 4,
    position: "relative",
  },
  sourceImage: { width: "100%", height: "100%" },
  sourceBadge: {
    position: "absolute",
    right: 12,
    top: 12,
    backgroundColor: "rgba(0,0,0,0.7)",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  sourceBadgeTxt: { fontSize: 10, fontWeight: "700" as const, color: colors.textSecondary },
  summaryCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 16,
    gap: 8,
  },
  summaryTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  summaryKicker: { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1.5 },
  summaryTitle: { fontSize: 18, fontWeight: "800" as const, color: colors.textPrimary, marginTop: 2 },
  summaryVibe: { fontSize: 12, fontWeight: "700" as const, color: colors.primary },
  summaryBody: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  qualityPill: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  qualityPillTxt: { fontSize: 11, fontWeight: "800" as const },
  qualityRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 2 },
  qualityTxt: { flex: 1, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  tryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
  },
  tryBtnTxt: { fontSize: 14, fontWeight: "800" as const, color: colors.black },
  compareCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.primary + "44",
    overflow: "hidden",
  },
  compareRow: { flexDirection: "row", height: 320, position: "relative" },
  compareSlot: { flex: 1, position: "relative", overflow: "hidden", backgroundColor: "#111" },
  compareDivider: {
    width: 36,
    backgroundColor: colors.tabBar,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.primary + "55",
    alignItems: "center",
    justifyContent: "center",
  },
  compareDividerLine: { flex: 1, width: 2, backgroundColor: colors.primary + "CC" },
  compareDividerBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    marginVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  compareDividerBadgeTxt: { fontSize: 16, fontWeight: "800" as const, color: colors.primary },
  compareLabel: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.72)",
    paddingVertical: 7,
  },
  compareLabelActive: { backgroundColor: colors.primary + "CC" },
  compareLabelTxt: { fontSize: 11, fontWeight: "700" as const, color: colors.textSecondary },
  downloadBtn: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.72)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.separator,
  },
  regenBtn: { flexDirection: "row", alignItems: "center", gap: 6 },
  regenTxt: { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary },
  faceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.primary + "18",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primary + "40",
  },
  faceBadgeTxt: { fontSize: 10, fontWeight: "700" as const, color: colors.primary },
  feedbackCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 16,
    gap: 10,
  },
  feedbackTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  feedbackKicker: { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1.5 },
  matchPill: {
    backgroundColor: colors.success + "18",
    borderWidth: 1,
    borderColor: colors.success + "44",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  matchPillTxt: { fontSize: 11, fontWeight: "800" as const, color: colors.success },
  feedbackVerdict: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  feedbackGrid: { gap: 10 },
  feedbackCol: { gap: 6 },
  feedbackColTitle: { fontSize: 11, fontWeight: "800" as const, color: colors.textPrimary },
  feedbackBulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 9 },
  feedbackBullet: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  feedbackBulletTxt: { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  shopWrap: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.primary + "44",
    overflow: "hidden",
  },
  shopHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
  },
  shopHeaderTxt: { flex: 1, fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  shopCount: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 7,
    backgroundColor: colors.primary + "22",
    borderWidth: 1,
    borderColor: colors.primary + "55",
    alignItems: "center",
    justifyContent: "center",
  },
  shopCountTxt: { fontSize: 11, fontWeight: "800" as const, color: colors.primary },
  shopRow: {},
  shopRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.separator },
  shopRowMain: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  shopNum: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: colors.primary + "18",
    borderWidth: 1,
    borderColor: colors.primary + "40",
    alignItems: "center",
    justifyContent: "center",
  },
  shopNumTxt: { fontSize: 12, fontWeight: "800" as const, color: colors.primary },
  shopName: { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
  shopMeta: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 3 },
  shopColorDot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  shopMetaTxt: { fontSize: 11, color: colors.textMuted, textTransform: "capitalize" as const },
  shopMetaDot: { fontSize: 11, color: colors.textMuted, opacity: 0.5 },
  shopPriceTxt: { fontSize: 11, fontWeight: "700" as const },
  shopChevron: { fontSize: 18, color: colors.textMuted, paddingHorizontal: 4 },
  storeRow: { gap: 8, paddingLeft: 52, paddingRight: 14, paddingBottom: 12 },
  storePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  storePillPrimary: { borderColor: colors.primary + "55", backgroundColor: colors.primary + "15" },
  storeTxt: { fontSize: 12, fontWeight: "700" as const, color: colors.textSecondary },
  noteCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    gap: 6,
  },
  noteTitle: { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary },
  noteTxt: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
});
}
