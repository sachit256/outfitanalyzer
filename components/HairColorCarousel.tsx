import React, { useCallback, useRef, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity,
  Dimensions, TextInput, Alert, ScrollView, KeyboardAvoidingView, Platform,
} from "react-native";
import { Image as ExpoImage } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ChevronLeft, ChevronRight, Download, Palette, Sparkles, X } from "lucide-react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";
import StudioHeroLoader from "@/components/StudioHeroLoader";
import {
  ButtonShimmer,
  FadeSlideIn,
  HeroSwap,
  PressScale,
  ResultShine,
  errorHaptic,
  selectionHaptic,
  successHaptic,
} from "@/components/StudioMotion";
import { ensureSaveToGalleryPermission } from "@/lib/mediaPermissions";
import {
  generateHairColor,
  getCachedHairColor,
  hairColorCacheKey,
  HAIR_COLOR_LOADER,
  type HairColor,
  type HairColorFamily,
  type HairColorResultCache,
} from "@/lib/hairColor";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const { width: SCREEN_W } = Dimensions.get("window");
const HERO_INNER_R = 12;
/** Fixed swatch cell width used to keep the active shade centred in the strip. */
const SWATCH_W = 64;

type Props = {
  referencePhoto: string;
  family: HairColorFamily;
  colorList: HairColor[];
  onFamilyChange: (f: HairColorFamily) => void;
  /** Return false to block a new AI generation. Cached results are unaffected. */
  onBeforeGenerate?: () => Promise<boolean>;
  /** Called after a successful AI generation (commit credits). */
  onGenerated?: () => void;
  /** Called when generation fails or is abandoned after credits were taken. */
  onGenerateFailed?: () => void;
};

