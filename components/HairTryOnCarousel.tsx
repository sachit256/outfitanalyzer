import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Image,
  Dimensions, TextInput, Alert, ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image as ExpoImage } from "expo-image";
import { router } from "expo-router";
import { ChevronLeft, ChevronRight, Download, Scissors, X } from "lucide-react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";
import colors from "@/constants/colors";
import StudioHeroLoader from "@/components/StudioHeroLoader";
import { ensureSaveToGalleryPermission } from "@/lib/mediaPermissions";
import {
  generateHairTryOn,
  getCachedHairResult,
  hairTryOnCacheKey,
  HAIR_TRYON_LOADER,
  type HairGender,
  type HairStyle,
  type HairTryOnResultCache,
} from "@/lib/hairTryOn";

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");

type Props = {
  referencePhoto: string;
  gender: HairGender;
  styles: HairStyle[];
  onGenderChange: (g: HairGender) => void;
};

export default function HairTryOnCarousel({
  referencePhoto,
  gender,
  styles,
  onGenderChange,
}: Props) {
  const insets = useSafeAreaInsets();
  const stripRef = useRef<ScrollView>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [cache, setCache] = useState<HairTryOnResultCache>({});
  const [loading, setLoading] = useState(false);
  const [customDesc, setCustomDesc] = useState("");
  const [customResult, setCustomResult] = useState<string | null>(null);
  const [showCustom, setShowCustom] = useState(false);
  const requestRef = useRef(0);
  const cacheRef = useRef(cache);
  cacheRef.current = cache;

  // Fit on one screen: header ~72, toolbar 40, dock ~108, padding
  const HERO_H = Math.max(
    200,
    SCREEN_H - insets.top - insets.bottom - 72 - 40 - (showCustom ? 152 : 118) - 24,
  );

  const activeStyle = styles[activeIndex];
  const activeResult = customResult ?? (activeStyle ? getCachedHairResult(cache, gender, activeStyle.id) : undefined);
  const displayUri = activeResult ?? referencePhoto;
  const isShowingResult = Boolean(activeResult);

  const runTryOn = useCallback(async (style: HairStyle, styleIndex: number) => {
    const key = hairTryOnCacheKey(gender, style.id);
    if (cacheRef.current[key]) {
      setCustomResult(null);
      return;
    }

    const reqId = ++requestRef.current;
    setLoading(true);
    setCustomResult(null);
    try {
      const uri = await generateHairTryOn(referencePhoto, style.desc, gender);
      if (reqId !== requestRef.current) return;
      setCache(prev => ({ ...prev, [key]: uri }));

      const next = styles[styleIndex + 1];
      if (next) {
        const nextKey = hairTryOnCacheKey(gender, next.id);
        if (!cacheRef.current[nextKey]) {
          void generateHairTryOn(referencePhoto, next.desc, gender).then(nextUri => {
            setCache(prev => (prev[nextKey] ? prev : { ...prev, [nextKey]: nextUri }));
          }).catch(() => {});
        }
      }
    } catch (err) {
      if (reqId !== requestRef.current) return;
      const msg = err instanceof Error ? err.message : "Generation failed";
      Alert.alert("Hair Try-On", msg.length > 120 ? "Generation failed — try again." : msg);
    } finally {
      if (reqId === requestRef.current) setLoading(false);
    }
  }, [gender, referencePhoto, styles]);

  useEffect(() => {
    if (!activeStyle || customResult) return;
    const key = hairTryOnCacheKey(gender, activeStyle.id);
    if (cacheRef.current[key]) return;
    void runTryOn(activeStyle, activeIndex);
  }, [activeStyle, activeIndex, gender, customResult, runTryOn]);

  const goToIndex = (index: number) => {
    const next = Math.max(0, Math.min(styles.length - 1, index));
    setActiveIndex(next);
    setCustomResult(null);
    stripRef.current?.scrollTo({ x: Math.max(0, next * 72 - SCREEN_W / 2 + 36), animated: true });
  };

  const clearCacheOnGender = (g: HairGender) => {
    requestRef.current++;
    setLoading(false);
    setCache({});
    setCustomResult(null);
    setActiveIndex(0);
    onGenderChange(g);
  };

  const runCustom = async () => {
    const desc = customDesc.trim();
    if (!desc) return;
    const reqId = ++requestRef.current;
    setLoading(true);
    setCustomResult(null);
    try {
      const uri = await generateHairTryOn(referencePhoto, desc, gender);
      if (reqId !== requestRef.current) return;
      setCustomResult(uri);
    } catch {
      if (reqId !== requestRef.current) return;
      Alert.alert("Hair Try-On", "Custom style failed — try again.");
    } finally {
      if (reqId === requestRef.current) setLoading(false);
    }
  };

  const saveResult = async () => {
    if (!activeResult) return;
    const ok = await ensureSaveToGalleryPermission();
    if (!ok) return;
    try {
      const dest = `${FileSystem.cacheDirectory}hair-${Date.now()}.jpg`;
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
    <View style={s.root}>
      {/* Compact toolbar: reference + gender */}
      <View style={s.toolbar}>
        <TouchableOpacity
          style={s.refRow}
          onPress={() => router.push("/(tabs)/profile" as never)}
          activeOpacity={0.8}
        >
          <ExpoImage source={{ uri: referencePhoto }} style={s.refThumb} contentFit="cover" />
          <Text style={s.refLabel}>Reference photo</Text>
        </TouchableOpacity>

        <View style={s.genderSeg}>
          {(["female", "male"] as const).map((g, i) => (
            <React.Fragment key={g}>
              {i > 0 && <Text style={s.genderSep}>·</Text>}
              <TouchableOpacity onPress={() => { if (gender !== g) clearCacheOnGender(g); }} hitSlop={8}>
                <Text style={[s.genderTxt, gender === g && s.genderTxtOn]}>
                  {g === "female" ? "Women" : "Men"}
                </Text>
              </TouchableOpacity>
            </React.Fragment>
          ))}
        </View>

        {activeResult ? (
          <TouchableOpacity style={s.saveIcon} onPress={saveResult} hitSlop={8}>
            <Download size={18} color={colors.primary} strokeWidth={2} />
          </TouchableOpacity>
        ) : <View style={s.saveIcon} />}
      </View>

      {/* Hero — swipe via side taps */}
      <View style={[s.hero, { height: HERO_H }]}>
        <Image source={{ uri: displayUri }} style={s.heroImg} resizeMode="contain" />

        <TouchableOpacity style={s.tapL} onPress={() => goToIndex(activeIndex - 1)} disabled={activeIndex === 0} />
        <TouchableOpacity style={s.tapR} onPress={() => goToIndex(activeIndex + 1)} disabled={activeIndex >= styles.length - 1} />

        <View style={s.heroCaption}>
          <Text style={s.heroStyleName} numberOfLines={1}>
            {customResult ? "Custom" : activeStyle?.label ?? ""}
          </Text>
          <Text style={s.heroCounter}>{activeIndex + 1}/{styles.length}</Text>
        </View>

        {isShowingResult && !loading && (
          <View style={s.refInset}>
            <ExpoImage source={{ uri: referencePhoto }} style={s.refInsetImg} contentFit="cover" />
            <Text style={s.refInsetTxt}>Before</Text>
          </View>
        )}

        {loading && (
          <StudioHeroLoader
            variant="hair"
            label={HAIR_TRYON_LOADER.label}
            steps={HAIR_TRYON_LOADER.steps}
          />
        )}
      </View>

      {/* Bottom dock — text tabs only, no pills */}
      <View style={s.dock}>
        <View style={s.navRow}>
          <TouchableOpacity
            onPress={() => goToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            style={activeIndex === 0 && s.navOff}
          >
            <ChevronLeft size={22} color={colors.textPrimary} strokeWidth={2} />
          </TouchableOpacity>

          <ScrollView
            ref={stripRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.stripContent}
            style={s.strip}
          >
            {styles.map((item, index) => {
              const active = index === activeIndex && !customResult;
              const ready = Boolean(getCachedHairResult(cache, gender, item.id));
              return (
                <TouchableOpacity
                  key={item.id}
                  style={s.tab}
                  onPress={() => goToIndex(index)}
                  activeOpacity={0.7}
                >
                  <Text style={[s.tabTxt, active && s.tabTxtOn, ready && !active && s.tabTxtReady]}>
                    {item.label}
                  </Text>
                  {active && <View style={s.tabLine} />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <TouchableOpacity
            onPress={() => goToIndex(activeIndex + 1)}
            disabled={activeIndex >= styles.length - 1}
            style={activeIndex >= styles.length - 1 && s.navOff}
          >
            <ChevronRight size={22} color={colors.textPrimary} strokeWidth={2} />
          </TouchableOpacity>
        </View>

        {showCustom ? (
          <View style={s.customPanel}>
            <View style={s.customPanelHead}>
              <Scissors size={14} color={colors.primary} strokeWidth={2} />
              <Text style={s.customPanelTitle}>Custom cut</Text>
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
                placeholder="e.g. textured fringe, mid fade…"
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
          </View>
        ) : (
          <TouchableOpacity
            style={s.customBtn}
            onPress={() => setShowCustom(true)}
            activeOpacity={0.8}
          >
            <View style={s.customBtnIcon}>
              <Scissors size={15} color={colors.primary} strokeWidth={2} />
            </View>
            <View style={s.customBtnText}>
              <Text style={s.customBtnTitle}>Custom cut</Text>
              <Text style={s.customBtnSub}>Describe any style — tap to type</Text>
            </View>
            <ChevronRight size={18} color={colors.primary} strokeWidth={2} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    height: 40,
    marginBottom: 8,
    gap: 10,
  },
  refRow: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  refThumb: { width: 32, height: 32, borderRadius: 8, backgroundColor: colors.surface },
  refLabel: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  genderSeg: { flexDirection: "row", alignItems: "center", gap: 8 },
  genderSep: { fontSize: 13, color: colors.separator },
  genderTxt: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
  genderTxtOn: { color: colors.primary, fontWeight: "800" },
  saveIcon: { width: 28, alignItems: "flex-end" },
  hero: {
    width: "100%",
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: "hidden",
  },
  heroImg: { width: "100%", height: "100%" },
  tapL: { position: "absolute", left: 0, top: 0, bottom: 0, width: "28%" },
  tapR: { position: "absolute", right: 0, top: 0, bottom: 0, width: "28%" },
  heroCaption: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "rgba(8,8,8,0.72)",
  },
  heroStyleName: { fontSize: 15, fontWeight: "800", color: colors.textPrimary, flex: 1 },
  heroCounter: { fontSize: 12, fontWeight: "700", color: colors.textMuted },
  refInset: {
    position: "absolute",
    top: 10,
    left: 10,
    alignItems: "center",
    gap: 3,
  },
  refInsetImg: { width: 44, height: 44, borderRadius: 8, borderWidth: 1.5, borderColor: colors.primary + "88" },
  refInsetTxt: { fontSize: 9, fontWeight: "700", color: colors.textMuted, letterSpacing: 0.5 },
  dock: { marginTop: 10 },
  navRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  navOff: { opacity: 0.25 },
  strip: { flex: 1 },
  stripContent: { alignItems: "center", paddingHorizontal: 4 },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: "center",
    minWidth: 56,
  },
  tabTxt: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
  tabTxtOn: { color: colors.primary, fontWeight: "800" },
  tabTxtReady: { color: colors.textSecondary },
  tabLine: {
    marginTop: 5,
    height: 2,
    width: "100%",
    backgroundColor: colors.primary,
    borderRadius: 1,
  },
  customBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.primary + "12",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary + "55",
  },
  customBtnIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.primary + "22",
    alignItems: "center",
    justifyContent: "center",
  },
  customBtnText: { flex: 1, gap: 1 },
  customBtnTitle: { fontSize: 14, fontWeight: "800", color: colors.textPrimary },
  customBtnSub: { fontSize: 11, color: colors.textMuted },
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
    height: 36,
    backgroundColor: colors.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 12,
    fontSize: 13,
    color: colors.textPrimary,
  },
  customGo: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  customGoOff: { opacity: 0.4 },
  customGoTxt: { fontSize: 13, fontWeight: "800", color: colors.bg },
});
