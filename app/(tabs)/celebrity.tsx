import React, { useRef, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  SafeAreaView, Image, Dimensions, Platform, Linking, Animated,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Crown, Image as ImageIcon, Camera, ExternalLink, Sparkles, Tag, RotateCcw, ShoppingBag, Star, Zap } from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";
import { generateObject } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import ActionBar from "@/components/ActionBar";
import MagicalLoader from "@/components/MagicalLoader";
import colors from "@/constants/colors";

const { width } = Dimensions.get("window");
const ND = Platform.OS !== "web";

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

type CelebResult = z.infer<typeof celebSchema>;

const RETAILERS = [
  { name: "ASOS",   url: (q: string) => `https://www.asos.com/search/?q=${encodeURIComponent(q)}` },
  { name: "Zara",   url: (q: string) => `https://www.zara.com/us/en/search?searchTerm=${encodeURIComponent(q)}` },
  { name: "H&M",    url: (q: string) => `https://www2.hm.com/en_us/search-results.html?q=${encodeURIComponent(q)}` },
  { name: "Amazon", url: (q: string) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}+fashion` },
];

const PRICE_COLORS: Record<string, string> = {
  Budget: colors.success,
  Mid:    colors.warning,
  Luxury: colors.primary,
};

function getPriceColor(range: string) {
  if (range.toLowerCase().includes("budget") || range.includes("$") && parseInt(range.replace(/\D/g, "")) < 60) return colors.success;
  if (range.toLowerCase().includes("luxury") || range.toLowerCase().includes("designer")) return colors.primary;
  return colors.warning;
}

export default function CelebrityScreen() {
  const [photo, setPhoto]   = useState<string | null>(null);
  const [result, setResult] = useState<CelebResult | null>(null);

  const camScale = useRef(new Animated.Value(1)).current;
  const galScale = useRef(new Animated.Value(1)).current;
  const pressIn  = (a: Animated.Value) => Animated.spring(a, { toValue: 0.92, useNativeDriver: ND, speed: 40, bounciness: 4 }).start();
  const pressOut = (a: Animated.Value) => Animated.spring(a, { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 8 }).start();

  const mutation = useMutation({
    mutationFn: async (uri: string) => {
      const resp = await fetch(uri);
      const blob = await resp.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
      return generateObject({
        messages: [{
          role: "user",
          content: [
            { type: "image", image: base64 },
            {
              type: "text",
              text: "This is a celebrity or influencer outfit photo. Analyze it and provide: 1) A creative look name, 2) The vibe in 2-3 words (e.g. 'Street Luxe', 'Red Carpet Glam'), 3) Style era (e.g. '2020s Minimalism'), 4) Overall aesthetic description (2-3 sentences), 5) Identify 4-6 key clothing/accessory items — for each: exact name, detailed description (fabric, cut, detail), dominant color, realistic price range to recreate affordably (e.g. 'Budget: $30-60'), a web search query to find it online, and a specific dupe tip (where to find the best affordable version). 6) Final styling notes on how to pull the whole look together. Focus on helping someone recreate this look affordably.",
            },
          ],
        }],
        schema: celebSchema,
      });
    },
    onSuccess: (data) => setResult(data),
  });

  const pickPhoto = async (useCamera: boolean) => {
    const { status } = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") { alert("Permission required"); return; }
    const picked = useCamera
      ? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [3, 4], quality: 0.7 })
      : await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [3, 4], quality: 0.7 });
    if (!picked.canceled) {
      const uri = picked.assets[0].uri;
      setPhoto(uri);
      setResult(null);
      mutation.mutate(uri);
    }
  };

  const reset = () => { setPhoto(null); setResult(null); mutation.reset(); };

  return (
    <SafeAreaView style={styles.container}>
      <ActionBar
        title="Celebrity Match"
        subtitle="Find affordable dupes for any celeb look"
        rightContent={
          result ? (
            <TouchableOpacity style={styles.resetBtn} onPress={reset}>
              <RotateCcw size={15} color={colors.primary} strokeWidth={2} />
            </TouchableOpacity>
          ) : null
        }
      />

      {/* ── EMPTY STATE ─────────────────────────────── */}
      {!photo && !mutation.isPending && (
        <ScrollView contentContainerStyle={styles.emptyWrap} showsVerticalScrollIndicator={false}>
          {/* Hero icon */}
          <View style={styles.heroIcon}>
            <View style={styles.heroGlow} />
            <Crown size={40} color={colors.primary} strokeWidth={1.5} />
          </View>

          <Text style={styles.emptyTitle}>Celebrity Style Match</Text>
          <Text style={styles.emptySub}>
            Upload any celebrity or influencer outfit photo and get instant affordable alternatives for every single item — shop the look without the price tag.
          </Text>

          {/* Feature pills */}
          <View style={styles.pillsRow}>
            {["AI-Powered", "Budget Dupes", "5+ Retailers"].map((p) => (
              <View key={p} style={styles.pill}>
                <Text style={styles.pillText}>{p}</Text>
              </View>
            ))}
          </View>

          {/* Upload tiles */}
          <View style={styles.tilesRow}>
            <Animated.View style={[{ flex: 1.5 }, { transform: [{ scale: camScale }] }]}>
              <TouchableOpacity
                style={styles.cameraTile}
                onPress={() => pickPhoto(true)}
                onPressIn={() => pressIn(camScale)}
                onPressOut={() => pressOut(camScale)}
                activeOpacity={1}
              >
                <View style={styles.camGlow} />
                <View style={styles.camIconWrap}>
                  <Camera size={30} color={colors.bg} strokeWidth={1.8} />
                </View>
                <Text style={styles.camTitle}>Take Photo</Text>
                <Text style={styles.camSub}>Photograph a look</Text>
                <View style={styles.camArrow}><Text style={styles.camArrowTxt}>→</Text></View>
              </TouchableOpacity>
            </Animated.View>

            <Animated.View style={[{ flex: 1 }, { transform: [{ scale: galScale }] }]}>
              <TouchableOpacity
                style={styles.galTile}
                onPress={() => pickPhoto(false)}
                onPressIn={() => pressIn(galScale)}
                onPressOut={() => pressOut(galScale)}
                activeOpacity={1}
              >
                <View style={styles.galIconWrap}>
                  <ImageIcon size={26} color={colors.primary} strokeWidth={1.8} />
                </View>
                <Text style={styles.galTitle}>Upload</Text>
                <Text style={styles.galSub}>From gallery</Text>
              </TouchableOpacity>
            </Animated.View>
          </View>

          {mutation.isError && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>Analysis failed — please try another photo.</Text>
            </View>
          )}

          {/* How it works */}
          <View style={styles.howCard}>
            <Text style={styles.howTitle}>HOW IT WORKS</Text>
            {[
              { n: "1", t: "Upload celeb photo",    s: "Any outfit from Instagram, TikTok or red carpet" },
              { n: "2", t: "AI identifies items",   s: "Every piece of clothing and accessory broken down" },
              { n: "3", t: "Shop affordable dupes", s: "Direct links to ASOS, Zara, H&M, Amazon & more"  },
            ].map((step) => (
              <View key={step.n} style={styles.howRow}>
                <View style={styles.howNum}><Text style={styles.howNumTxt}>{step.n}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.howStep}>{step.t}</Text>
                  <Text style={styles.howDesc}>{step.s}</Text>
                </View>
              </View>
            ))}
          </View>

          <Text style={styles.privacyNote}>✦ Photos are never stored</Text>
        </ScrollView>
      )}

      {/* ── ANALYZING (photo selected, no result yet) ─ */}
      {photo && !result && !mutation.isError && (
        <View style={styles.analyzingWrap}>
          <Image source={{ uri: photo }} style={styles.analyzingImg} resizeMode="cover" />
          <View style={styles.analyzingOverlay} />
        </View>
      )}

      {/* ── RESULTS ─────────────────────────────────── */}
      {result && photo && (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.resultsContent}>

          {/* Photo + look badge */}
          <View style={styles.photoWrap}>
            <Image source={{ uri: photo }} style={styles.resultPhoto} resizeMode="cover" />
            <View style={styles.photoOverlay}>
              <View style={styles.lookBadge}>
                <Crown size={13} color={colors.bg} strokeWidth={2} />
                <Text style={styles.lookBadgeTxt}>{result.look_name}</Text>
              </View>
              <View style={styles.vibeBadge}>
                <Text style={styles.vibeTxt}>{result.vibe}</Text>
              </View>
            </View>
            <View style={styles.eraBadge}>
              <Text style={styles.eraText}>{result.style_era}</Text>
            </View>
          </View>

          {/* Aesthetic description */}
          <View style={styles.aestheticCard}>
            <View style={styles.sectionLabel}>
              <View style={styles.dot} />
              <Text style={styles.sectionLabelTxt}>THE LOOK</Text>
            </View>
            <Text style={styles.aestheticTxt}>{result.overall_aesthetic}</Text>
          </View>

          {/* Items */}
          <View style={styles.itemsSection}>
            <View style={[styles.sectionLabel, { paddingHorizontal: 16, marginBottom: 12 }]}>
              <ShoppingBag size={13} color={styles.dot.backgroundColor as string} strokeWidth={2} />
              <Text style={styles.sectionLabelTxt}>SHOP THE LOOK · {result.items.length} ITEMS</Text>
            </View>

            {result.items.map((item, i) => (
              <View key={i} style={styles.itemCard}>
                {/* Item header */}
                <View style={styles.itemHeader}>
                  <View style={styles.itemNumWrap}>
                    <Text style={styles.itemNum}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <View style={styles.itemMeta}>
                      <View style={[styles.colorDot, { backgroundColor: item.color.toLowerCase().includes("black") ? "#222" : item.color.toLowerCase().includes("white") ? "#eee" : item.color.toLowerCase().includes("navy") ? "#1a2a4a" : item.color.toLowerCase().includes("red") ? "#c0392b" : item.color.toLowerCase().includes("blue") ? "#2980b9" : item.color.toLowerCase().includes("green") ? "#27ae60" : item.color.toLowerCase().includes("beige") || item.color.toLowerCase().includes("cream") ? "#d4c5a0" : item.color.toLowerCase().includes("grey") || item.color.toLowerCase().includes("gray") ? "#808080" : item.color.toLowerCase().includes("brown") ? "#7b5230" : colors.primary }]} />
                      <Text style={styles.itemColor}>{item.color}</Text>
                    </View>
                  </View>
                  <View style={[styles.priceTag, { borderColor: getPriceColor(item.price_range) + "55", backgroundColor: getPriceColor(item.price_range) + "12" }]}>
                    <Tag size={9} color={getPriceColor(item.price_range)} strokeWidth={2} />
                    <Text style={[styles.priceTxt, { color: getPriceColor(item.price_range) }]}>{item.price_range}</Text>
                  </View>
                </View>

                {/* Description */}
                <Text style={styles.itemDesc}>{item.description}</Text>

                {/* Dupe tip */}
                <View style={styles.dupeTipWrap}>
                  <Sparkles size={11} color={colors.primary} strokeWidth={2} />
                  <Text style={styles.dupeTip}>{item.dupe_tip}</Text>
                </View>

                {/* Retailer links */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.retailerScroll}>
                  {RETAILERS.map((r) => (
                    <TouchableOpacity key={r.name} style={styles.retailerPill} onPress={() => Linking.openURL(r.url(item.search_query))}>
                      <Text style={styles.retailerName}>{r.name}</Text>
                      <ExternalLink size={9} color={colors.textMuted} strokeWidth={2} />
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={[styles.retailerPill, { borderColor: colors.primary + "55", backgroundColor: colors.primary + "15" }]}
                    onPress={() => Linking.openURL(`https://www.google.com/search?tbm=shop&q=${encodeURIComponent(item.search_query)}`)}
                  >
                    <Text style={[styles.retailerName, { color: colors.primary }]}>All Stores</Text>
                    <ExternalLink size={9} color={colors.primary} strokeWidth={2} />
                  </TouchableOpacity>
                </ScrollView>
              </View>
            ))}
          </View>

          {/* Styling notes */}
          <View style={styles.stylingCard}>
            <View style={styles.stylingHeader}>
              <Star size={14} color={colors.primary} strokeWidth={2} />
              <Text style={styles.stylingTitle}>STYLIST NOTES</Text>
            </View>
            <Text style={styles.stylingTxt}>{result.styling_notes}</Text>
          </View>

          {/* Try another */}
          <View style={styles.ctaRow}>
            <TouchableOpacity style={styles.ctaBtn} onPress={() => pickPhoto(false)}>
              <ImageIcon size={16} color={colors.bg} strokeWidth={2} />
              <Text style={styles.ctaBtnTxt}>Try Another Look</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.ctaOutline} onPress={reset}>
              <RotateCcw size={15} color={colors.textSecondary} strokeWidth={2} />
              <Text style={styles.ctaOutlineTxt}>Start Over</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.privacyNote}>✦ Prices and availability vary by retailer</Text>
        </ScrollView>
      )}

      {/* Error on result page */}
      {mutation.isError && photo && (
        <View style={styles.errorFullWrap}>
          <Text style={styles.errorFullTitle}>Analysis failed</Text>
          <Text style={styles.errorFullSub}>Try a clearer, well-lit outfit photo</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={reset}>
            <Text style={styles.retryBtnTxt}>Try Again</Text>
          </TouchableOpacity>
        </View>
      )}

      <MagicalLoader text="Identifying celebrity look & finding dupes..." fullScreen visible={mutation.isPending} />
    </SafeAreaView>
  );
}

