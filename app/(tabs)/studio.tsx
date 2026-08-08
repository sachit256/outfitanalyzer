import React, { useMemo } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, SafeAreaView, Image,
} from "react-native";
import { router } from "expo-router";
import {
  Scissors, Crown, Shirt, ScanFace, Droplets, Palette, ImagePlus, ChevronRight, ScanSearch,
} from "lucide-react-native";
import ActionBar from "@/components/ActionBar";
import NativeAdCard from "@/components/ads/NativeAdCard";
import ReferencePhotoGuide from "@/components/ReferencePhotoGuide";
import { useProfile } from "@/context/ProfileContext";
import { usePremium } from "@/context/PremiumContext";
import { chunkWithNativeAds } from "@/lib/ads/nativeAds";
import { useNativeAdsEnabled } from "@/lib/ads/useNativeAdsEnabled";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

type Tool = {
  id: string;
  title: string;
  sub: string;
  Icon: typeof Scissors;
  route?: string;
  locked?: boolean;
  /** Non-premium users get one free generation, handled inside the screen. */
  freeTrial?: boolean;
};

const TOOLS: Tool[] = [
  { id: "hair", title: "Hair Try-On", sub: "New cuts & styles on you", Icon: Scissors, route: "/studio/hair", freeTrial: true },
  { id: "outfit", title: "Outfit on You", sub: "Paste a link, see it on you", Icon: Shirt, route: "/studio/outfit", freeTrial: true },
  { id: "scan-look", title: "Scan a Look", sub: "Import a look, try it on", Icon: ScanSearch, route: "/studio/scan-look", freeTrial: true },
  { id: "celeb", title: "Celebrity Look", sub: "Red carpet dupes", Icon: Crown, route: "/celebrity", freeTrial: true },
  { id: "facial", title: "Facial Report", sub: "Aesthetics breakdown", Icon: ScanFace, route: "/facial-report" },
  { id: "skin", title: "Skin Analysis", sub: "Texture & routine tips", Icon: Droplets, route: "/skin-analysis" },
  { id: "color", title: "Hair Color", sub: "Try new shades on you", Icon: Palette, route: "/studio/hair-color", freeTrial: true },
];

export default function StudioScreen() {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const { referencePhoto } = useProfile();
  const { isPremium } = usePremium();
  const showNativeAds = useNativeAdsEnabled();
  const toolChunks = useMemo(
    () => chunkWithNativeAds(TOOLS, showNativeAds),
    [showNativeAds],
  );

  const openTool = (tool: Tool) => {
    if (tool.locked) return;
    if (!tool.route) return;
    // Facial + Skin stay Premium; credit-gated tools are open to free users.
    const creditsTools = new Set(["hair", "color", "outfit", "celeb", "scan-look"]);
    if (!isPremium && !creditsTools.has(tool.id)) {
      router.push("/premium" as never);
      return;
    }
    router.push(tool.route as never);
  };

  const renderTool = (tool: Tool) => {
    const Ico = tool.Icon;
    return (
      <TouchableOpacity
        key={tool.id}
        style={[s.tile, tool.locked && s.tileLocked]}
        onPress={() => openTool(tool)}
        activeOpacity={tool.locked ? 1 : 0.85}
      >
        {!isPremium && !tool.locked && (
          tool.freeTrial ? (
            <View style={s.trialPill}>
              <Text style={s.trialTxt}>AI CREDITS</Text>
            </View>
          ) : (
            <View style={s.proPill}>
              <Text style={s.proTxt}>PRO</Text>
            </View>
          )
        )}
        <View style={s.tileIcon}>
          <Ico size={22} color={tool.locked ? colors.textMuted : colors.primary} strokeWidth={1.8} />
        </View>
        <Text style={s.tileTitle}>{tool.title}</Text>
        <Text style={s.tileSub} numberOfLines={2}>{tool.sub}</Text>
        {tool.locked ? (
          <View style={s.lockPill}>
            <Text style={s.lockTxt}>Soon</Text>
          </View>
        ) : (
          <ChevronRight size={14} color={colors.textMuted} style={s.tileChev} />
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={s.container}>
      <ActionBar title="Studio" subtitle="AI try-ons & analysis" />
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <TouchableOpacity
          style={s.refCard}
          onPress={() => router.push("/account" as never)}
          activeOpacity={0.85}
        >
          <View style={s.refThumb}>
            {referencePhoto ? (
              <Image source={{ uri: referencePhoto }} style={s.refImg} resizeMode="cover" />
            ) : (
              <ImagePlus size={20} color={colors.primary} strokeWidth={1.6} />
            )}
          </View>
          <View style={s.refBody}>
            <Text style={s.refKicker}>PROFILE PHOTO</Text>
            <Text style={s.refTitle}>{referencePhoto ? "Photo ready" : "Add in Profile"}</Text>
            <Text style={s.refSub}>Used for identity and all Studio AI try-ons</Text>
          </View>
          <ChevronRight size={16} color={colors.textMuted} />
        </TouchableOpacity>

        {!referencePhoto ? (
          <ReferencePhotoGuide compact />
        ) : null}

        <Text style={s.sectionLabel}>TOOLS</Text>
        {toolChunks.map((chunk) => (
          <View key={chunk.key}>
            <View style={s.grid}>
              {chunk.items.map(renderTool)}
            </View>
            {chunk.showAdAfter ? (
              <NativeAdCard placement={`studio-${chunk.key}`} />
            ) : null}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 16, paddingBottom: 32, gap: 14 },
  refCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primary + "44",
    padding: 12,
  },
  refThumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  refImg: { width: "100%", height: "100%" },
  refBody: { flex: 1, gap: 2 },
  refKicker: { fontSize: 9, fontWeight: "800" as const, color: colors.primary, letterSpacing: 1 },
  refTitle: { fontSize: 15, fontWeight: "800" as const, color: colors.textPrimary },
  refSub: { fontSize: 11, color: colors.textMuted, lineHeight: 15 },
  sectionLabel: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1.6, marginTop: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: {
    width: "48%",
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    minHeight: 130,
    gap: 6,
  },
  tileLocked: { opacity: 0.55 },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: colors.primary + "12",
    alignItems: "center",
    justifyContent: "center",
  },
  tileTitle: { fontSize: 14, fontWeight: "800" as const, color: colors.textPrimary, marginTop: 4 },
  tileSub: { fontSize: 11, color: colors.textMuted, lineHeight: 15, flex: 1 },
  tileChev: { alignSelf: "flex-end" },
  lockPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: colors.bg,
  },
  lockTxt: { fontSize: 10, fontWeight: "700" as const, color: colors.textMuted },
  proPill: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: colors.primary + "1A",
    borderWidth: 1,
    borderColor: colors.primary + "44",
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  proTxt: { fontSize: 9, fontWeight: "800" as const, color: colors.primary, letterSpacing: 0.8 },
  trialPill: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: colors.success + "18",
    borderWidth: 1,
    borderColor: colors.success + "44",
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  trialTxt: { fontSize: 9, fontWeight: "800" as const, color: colors.success, letterSpacing: 0.6 },
});
}