export default function HairColorCarousel({
  referencePhoto,
  family,
  colorList,
  onFamilyChange,
  onBeforeGenerate,
  onGenerated,
  onGenerateFailed,
}: Props) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const stripRef = useRef<ScrollView>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [cache, setCache] = useState<HairColorResultCache>({});
  const [loading, setLoading] = useState(false);
  const [customDesc, setCustomDesc] = useState("");
  const [customResult, setCustomResult] = useState<string | null>(null);
  const [showCustom, setShowCustom] = useState(false);
  const requestRef = useRef(0);
  const directionRef = useRef<1 | -1>(1);
  const cacheRef = useRef(cache);
  cacheRef.current = cache;

  const activeColor = colorList[activeIndex];
  const cachedResult = activeColor ? getCachedHairColor(cache, family, activeColor.id) : undefined;
  const activeResult = customResult ?? cachedResult;
  const displayUri = activeResult ?? referencePhoto;
  const isShowingResult = Boolean(activeResult);
  const swapKey = `${family}:${customResult ? "custom" : activeIndex}`;

  const runTryOn = useCallback(async (color: HairColor) => {
    const key = hairColorCacheKey(family, color.id);
    if (cacheRef.current[key]) {
      setCustomResult(null);
      return;
    }
    if (onBeforeGenerate && !(await onBeforeGenerate())) return;

    const reqId = ++requestRef.current;
    setLoading(true);
    setCustomResult(null);
    interstitialAdService.beginGeneration();
    try {
      const uri = await generateHairColor(referencePhoto, color.desc);
      if (reqId !== requestRef.current) {
        onGenerateFailed?.();
        return;
      }
      setCache(prev => ({ ...prev, [key]: uri }));
      interstitialAdService.endGeneration();
      onGenerated?.();
      successHaptic();
    } catch (err) {
      if (reqId !== requestRef.current) return;
      onGenerateFailed?.();
      errorHaptic();
      const msg = err instanceof Error ? err.message : "Generation failed";
      Alert.alert("Hair Color", msg.length > 120 ? "Generation failed — try again." : msg);
    } finally {
      interstitialAdService.endGeneration();
      if (reqId === requestRef.current) setLoading(false);
    }
  }, [family, referencePhoto, onBeforeGenerate, onGenerated, onGenerateFailed]);

  const goToIndex = (index: number) => {
    const next = Math.max(0, Math.min(colorList.length - 1, index));
    if (next !== activeIndex) {
      directionRef.current = next > activeIndex ? 1 : -1;
      requestRef.current++;
      setLoading(false);
      selectionHaptic();
    }
    setActiveIndex(next);
    setCustomResult(null);
    stripRef.current?.scrollTo({ x: Math.max(0, next * SWATCH_W - SCREEN_W / 2 + SWATCH_W / 2), animated: true });
  };

  const clearCacheOnFamily = (f: HairColorFamily) => {
    requestRef.current++;
    setLoading(false);
    setCache({});
    setCustomResult(null);
    setActiveIndex(0);
    selectionHaptic();
    onFamilyChange(f);
  };

  const runCustom = async () => {
    const desc = customDesc.trim();
    if (!desc) return;
    if (onBeforeGenerate && !(await onBeforeGenerate())) return;
    const reqId = ++requestRef.current;
    setLoading(true);
    setCustomResult(null);
    interstitialAdService.beginGeneration();
    try {
      const uri = await generateHairColor(referencePhoto, desc);
      if (reqId !== requestRef.current) {
        onGenerateFailed?.();
        return;
      }
      setCustomResult(uri);
      interstitialAdService.endGeneration();
      onGenerated?.();
      successHaptic();
    } catch {
      if (reqId !== requestRef.current) return;
      onGenerateFailed?.();
      errorHaptic();
      Alert.alert("Hair Color", "Custom color failed — try again.");
    } finally {
      interstitialAdService.endGeneration();
      if (reqId === requestRef.current) setLoading(false);
    }
  };

  const saveResult = async () => {
    if (!activeResult) return;
    const ok = await ensureSaveToGalleryPermission();
    if (!ok) return;
    try {
      const dest = `${FileSystem.cacheDirectory}hair-color-${Date.now()}.jpg`;
      if (activeResult.startsWith("data:")) {
        await FileSystem.writeAsStringAsync(dest, activeResult.split(",")[1], {
          encoding: FileSystem.EncodingType.Base64,
        });
      } else {
        await FileSystem.downloadAsync(activeResult, dest);
      }
      await MediaLibrary.saveToLibraryAsync(dest);
      Alert.alert("Saved", "Look saved to your gallery.");
    } catch {
      Alert.alert("Save failed", "Could not save this image.");
    }
  };

  return (
    <KeyboardAvoidingView
      style={s.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
    >
      <View style={s.toolbar}>
        <TouchableOpacity
          style={s.refRow}
          onPress={() => router.push("/account" as never)}
          activeOpacity={0.8}
        >
          <ExpoImage source={{ uri: referencePhoto }} style={s.refThumb} contentFit="cover" />
          <Text style={s.refLabel}>Profile photo</Text>
        </TouchableOpacity>

        <View style={s.familySeg}>
          {(["natural", "fashion"] as const).map((f) => (
            <TouchableOpacity
              key={f}
              style={[s.segPill, family === f && s.segPillOn]}
              onPress={() => { if (family !== f) clearCacheOnFamily(f); }}
              hitSlop={6}
            >
              <Text style={[s.segTxt, family === f && s.segTxtOn]}>
                {f === "natural" ? "Natural" : "Fashion"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Hero — fills all free space; dock stays pinned below */}
      <View style={s.hero}>
        <HeroSwap swapKey={swapKey} direction={directionRef.current} style={s.heroImgClip}>
          {/* Blurred cover backdrop so the photo never sits on black bars */}
          <ExpoImage
            source={{ uri: displayUri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            blurRadius={38}
            transition={260}
          />
          <View style={s.heroBackdropDim} />
          <ExpoImage
            source={{ uri: displayUri }}
            style={s.heroImg}
            contentFit="contain"
            transition={260}
          />
        </HeroSwap>

        <ResultShine playKey={isShowingResult && !loading ? displayUri : null} />

        <TouchableOpacity style={s.tapL} onPress={() => goToIndex(activeIndex - 1)} disabled={activeIndex === 0} />
        <TouchableOpacity style={s.tapR} onPress={() => goToIndex(activeIndex + 1)} disabled={activeIndex >= colorList.length - 1} />

        <View style={s.heroCaptionWrap} pointerEvents="none">
          <LinearGradient
            colors={["transparent", "rgba(8,8,8,0.55)", "rgba(8,8,8,0.92)"]}
            style={StyleSheet.absoluteFill}
          />
          <FadeSlideIn key={swapKey} dy={8} style={s.heroCaption}>
            <View style={s.heroCaptionLeft}>
              {!customResult && activeColor ? (
                <View style={[s.swatchBadge, { backgroundColor: activeColor.swatch }]} />
              ) : null}
              <Text style={s.heroColorName} numberOfLines={1}>
                {customResult ? "Custom shade" : activeColor?.label ?? ""}
              </Text>
            </View>
            {isShowingResult && !loading ? (
              <View style={s.aiBadge}>
                <Sparkles size={10} color={colors.primary} strokeWidth={2.4} />
                <Text style={s.aiBadgeTxt}>AI LOOK</Text>
              </View>
            ) : (
              <Text style={s.heroCounter}>{activeIndex + 1}/{colorList.length}</Text>
            )}
          </FadeSlideIn>
        </View>

        {isShowingResult && !loading && (
          <FadeSlideIn key={activeResult} dy={-6} style={s.refInset}>
            <ExpoImage source={{ uri: referencePhoto }} style={s.refInsetImg} contentFit="cover" />
            <Text style={s.refInsetTxt}>BEFORE</Text>
          </FadeSlideIn>
        )}

        {loading && (
          <StudioHeroLoader
            variant="hairColor"
            label={HAIR_COLOR_LOADER.label}
            steps={HAIR_COLOR_LOADER.steps}
          />
        )}
      </View>

      {/* Bottom dock — circular shade picker + CTA. Strip hides while the
          custom keyboard is open so everything stays on-screen without scrolling. */}
      <View style={s.dock}>
        {!showCustom && (
        <View style={s.navRow}>
          <TouchableOpacity
            onPress={() => goToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            style={activeIndex === 0 && s.navOff}
            hitSlop={6}
          >
            <ChevronLeft size={20} color={colors.textPrimary} strokeWidth={2} />
          </TouchableOpacity>

          <ScrollView
            ref={stripRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.stripContent}
            style={s.strip}
          >
            {colorList.map((item, index) => {
              const active = index === activeIndex && !customResult;
              const ready = Boolean(getCachedHairColor(cache, family, item.id));
              return (
                <PressScale
                  key={item.id}
                  haptic
                  onPress={() => goToIndex(index)}
                  style={s.swatchCell}
                >
                  <View style={[s.swatchRing, active && s.swatchRingOn]}>
                    <View style={[s.swatchDot, { backgroundColor: item.swatch }]} />
                    {ready && !active && <View style={s.swatchReadyDot} />}
                  </View>
                  <Text
                    style={[s.swatchLbl, active && s.swatchLblOn, ready && !active && s.swatchLblReady]}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                </PressScale>
              );
            })}
          </ScrollView>

          <TouchableOpacity
            onPress={() => goToIndex(activeIndex + 1)}
            disabled={activeIndex >= colorList.length - 1}
            style={activeIndex >= colorList.length - 1 && s.navOff}
            hitSlop={6}
          >
            <ChevronRight size={20} color={colors.textPrimary} strokeWidth={2} />
          </TouchableOpacity>
        </View>
        )}

        {/* Fixed CTA slot — try on / generating / save, so the layout never jumps */}
        {!showCustom && (
          <View style={s.ctaSlot}>
            {loading ? (
              <View style={[s.tryBtn, s.tryBtnOff]}>
                <Text style={s.tryBtnTxt}>Coloring your hair…</Text>
              </View>
            ) : isShowingResult ? (
              <FadeSlideIn key={`save-${swapKey}`} dy={6}>
                <PressScale scaleTo={0.97} onPress={() => void saveResult()} style={s.saveBtn}>
                  <Download size={16} color={colors.primary} strokeWidth={2.2} />
                  <Text style={s.saveBtnTxt}>Save this look</Text>
                </PressScale>
              </FadeSlideIn>
            ) : activeColor ? (
              <FadeSlideIn key={`try-${swapKey}`} dy={6}>
                <PressScale
                  scaleTo={0.97}
                  onPress={() => void runTryOn(activeColor)}
                  style={s.tryBtn}
                >
                  <ButtonShimmer />
                  <Palette size={16} color={colors.onPrimary} strokeWidth={2.2} />
                  <Text style={s.tryBtnTxt}>Try on {activeColor.label}</Text>
                </PressScale>
              </FadeSlideIn>
            ) : null}
          </View>
        )}

        {showCustom ? (
          <FadeSlideIn dy={8} style={s.customPanel}>
            <View style={s.customPanelHead}>
              <Palette size={14} color={colors.primary} strokeWidth={2} />
              <Text style={s.customPanelTitle}>Custom shade</Text>
              <TouchableOpacity
                style={s.customClose}
                onPress={() => { setShowCustom(false); setCustomDesc(""); }}
                hitSlop={8}
              >
                <X size={16} color={colors.textMuted} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <View style={s.customRow}>
              <TextInput
                style={s.customInput}
                placeholder="e.g. strawberry blonde balayage…"
                placeholderTextColor={colors.textMuted}
                value={customDesc}
                onChangeText={setCustomDesc}
                autoFocus
                returnKeyType="go"
                onSubmitEditing={runCustom}
              />
              <TouchableOpacity
                style={[s.customGo, !customDesc.trim() && s.customGoOff]}
                onPress={runCustom}
                disabled={!customDesc.trim() || loading}
              >
                <Text style={s.customGoTxt}>Try</Text>
              </TouchableOpacity>
            </View>
          </FadeSlideIn>
        ) : (
          <TouchableOpacity style={s.customLink} onPress={() => setShowCustom(true)} activeOpacity={0.7}>
            <Palette size={13} color={colors.primary} strokeWidth={2} />
            <Text style={s.customLinkTxt}>Or describe a custom shade</Text>
            <ChevronRight size={14} color={colors.primary} strokeWidth={2} />
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  root: { flex: 1 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    height: 40,
    marginBottom: 8,
    marginTop: 6,
    gap: 10,
    flexShrink: 0,
  },
  refRow: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  refThumb: { width: 32, height: 32, borderRadius: 8, backgroundColor: colors.surface },
  refLabel: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  familySeg: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    padding: 3,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  segPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 7 },
  segPillOn: { backgroundColor: colors.primary + "22" },
  segTxt: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
  segTxtOn: { color: colors.primary, fontWeight: "800" },
  /**
   * flex: 1 with no minHeight — the hero absorbs ALL vertical compression
   * (small screens, open keyboard) so the dock below is never pushed
   * off-screen and the screen never needs to scroll.
   */
  hero: {
    flex: 1,
    width: "100%",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.card,
    overflow: "hidden",
    position: "relative",
  },
  heroImgClip: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: HERO_INNER_R,
    overflow: "hidden",
    backgroundColor: colors.imagePlaceholder,
    ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
  },
  heroBackdropDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(8,8,8,0.42)",
  },
  heroImg: {
    width: "100%",
    height: "100%",
  },
  tapL: { position: "absolute", left: 0, top: 0, bottom: 0, width: "28%" },
  tapR: { position: "absolute", right: 0, top: 0, bottom: 0, width: "28%" },
  heroCaptionWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 96,
    justifyContent: "flex-end",
    borderBottomLeftRadius: HERO_INNER_R,
    borderBottomRightRadius: HERO_INNER_R,
    overflow: "hidden",
  },
  heroCaption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  heroCaptionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    paddingRight: 10,
  },
  swatchBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#ffffff55",
  },
  heroColorName: { fontSize: 17, fontWeight: "800", color: colors.white, flex: 1 },
  heroCounter: { fontSize: 12, fontWeight: "700", color: "rgba(255,255,255,0.72)", marginBottom: 2 },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 9,
    backgroundColor: "rgba(8,8,8,0.55)",
    borderWidth: 1,
    borderColor: colors.primary + "66",
    marginBottom: 2,
  },
  aiBadgeTxt: { fontSize: 9, fontWeight: "800", color: colors.primary, letterSpacing: 1 },
  refInset: {
    position: "absolute",
    top: 12,
    left: 12,
    alignItems: "center",
    gap: 4,
  },
  refInsetImg: {
    width: 52,
    height: 52,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.35)",
  },
  refInsetTxt: {
    fontSize: 8,
    fontWeight: "800",
    color: "rgba(242,242,242,0.85)",
    letterSpacing: 1,
    backgroundColor: "rgba(8,8,8,0.6)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    overflow: "hidden",
  },
  dock: { flexShrink: 0, marginTop: 10, paddingBottom: 2 },
  navRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  navOff: { opacity: 0.25 },
  strip: { flex: 1 },
  stripContent: { alignItems: "flex-start", paddingHorizontal: 4, paddingVertical: 2 },
  swatchCell: {
    width: SWATCH_W,
    alignItems: "center",
    gap: 3,
  },
  swatchRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "transparent",
  },
  swatchRingOn: {
    borderColor: colors.primary,
  },
  swatchDot: {
    width: 27,
    height: 27,
    borderRadius: 13.5,
    borderWidth: 1,
    borderColor: "#ffffff2e",
  },
  swatchReadyDot: {
    position: "absolute",
    top: 1,
    right: 1,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    borderWidth: 1.5,
    borderColor: colors.bg,
  },
  swatchLbl: {
    fontSize: 10,
    fontWeight: "600",
    color: colors.textMuted,
    maxWidth: SWATCH_W - 4,
  },
  swatchLblOn: { color: colors.primary, fontWeight: "800" },
  swatchLblReady: { color: colors.textSecondary },
  ctaSlot: { marginTop: 8, minHeight: 46, justifyContent: "center" },
  tryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.primary,
    overflow: "hidden",
  },
  tryBtnOff: { opacity: 0.45 },
  tryBtnTxt: { fontSize: 14, fontWeight: "800", color: colors.onPrimary },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.primary + "14",
    borderWidth: 1,
    borderColor: colors.primary + "66",
  },
  saveBtnTxt: { fontSize: 14, fontWeight: "800", color: colors.primary },
  customLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 4,
    paddingVertical: 6,
  },
  customLinkTxt: { fontSize: 12.5, fontWeight: "700", color: colors.primary },
  customPanel: {
    marginTop: 8,
    padding: 10,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary + "44",
    gap: 8,
  },
  customPanelHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  customPanelTitle: { flex: 1, fontSize: 13, fontWeight: "700", color: colors.primary },
  customClose: { padding: 2 },
  customRow: { flexDirection: "row", gap: 8 },
  customInput: {
    flex: 1,
    height: 38,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 12,
    fontSize: 13,
    color: colors.textPrimary,
  },
  customGo: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  customGoOff: { opacity: 0.4 },
  customGoTxt: { fontSize: 13, fontWeight: "800", color: colors.onPrimary },
});
}