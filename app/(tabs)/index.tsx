import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, SafeAreaView,
  Animated, StatusBar, Platform, Image, ScrollView,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import { Camera, Image as ImageIcon, Shirt, Clock, Star, TrendingUp, User } from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";
import { generateObject } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import OutfitAnalysisLoader from "@/components/OutfitAnalysisLoader";
import ActionBar from "@/components/ActionBar";
import ProfileAvatar from "@/components/ProfileAvatar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import colors from "@/constants/colors";
import { loadStylePreferences, buildPrefsPromptSnippet, StylePreferences, DEFAULT_PREFS } from "@/lib/stylePreferences";
import { useProfile } from "@/context/ProfileContext";
import { ensureCameraPermission, ensureMediaLibraryPermission } from "@/lib/mediaPermissions";
import { saveAnalysisToCloud } from "@/supabase";
import { appendStyleDnaEntry } from "@/lib/styleDna";
import { useMaybeShowInterstitial } from "@/lib/ads/useMaybeShowInterstitial";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";

const ND = Platform.OS !== "web";

const analysisSchema = z.object({
  overall_rating: z.number().min(1).max(10),
  style_category: z.string(),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  color_analysis: z.string(),
  fit_analysis: z.string(),
  hairstyle_suggestions: z.object({
    current_assessment: z.string(),
    suggestions: z.array(z.string()),
  }),
  alternative_looks: z.array(z.object({ title: z.string(), description: z.string(), items: z.array(z.string()) })),
  style_enhancements: z.array(z.object({
    title: z.string(), description: z.string(), items: z.array(z.string()),
    shopping_items: z.array(z.object({ name: z.string(), type: z.string(), search_query: z.string() })),
  })),
});

const STATS = [
  { icon: Star,       value: "10/10",   label: "Style Score"  },
  { icon: Clock,      value: "Instant", label: "Analysis"     },
  { icon: TrendingUp, value: "2025",    label: "Trend-Ready"  },
];