const IMG_H = width * 1.1;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  resetBtn: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder,
    alignItems: "center", justifyContent: "center",
  },

  // ── Empty state
  emptyWrap: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40, gap: 20 },
  heroIcon: {
    alignSelf: "center", width: 90, height: 90, borderRadius: 30,
    backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.primary + "44",
    alignItems: "center", justifyContent: "center", position: "relative",
  },
  heroGlow: {
    position: "absolute", width: 90, height: 90, borderRadius: 45,
    backgroundColor: colors.primary, opacity: 0.1,
  },
  emptyTitle: { fontSize: 26, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.5 },
  emptySub:   { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 22 },
  pillsRow:   { flexDirection: "row", gap: 8, justifyContent: "center", flexWrap: "wrap" },
  pill: {
    paddingHorizontal: 14, paddingVertical: 6,
    backgroundColor: colors.card, borderRadius: 20,
    borderWidth: 1, borderColor: colors.cardBorder,
  },
  pillText:   { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary },

  tilesRow:   { flexDirection: "row", gap: 12 },
  cameraTile: {
    backgroundColor: colors.primary, borderRadius: 22, padding: 20,
    overflow: "hidden", minHeight: 160, justifyContent: "flex-end", gap: 4,
  },
  camGlow:     { position: "absolute", top: 0, left: 0, right: 0, height: "45%", backgroundColor: "rgba(255,255,255,0.12)", borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  camIconWrap: { width: 50, height: 50, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.16)", alignItems: "center", justifyContent: "center", marginBottom: 8 },
  camTitle:    { fontSize: 17, fontWeight: "800" as const, color: colors.bg },
  camSub:      { fontSize: 11, color: "rgba(8,8,8,0.5)" },
  camArrow:    { position: "absolute", top: 14, right: 14, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.14)", alignItems: "center", justifyContent: "center" },
  camArrowTxt: { fontSize: 14, color: colors.bg, fontWeight: "700" as const },
  galTile:     { backgroundColor: colors.card, borderRadius: 22, padding: 18, borderWidth: 1.5, borderColor: colors.primary + "44", minHeight: 160, justifyContent: "flex-end", gap: 4 },
  galIconWrap: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.primary + "15", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center", marginBottom: 8 },
  galTitle:    { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary },
  galSub:      { fontSize: 11, color: colors.textMuted },

  errorBox: { backgroundColor: "#2A0A0A", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#5C1A1A" },
  errorText: { fontSize: 13, color: colors.accent, textAlign: "center" },

  howCard:    { backgroundColor: colors.card, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: colors.cardBorder, gap: 14 },
  howTitle:   { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  howRow:     { flexDirection: "row", alignItems: "flex-start", gap: 14 },
  howNum:     { width: 26, height: 26, borderRadius: 8, backgroundColor: colors.primary + "20", borderWidth: 1, borderColor: colors.primary + "40", alignItems: "center", justifyContent: "center" },
  howNumTxt:  { fontSize: 12, fontWeight: "800" as const, color: colors.primary },
  howStep:    { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary, marginBottom: 2 },
  howDesc:    { fontSize: 12, color: colors.textMuted, lineHeight: 18 },

  privacyNote: { fontSize: 12, color: colors.textMuted, textAlign: "center", letterSpacing: 0.4 },

  // ── Analyzing
  analyzingWrap:    { flex: 1 },
  analyzingImg:     { width: "100%", height: "100%", opacity: 0.35 },
  analyzingOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.bg, opacity: 0.5 },

  // ── Results
  resultsContent: { paddingBottom: 40 },

  photoWrap:    { width, height: IMG_H, position: "relative" },
  resultPhoto:  { width: "100%", height: "100%" },
  photoOverlay: { position: "absolute", bottom: 16, left: 16, right: 16, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  lookBadge:    { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 22, maxWidth: "70%" },
  lookBadgeTxt: { fontSize: 13, fontWeight: "800" as const, color: colors.bg, flexShrink: 1 },
  vibeBadge:    { backgroundColor: "rgba(0,0,0,0.75)", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder },
  vibeTxt:      { fontSize: 11, fontWeight: "700" as const, color: colors.textSecondary },
  eraBadge:     { position: "absolute", top: 14, right: 14, backgroundColor: "rgba(0,0,0,0.7)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder },
  eraText:      { fontSize: 11, color: colors.textMuted, fontWeight: "600" as const },

  aestheticCard: { marginHorizontal: 16, marginTop: 16, backgroundColor: colors.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.cardBorder, gap: 10 },
  sectionLabel:  { flexDirection: "row", alignItems: "center", gap: 8 },
  dot:           { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary },
  sectionLabelTxt: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  aestheticTxt:  { fontSize: 14, color: colors.textSecondary, lineHeight: 22 },

  itemsSection: { marginTop: 20 },
  itemCard: {
    marginHorizontal: 16, marginBottom: 14,
    backgroundColor: colors.card, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.cardBorder, gap: 10,
  },
  itemHeader:  { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  itemNumWrap: { width: 28, height: 28, borderRadius: 9, backgroundColor: colors.primary + "20", borderWidth: 1, borderColor: colors.primary + "44", alignItems: "center", justifyContent: "center" },
  itemNum:     { fontSize: 13, fontWeight: "800" as const, color: colors.primary },
  itemName:    { fontSize: 15, fontWeight: "700" as const, color: colors.textPrimary, flex: 1 },
  itemMeta:    { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  colorDot:    { width: 11, height: 11, borderRadius: 6, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  itemColor:   { fontSize: 12, color: colors.textMuted },
  priceTag:    { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12, borderWidth: 1, marginLeft: "auto" as any },
  priceTxt:    { fontSize: 11, fontWeight: "700" as const },
  itemDesc:    { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
  dupeTipWrap: { flexDirection: "row", alignItems: "flex-start", gap: 7, backgroundColor: colors.primary + "0D", borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.primary + "22" },
  dupeTip:     { fontSize: 12, color: colors.primary, lineHeight: 18, flex: 1, fontStyle: "italic" as const },
  retailerScroll: { marginTop: 4 },

  retailerPill: {
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
    borderWidth: 1, borderColor: colors.cardBorder,
    backgroundColor: colors.surface, marginRight: 6,
  },
  retailerName: { fontSize: 12, fontWeight: "700" as const, color: colors.textSecondary },

  stylingCard:   { marginHorizontal: 16, marginTop: 6, marginBottom: 4, backgroundColor: colors.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.cardBorder, gap: 10 },
  stylingHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  stylingTitle:  { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },
  stylingTxt:    { fontSize: 13, color: colors.textSecondary, lineHeight: 21 },

  ctaRow:       { flexDirection: "row", gap: 10, marginHorizontal: 16, marginTop: 20, marginBottom: 8 },
  ctaBtn:       { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 15 },
  ctaBtnTxt:    { fontSize: 14, fontWeight: "800" as const, color: colors.bg },
  ctaOutline:   { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 18, borderRadius: 14, paddingVertical: 15, borderWidth: 1.5, borderColor: colors.cardBorder },
  ctaOutlineTxt:{ fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary },

  errorFullWrap:  { flex: 1, alignItems: "center", justifyContent: "center", padding: 40, gap: 12 },
  errorFullTitle: { fontSize: 18, fontWeight: "700" as const, color: colors.textPrimary },
  errorFullSub:   { fontSize: 14, color: colors.textMuted, textAlign: "center" },
  retryBtn:       { marginTop: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 14, paddingHorizontal: 28, paddingVertical: 13 },
  retryBtnTxt:    { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
});