export default function AnalyzeTab() {
  const router = useRouter();
  const { action } = useLocalSearchParams<{ action?: string }>();
  const actionHandled = useRef(false);
  const maybeShowInterstitial = useMaybeShowInterstitial();

  const { avatarPhoto, referencePhoto, initials: profileInitials } = useProfile();
  const headerAvatarUri = avatarPhoto ?? referencePhoto;
  const prefsRef = React.useRef<StylePreferences>({ ...DEFAULT_PREFS });

  useFocusEffect(useCallback(() => {
    loadStylePreferences().then((p) => { prefsRef.current = p; });
  }, []));

  const badgeFade  = useRef(new Animated.Value(0)).current;
  const badgeY     = useRef(new Animated.Value(18)).current;
  const logoFade   = useRef(new Animated.Value(0)).current;
  const logoY      = useRef(new Animated.Value(24)).current;
  const tagsFade   = useRef(new Animated.Value(0)).current;
  const tagsY      = useRef(new Animated.Value(20)).current;
  const actionFade = useRef(new Animated.Value(0)).current;
  const actionY    = useRef(new Animated.Value(28)).current;
  const floatAnim  = useRef(new Animated.Value(0)).current;
  const breathAnim = useRef(new Animated.Value(0)).current;
  const shimmer    = useRef(new Animated.Value(0)).current;
  const pulseScale = useRef(new Animated.Value(1)).current;
  const pulseOp    = useRef(new Animated.Value(0.7)).current;
  const orb1X      = useRef(new Animated.Value(0)).current;
  const orb1Y      = useRef(new Animated.Value(0)).current;
  const orb2X      = useRef(new Animated.Value(0)).current;
  const orb2Y      = useRef(new Animated.Value(0)).current;
  const camScale   = useRef(new Animated.Value(1)).current;
  const galScale   = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const stagger = (fade: Animated.Value, y: Animated.Value, delay: number) =>
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 700, delay, useNativeDriver: ND }),
        Animated.timing(y,    { toValue: 0, duration: 600, delay, useNativeDriver: ND }),
      ]);

    Animated.sequence([
      stagger(badgeFade, badgeY,   100),
      stagger(logoFade,  logoY,    0),
      stagger(tagsFade,  tagsY,    0),
      stagger(actionFade,actionY,  0),
    ]).start();

    Animated.loop(Animated.sequence([
      Animated.timing(floatAnim,  { toValue: 1, duration: 3000, useNativeDriver: ND }),
      Animated.timing(floatAnim,  { toValue: 0, duration: 3000, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(breathAnim, { toValue: 1, duration: 2400, useNativeDriver: ND }),
      Animated.timing(breathAnim, { toValue: 0, duration: 2400, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(shimmer,    { toValue: 1, duration: 1800, useNativeDriver: ND }),
      Animated.timing(shimmer,    { toValue: 0, duration: 1800, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.parallel([
        Animated.timing(pulseScale, { toValue: 1.55, duration: 1600, useNativeDriver: ND }),
        Animated.timing(pulseOp,    { toValue: 0,    duration: 1600, useNativeDriver: ND }),
      ]),
      Animated.parallel([
        Animated.timing(pulseScale, { toValue: 1,   duration: 0, useNativeDriver: ND }),
        Animated.timing(pulseOp,    { toValue: 0.6, duration: 0, useNativeDriver: ND }),
      ]),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(orb1X, { toValue: 30,  duration: 6000, useNativeDriver: ND }),
      Animated.timing(orb1X, { toValue: -20, duration: 5000, useNativeDriver: ND }),
      Animated.timing(orb1X, { toValue: 0,   duration: 5000, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(orb1Y, { toValue: 20,  duration: 7000, useNativeDriver: ND }),
      Animated.timing(orb1Y, { toValue: -15, duration: 6000, useNativeDriver: ND }),
      Animated.timing(orb1Y, { toValue: 0,   duration: 5000, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(orb2X, { toValue: -25, duration: 8000, useNativeDriver: ND }),
      Animated.timing(orb2X, { toValue: 15,  duration: 7000, useNativeDriver: ND }),
      Animated.timing(orb2X, { toValue: 0,   duration: 6000, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(orb2Y, { toValue: -30, duration: 7000, useNativeDriver: ND }),
      Animated.timing(orb2Y, { toValue: 20,  duration: 6000, useNativeDriver: ND }),
      Animated.timing(orb2Y, { toValue: 0,   duration: 7000, useNativeDriver: ND }),
    ])).start();
  }, []);

  const toBase64 = (uri: string): Promise<string> => {
    if (uri.startsWith("data:")) return Promise.resolve(uri);
    if (Platform.OS === "web") {
      return new Promise((resolve, reject) => {
        const img = new (window as any).Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          (canvas.getContext("2d") as CanvasRenderingContext2D).drawImage(img, 0, 0);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.onerror = reject;
        img.src = uri;
      });
    }
    return new Promise((resolve, reject) => {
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
  };

  const analysisMutation = useMutation({
    mutationFn: async ({ uri, base64Raw }: { uri: string; base64Raw?: string | null }) => {
      interstitialAdService.beginGeneration();
      const base64 = base64Raw
        ? `data:image/jpeg;base64,${base64Raw}`
        : await toBase64(uri);
      const prefsSnippet = buildPrefsPromptSnippet(prefsRef.current);
      const analysis = await generateObject({
        messages: [{ role: "user", content: [
          { type: "image", image: base64 },
          { type: "text", text:
            `Analyse the OUTFIT IN THIS PHOTO (do not generalise — base every item on what you can actually see).\n\n` +
            `Return JSON with: 1) overall_rating 1-10, 2) style_category, 3) 3-4 strengths, 4) 3-4 improvements, 5) color_analysis, 6) fit_analysis, 7) hairstyle assessment + 3-4 suggestions, 8) 3 alternative_looks, 9) 3 style_enhancements. Each enhancement needs: title, description, items (string[]), and 2-3 shopping_items.\n\n` +
            `Each shopping_item must have:\n` +
            ` - name: concise piece name (e.g. 'Black Cropped Faux-Leather Jacket').\n` +
            ` - type: garment category (e.g. 'Outerwear', 'Footwear', 'Bag').\n` +
            ` - search_query: 4-7 lowercase words, NO punctuation, NO brand names, NO words like 'buy/shop/cheap/india/online/for women'. Order: [color] [key detail] [fabric/style] [garment type] [optional fit/length]. Example: 'black faux leather biker jacket cropped'. The query must be specific enough that Indian retailers (Myntra, Ajio, Amazon.in, Flipkart) return visually similar pieces in the first row.\n\n` +
            `Use Indian fashion trends as context. Be specific and constructive.${prefsSnippet}` },
        ]}],
        schema: analysisSchema,
      });
      return { analysis, imageUri: uri, base64 };
    },
    onSuccess: async (data) => {
      try {
        await appendStyleDnaEntry({
          date: new Date().toISOString(),
          rating: data.analysis.overall_rating,
          category: data.analysis.style_category,
          strengths: data.analysis.strengths,
          color_analysis: data.analysis.color_analysis,
        });
      } catch (_) {}
      saveAnalysisToCloud(data.base64, data.analysis as Record<string, unknown>).catch(() => {});
      interstitialAdService.endGeneration();
      router.push({
        pathname: "/results" as any,
        params: { imageUri: data.base64, imageBase64: data.base64, analysis: JSON.stringify(data.analysis) },
      } as any);
      void maybeShowInterstitial("outfit_analysis");
    },
    onSettled: () => {
      interstitialAdService.endGeneration();
    },
  });

  const handleImagePick = async (useCamera: boolean) => {
    const ok = useCamera
      ? await ensureCameraPermission()
      : await ensureMediaLibraryPermission();
    if (!ok) return;
    if (useCamera) interstitialAdService.setBlocked("camera", true);
    try {
      const result = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.8, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.8, base64: true });
      if (!result.canceled) analysisMutation.mutate({ uri: result.assets[0].uri, base64Raw: result.assets[0].base64 });
    } finally {
      if (useCamera) interstitialAdService.setBlocked("camera", false);
    }
  };

  // Auto-trigger picker if navigated here with an action param
  useEffect(() => {
    if (action && !actionHandled.current) {
      actionHandled.current = true;
      const timer = setTimeout(() => {
        if (action === "camera")  handleImagePick(true);
        if (action === "gallery") handleImagePick(false);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [action]);

  const floatY      = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  const logoScale   = breathAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] });
  const ringOpacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
  const glowOpacity = breathAnim.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.28] });

  const pressIn  = (a: Animated.Value) => Animated.spring(a, { toValue: 0.94, useNativeDriver: ND, speed: 40, bounciness: 4  }).start();
  const pressOut = (a: Animated.Value) => Animated.spring(a, { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 8  }).start();
  const disabled = analysisMutation.isPending;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <Animated.View style={[styles.orb1, { transform: [{ translateX: orb1X }, { translateY: orb1Y }] }]} />
      <Animated.View style={[styles.orb2, { transform: [{ translateX: orb2X }, { translateY: orb2Y }] }]} />
      <Animated.View style={[styles.orb3, { transform: [{ translateX: orb1X }] }]} />

      <ActionBar
        title="Analyze"
        subtitle="Upload an outfit for instant AI style feedback"
        rightContent={
          <ProfileAvatar
            uri={headerAvatarUri}
            initials={profileInitials}
            size={40}
            onPress={() => router.navigate("/(tabs)/profile" as any)}
          />
        }
      />

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentInner}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >

        <Animated.View style={[styles.hero, { opacity: logoFade, transform: [{ translateY: logoY }] }]}>
          <Animated.View style={{ transform: [{ translateY: floatY }, { scale: logoScale }] }}>
            <Animated.View style={[styles.iconGlow,  { opacity: glowOpacity }]} />
            <Animated.View style={[styles.pulseRing, { transform: [{ scale: pulseScale }], opacity: pulseOp }]} />
            <Animated.View style={[styles.iconRing,  { opacity: ringOpacity }]}>
              <View style={styles.iconInner}>
                <Shirt size={40} color={colors.primary} strokeWidth={1.4} />
              </View>
            </Animated.View>
          </Animated.View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>StyleSense</Text>
            <Text style={styles.titleAccent}>AI</Text>
          </View>
          <Text style={styles.subtitle}>Upload your outfit. Get expert AI analysis{"\n"}and on-trend style recommendations.</Text>
        </Animated.View>

        <Animated.View style={[styles.statsRow, { opacity: tagsFade, transform: [{ translateY: tagsY }] }]}>
          {STATS.map((stat, i) => {
            const Icon = stat.icon;
            return (
              <React.Fragment key={i}>
                <View style={styles.statItem}>
                  <Icon size={14} color={colors.primary} strokeWidth={2} />
                  <Text style={styles.statValue}>{stat.value}</Text>
                  <Text style={styles.statLabel}>{stat.label}</Text>
                </View>
                {i < STATS.length - 1 && <View style={styles.statDivider} />}
              </React.Fragment>
            );
          })}
        </Animated.View>

        <Animated.View style={[styles.actionSection, { opacity: actionFade, transform: [{ translateY: actionY }] }]}>
          <Text style={styles.actionLabel}>START YOUR ANALYSIS</Text>
          <View style={styles.tilesRow}>
            <Animated.View style={[styles.cameraTileWrap, { transform: [{ scale: camScale }] }]}>
              <TouchableOpacity
                style={[styles.cameraTile, disabled && styles.tileDisabled]}
                onPress={() => handleImagePick(true)}
                onPressIn={() => pressIn(camScale)}
                onPressOut={() => pressOut(camScale)}
                disabled={disabled} activeOpacity={1}
              >
                <View style={styles.cameraTileGlow} />
                <View style={styles.cameraIconWrap}>
                  <Camera size={32} color={colors.bg} strokeWidth={1.8} />
                </View>
                <Text style={styles.cameraTileTitle}>Take Photo</Text>
                <Text style={styles.cameraTileSub}>Shoot your look</Text>
                <View style={styles.cameraArrow}><Text style={styles.cameraArrowText}>→</Text></View>
              </TouchableOpacity>
            </Animated.View>
            <Animated.View style={[styles.galleryTileWrap, { transform: [{ scale: galScale }] }]}>
              <TouchableOpacity
                style={[styles.galleryTile, disabled && styles.tileDisabled]}
                onPress={() => handleImagePick(false)}
                onPressIn={() => pressIn(galScale)}
                onPressOut={() => pressOut(galScale)}
                disabled={disabled} activeOpacity={1}
              >
                <View style={styles.galleryIconWrap}>
                  <ImageIcon size={28} color={colors.primary} strokeWidth={1.8} />
                </View>
                <Text style={styles.galleryTileTitle}>Gallery</Text>
                <Text style={styles.galleryTileSub}>Pick a photo</Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
          {analysisMutation.isError && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>Analysis failed. Please try again.</Text>
            </View>
          )}
          <Text style={styles.privacyNote}>✦ Your photos are never stored</Text>
        </Animated.View>
      </ScrollView>

      <OutfitAnalysisLoader
        visible={analysisMutation.isPending}
        imageUri={analysisMutation.variables?.uri ?? null}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: colors.bg },
  orb1:            { position: "absolute", width: 380, height: 380, borderRadius: 190, backgroundColor: colors.primary, opacity: 0.05, top: -120, left: -100 },
  orb2:            { position: "absolute", width: 300, height: 300, borderRadius: 150, backgroundColor: colors.accent,  opacity: 0.04, bottom: 80,  right: -80 },
  orb3:            { position: "absolute", width: 200, height: 200, borderRadius: 100, backgroundColor: colors.primary, opacity: 0.03, bottom: 200, left: 60 },
  content:         { flex: 1, paddingHorizontal: 22 },
  contentInner:    { paddingTop: Platform.OS === "ios" ? 12 : 8, paddingBottom: 24, gap: 16 },
  badgeWrap:       { alignItems: "center", paddingTop: 4 },
  topBadge:        { flexDirection: "row", alignItems: "center", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7, gap: 8 },
  liveDot:         { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
  topBadgeText:    { fontSize: 11, fontWeight: "700" as const, color: colors.textSecondary, letterSpacing: 1.8 },
  hero:            { alignItems: "center", gap: 14, marginBottom: Platform.OS === "ios" ? -20 : 10},
  iconGlow:        { position: "absolute", width: 120, height: 120, borderRadius: 75,  backgroundColor: colors.primary, top: -25, left: -25, zIndex: 0 },
  pulseRing:       { position: "absolute", width: 70, height: 70, borderRadius: 50,  borderWidth: 1.5, borderColor: colors.primary, top: 0, left: 0, zIndex: 1 },
  iconRing:        { width: 70, height: 70, borderRadius: 50, borderWidth: 1.5, borderColor: colors.primary, alignItems: "center", justifyContent: "center", zIndex: 2 },
  iconInner:       { width: 78,  height: 78,  borderRadius: 39, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  titleBlock:      { alignItems: "center", marginTop: 22 },
  title:           { fontSize: 46, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -2, lineHeight: 50 },
  titleAccent:     { fontSize: 46, fontWeight: "800" as const, color: colors.primary, letterSpacing: -2, lineHeight: 46, marginTop: -4 },
  subtitle:        { fontSize: Platform.OS === "ios" ? 13 : 12, color: colors.textSecondary, textAlign: "center", lineHeight: 18 },
  statsRow:        { flexDirection: "row", alignItems: "center", backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, paddingVertical: Platform.OS === "ios" ? 14 : 8, paddingHorizontal: 8 },
  statItem:        { flex: 1, alignItems: "center", gap: 2 },
  statValue:       { fontSize: 15, fontWeight: "800" as const, color: colors.textPrimary },
  statLabel:       { fontSize: 10, fontWeight: "500" as const, color: colors.textMuted, letterSpacing: 0.3 },
  statDivider:     { width: 1, height: 32, backgroundColor: colors.separator },
  actionSection:   { gap: 14,  marginTop: Platform.OS === "ios" ? 0 : 10 },
  actionLabel:     { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2, textAlign: "center" },
  tilesRow:        { flexDirection: "row", gap: 12 },
  cameraTileWrap:  { flex: 1.5 },
  cameraTile:      { backgroundColor: colors.primary, borderRadius: 22, padding: 22, overflow: "hidden", position: "relative", minHeight: 168, justifyContent: "flex-end", gap: 4 },
  cameraTileGlow:  { position: "absolute", top: 0, left: 0, right: 0, height: "45%", backgroundColor: "rgba(255,255,255,0.12)", borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  cameraIconWrap:  { width: 54, height: 54, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.18)", alignItems: "center", justifyContent: "center", marginBottom: 8 },
  cameraTileTitle: { fontSize: 18, fontWeight: "800" as const, color: colors.bg, letterSpacing: -0.3 },
  cameraTileSub:   { fontSize: 12, fontWeight: "500" as const, color: "rgba(8,8,8,0.55)" },
  cameraArrow:     { position: "absolute", top: 16, right: 16, width: 30, height: 30, borderRadius: 15, backgroundColor: "rgba(0,0,0,0.14)", alignItems: "center", justifyContent: "center" },
  cameraArrowText: { fontSize: 16, color: colors.bg, fontWeight: "700" as const },
  galleryTileWrap: { flex: 1 },
  galleryTile:     { backgroundColor: colors.card, borderRadius: 22, padding: 18, borderWidth: 1.5, borderColor: colors.primary + "44", minHeight: 168, justifyContent: "flex-end", gap: 4 },
  galleryIconWrap: { width: 50, height: 50, borderRadius: 14, backgroundColor: colors.primary + "15", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center", marginBottom: 8 },
  galleryTileTitle:{ fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.2 },
  galleryTileSub:  { fontSize: 11, fontWeight: "500" as const, color: colors.textMuted },
  tileDisabled:    { opacity: 0.38 },
  privacyNote:     { fontSize: 12, color: colors.textMuted, textAlign: "center", letterSpacing: 0.5 },
  errorBox:        { backgroundColor: "#2A0A0A", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#5C1A1A" },
  errorText:       { fontSize: 14, color: colors.accent, textAlign: "center" },

});
