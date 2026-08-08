import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Dimensions,
  Linking,
  Alert,
  Platform,
  Modal,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  ListChecks,
  Paintbrush,
  Layers,
  ShoppingBag,
  ExternalLink,
  Tag,
  Share2,
  Download,
  CheckCircle2,
  ArrowRight,
  Loader2,
  X,
  Star,
  Sparkles,
  Crown,
} from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";
import * as Sharing from "expo-sharing";
import * as MediaLibrary from "expo-media-library";
import { File, Paths } from "expo-file-system";
import MagicalLoader from "@/components/MagicalLoader";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import { useAiCredits } from "@/context/CreditsContext";
import { useMaybeShowInterstitial } from "@/lib/ads/useMaybeShowInterstitial";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";
import { peekEnhancementsPayload } from "@/lib/enhancementsHandoff";
import { ensureSaveToGalleryPermission } from "@/lib/mediaPermissions";
import { RETAILERS, googleShoppingUrl } from "@/lib/retailers";
import { IDENTITY_LOCK_RULES, WEAR_RULES } from "@/lib/imageEdit";
import { stripRorkWatermark } from "@/lib/rorkWatermark";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const { width } = Dimensions.get("window");

type Enhancement = {
  title: string;
  description: string;
  items: string[];
  shopping_items: { name: string; type: string; search_query: string }[];
};

type EnhancementAnalysis = {
  style_enhancements: Enhancement[];
};

type GeneratedLook = {
  uri: string;
  title: string;
  description: string;
  enhancementIndex: number;
  addedItems: string[];
  shoppingItems: { name: string; type: string; search_query: string }[];
};

export default function EnhancementsScreen() {
  const styles = useThemedStyles(createstylesStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const hidRaw = params.hid;
  const hid = typeof hidRaw === "string" ? hidRaw : Array.isArray(hidRaw) ? hidRaw[0] ?? "" : "";
  const stashed = hid ? peekEnhancementsPayload(hid) : null;

  const [generatedLooks, setGeneratedLooks] = useState<GeneratedLook[]>([]);
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  const [selectedLook, setSelectedLook] = useState<GeneratedLook | null>(null);
  const [mergeResult, setMergeResult] = useState<GeneratedLook | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const { balance, unlimited, ensureCreditsForGeneration, commitGenerationCredit, refundGenerationCredit } = useAiCredits();
  const maybeShowInterstitial = useMaybeShowInterstitial();

  const analysis = useMemo((): EnhancementAnalysis | null => {
    let raw: unknown = null;
    if (stashed?.analysis != null) raw = stashed.analysis;
    else if (typeof params.analysis === "string") {
      try { raw = JSON.parse(params.analysis); } catch { raw = null; }
    }
    if (!raw || typeof raw !== "object") return null;
    const obj = raw as { style_enhancements?: unknown };
    if (!Array.isArray(obj.style_enhancements)) return null;
    return raw as EnhancementAnalysis;
  }, [stashed, params.analysis]);

  const imageBase64 = stashed?.imageBase64 ?? (typeof params.imageBase64 === "string" ? params.imageBase64 : null);
  const imageUri = stashed?.imageUri ?? (typeof params.imageUri === "string" ? params.imageUri : "");

  const generateMutation = useMutation({
    mutationFn: async ({ enhancement, index }: { enhancement: Enhancement; index: number }) => {
      interstitialAdService.beginGeneration();
      setPendingIndex(index);
      const prompt = `${IDENTITY_LOCK_RULES}

Apply this style enhancement: ${enhancement.title}. ${enhancement.description}
Dress the person in these specific items: ${enhancement.items.join(", ")}.

${WEAR_RULES}`;

      const response = await fetch("https://toolkit.rork.com/images/edit/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, images: [{ type: "image", image: imageBase64 }], aspectRatio: "3:4" }),
      });
      if (!response.ok) throw new Error("Failed to generate");
      const data = await response.json();
      const rawUri = `data:${data.image.mimeType};base64,${data.image.base64Data}`;
      const uri = await stripRorkWatermark(rawUri);
      return {
        uri,
        title: enhancement.title,
        description: enhancement.description,
        enhancementIndex: index,
        addedItems: enhancement.items,
        shoppingItems: enhancement.shopping_items,
      };
    },
    onSuccess: (data) => {
      setGeneratedLooks((prev) => {
        const filtered = prev.filter((l) => l.enhancementIndex !== data.enhancementIndex);
        return [data, ...filtered];
      });
      setSelectedLook(data);
      setPendingIndex(null);
      interstitialAdService.endGeneration();
      commitGenerationCredit();
      void maybeShowInterstitial("ai_image_generation");
    },
    onError: () => {
      setPendingIndex(null);
      void refundGenerationCredit();
    },
    onSettled: () => interstitialAdService.endGeneration(),
  });

  const mergeMutation = useMutation({
    mutationFn: async () => {
      if (!analysis) throw new Error("No analysis");
      interstitialAdService.beginGeneration();
      const allItems = analysis.style_enhancements.map((e: Enhancement) => e.items.join(", ")).join(", ");
      const prompt = `${IDENTITY_LOCK_RULES}

Dress the person in ALL of these together, as ONE cohesive outfit they are wearing: ${allItems}.

Blend the pieces into a single stylish look — layer garments sensibly, keep only one of each item type (one pair of shoes, one watch, etc.), and drop anything that clashes rather than duplicating it.

${WEAR_RULES}`;

      const response = await fetch("https://toolkit.rork.com/images/edit/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, images: [{ type: "image", image: imageBase64 }], aspectRatio: "3:4" }),
      });
      if (!response.ok) throw new Error("Failed to merge");
      const data = await response.json();
      const rawUri = `data:${data.image.mimeType};base64,${data.image.base64Data}`;
      const uri = await stripRorkWatermark(rawUri);
      return {
        uri,
        title: "Complete Style Transformation",
        description: "All enhancements merged into one look",
        enhancementIndex: -1,
        addedItems: analysis.style_enhancements.map((e: Enhancement) => e.title),
        shoppingItems: analysis.style_enhancements.flatMap((e: Enhancement) => e.shopping_items),
      };
    },
    onSuccess: (data) => {
      setMergeResult(data);
      setSelectedLook(data);
      interstitialAdService.endGeneration();
      commitGenerationCredit();
      void maybeShowInterstitial("ai_image_generation");
    },
    onError: () => {
      void refundGenerationCredit();
    },
    onSettled: () => interstitialAdService.endGeneration(),
  });

  const handleShare = async (uri: string) => {
    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        if (uri.startsWith("data:")) {
          const base64Data = uri.split(",")[1];
          const file = new File(Paths.cache, `style_${Date.now()}.jpg`);
          file.write(Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0)));
          await Sharing.shareAsync(file.uri);
        } else {
          await Sharing.shareAsync(uri);
        }
      }
    } catch { Alert.alert("Error", "Failed to share"); }
  };

  const handleDownload = async (uri: string, title: string) => {
    try {
      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.href = uri; link.download = `${title.replace(/\s+/g, "_")}_${Date.now()}.jpg`;
        document.body.appendChild(link); link.click(); document.body.removeChild(link);
      } else {
        if (!(await ensureSaveToGalleryPermission())) return;
        if (uri.startsWith("data:")) {
          const base64Data = uri.split(",")[1];
          const file = new File(Paths.cache, `${title.replace(/\s+/g, "_")}_${Date.now()}.jpg`);
          file.write(Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0)));
          await MediaLibrary.saveToLibraryAsync(file.uri);
        } else {
          await MediaLibrary.saveToLibraryAsync(uri);
        }
        Alert.alert("Saved!", "Image saved to your gallery.");
      }
    } catch { Alert.alert("Error", "Failed to download"); }
  };

  if (!analysis) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Text style={{ color: colors.textSecondary, textAlign: "center", marginTop: 40 }}>No data</Text>
      </SafeAreaView>
    );
  }

  const enhancements: Enhancement[] = analysis.style_enhancements || [];
  const isGenerating = generateMutation.isPending || mergeMutation.isPending;

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={20} color={colors.textPrimary} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>AI Enhancements</Text>
        <View style={styles.headerBadge}>
          <ListChecks size={12} color={colors.primary} strokeWidth={2} />
          <Text style={styles.headerBadgeText}>{enhancements.length}</Text>
        </View>
      </View>

      {!unlimited && (
        <View style={styles.creditBanner}>
          <Sparkles size={13} color={colors.primary} strokeWidth={2} />
          <Text style={styles.creditBannerTxt}>
            {balance} AI credit{balance === 1 ? "" : "s"} left today
          </Text>
          <TouchableOpacity onPress={() => setShowPaywall(true)} hitSlop={8}>
            <Crown size={13} color={colors.primary} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      )}

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 48 + insets.bottom }]} showsVerticalScrollIndicator={false}>

        {/* Merge All Banner */}
        <TouchableOpacity
          style={[styles.mergeBanner, mergeMutation.isPending && styles.merging]}
          onPress={async () => {
            if (!imageBase64 || isGenerating) return;
            if (!(await ensureCreditsForGeneration())) return;
            mergeMutation.mutate();
          }}
          disabled={isGenerating}
          activeOpacity={0.85}
        >
          <View style={styles.mergeBannerLeft}>
            <View style={styles.mergeIcon}>
              <Layers size={20} color={colors.primary} strokeWidth={1.5} />
            </View>
            <View>
              <Text style={styles.mergeBannerTitle}>Merge All Styles</Text>
              <Text style={styles.mergeBannerSub}>Apply every enhancement at once</Text>
            </View>
          </View>
          <Paintbrush size={18} color={colors.primary} strokeWidth={1.5} />
        </TouchableOpacity>

        {/* Merge Result Preview */}
        {mergeResult && (
          <TouchableOpacity style={styles.mergeResultCard} onPress={() => setSelectedLook(mergeResult)} activeOpacity={0.9}>
            <Image source={{ uri: mergeResult.uri }} style={styles.mergeResultImage} resizeMode="cover" />
            <View style={styles.mergeResultOverlay}>
              <View style={styles.mergeResultBadge}>
                <CheckCircle2 size={11} color={colors.bg} strokeWidth={2} />
                <Text style={styles.mergeResultBadgeText}>Complete Look</Text>
              </View>
              <View style={styles.mergeResultActions}>
                <TouchableOpacity style={styles.mergeResultBtn} onPress={() => handleDownload(mergeResult.uri, mergeResult.title)}>
                  <Download size={15} color="#fff" strokeWidth={2} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.mergeResultBtn} onPress={() => handleShare(mergeResult.uri)}>
                  <Share2 size={15} color="#fff" strokeWidth={2} />
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        )}

        {/* Enhancement Cards */}
        <View style={styles.cardsSection}>
          <Text style={styles.cardsSectionTitle}>Individual Enhancements</Text>
          {enhancements.map((enh, i) => {
            const accentColor = colors.primary;
            const generated = generatedLooks.find((l) => l.enhancementIndex === i);
            const isThisPending = pendingIndex === i;

            return (
              <View key={i} style={[styles.enhCard, { borderColor: accentColor + "33" }]}>
                {/* Card header */}
                <View style={[styles.enhCardHeader, { backgroundColor: accentColor + "18" }]}>
                  <View style={[styles.enhNum, { backgroundColor: accentColor + "30" }]}>
                    <Text style={[styles.enhNumText, { color: accentColor }]}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.enhTitle}>{enh.title}</Text>
                    <Text style={styles.enhDesc} numberOfLines={2}>{enh.description}</Text>
                  </View>
                  {generated && (
                    <CheckCircle2 size={20} color={colors.success} strokeWidth={2} />
                  )}
                </View>

                <View style={styles.enhBody}>
                  {/* Items */}
                  <View style={styles.itemsRow}>
                    {enh.items.map((item, j) => (
                      <View key={j} style={[styles.itemChip, { borderColor: accentColor + "44", backgroundColor: accentColor + "10" }]}>
                        <Text style={[styles.itemChipText, { color: accentColor }]}>{item}</Text>
                      </View>
                    ))}
                  </View>

                  {/* Generated preview */}
                  {generated && (
                    <TouchableOpacity style={styles.generatedPreview} onPress={() => setSelectedLook(generated)} activeOpacity={0.85}>
                      <Image source={{ uri: generated.uri }} style={styles.generatedPreviewImage} resizeMode="cover" />
                      <View style={styles.generatedPreviewOverlay}>
                        <Text style={styles.generatedPreviewText}>Tap to view</Text>
                        <View style={styles.generatedPreviewActions}>
                          <TouchableOpacity onPress={() => handleDownload(generated.uri, generated.title)}>
                            <Download size={14} color="#fff" strokeWidth={2} />
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => handleShare(generated.uri)}>
                            <Share2 size={14} color="#fff" strokeWidth={2} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </TouchableOpacity>
                  )}

                  {/* Shop items */}
                  {enh.shopping_items && enh.shopping_items.length > 0 && (
                    <View style={styles.shopBlock}>
                      <View style={styles.shopBlockHeader}>
                        <ShoppingBag size={13} color={colors.primary} strokeWidth={2} />
                        <Text style={styles.shopBlockTitle}>Shop These Items</Text>
                      </View>
                      {enh.shopping_items.map((item, j) => (
                        <View key={j} style={styles.shopRow}>
                          <View style={styles.shopRowLeft}>
                            <Tag size={12} color={accentColor} strokeWidth={2} />
                            <View>
                              <Text style={styles.shopItemName}>{item.name}</Text>
                              <Text style={styles.shopItemType}>{item.type}</Text>
                            </View>
                          </View>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.shopLinks}>
                            {RETAILERS.map((r) => (
                              <TouchableOpacity key={r.name} style={styles.shopLink} onPress={() => Linking.openURL(r.url(item.search_query))}>
                                <Text style={styles.shopLinkText}>{r.name}</Text>
                                <ExternalLink size={8} color={colors.textMuted} strokeWidth={2} />
                              </TouchableOpacity>
                            ))}
                            <TouchableOpacity
                              style={[styles.shopLink, { borderColor: colors.primary + "55", backgroundColor: colors.primary + "12" }]}
                              onPress={() => Linking.openURL(googleShoppingUrl(item.search_query))}
                            >
                              <Text style={[styles.shopLinkText, { color: colors.primary }]}>All</Text>
                              <ExternalLink size={8} color={colors.primary} strokeWidth={2} />
                            </TouchableOpacity>
                          </ScrollView>
                        </View>
                      ))}
                    </View>
                  )}

                  {/* Generate Button */}
                  <TouchableOpacity
                    style={[styles.generateBtn, { borderColor: accentColor + "66", backgroundColor: accentColor + "14" }, isGenerating && styles.disabled]}
                    onPress={async () => {
                      if (!imageBase64 || isGenerating) return;
                      if (!(await ensureCreditsForGeneration())) return;
                      generateMutation.mutate({ enhancement: enh, index: i });
                    }}
                    disabled={isGenerating}
                    activeOpacity={0.8}
                  >
                    {isThisPending ? (
                      <Loader2 size={16} color={accentColor} strokeWidth={1.5} />
                    ) : (
                      <Paintbrush size={16} color={accentColor} strokeWidth={2} />
                    )}
                    <Text style={[styles.generateBtnText, { color: accentColor }]}>
                      {isThisPending ? "Generating..." : generated ? "Regenerate Look" : "Generate This Look"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>

      </ScrollView>

      {/* Pinterest Look Modal */}
      <Modal visible={!!selectedLook} transparent animationType="slide" onRequestClose={() => setSelectedLook(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>{selectedLook?.title}</Text>
              <TouchableOpacity style={styles.modalClose} onPress={() => setSelectedLook(null)}>
                <X size={18} color={colors.textSecondary} strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Before / After */}
              <View style={styles.beforeAfterRow}>
                <View style={styles.beforeAfterCol}>
                  <Image source={{ uri: imageUri }} style={styles.beforeAfterImg} resizeMode="cover" />
                  <View style={styles.baLabel}><Text style={styles.baLabelText}>Before</Text></View>
                </View>
                <View style={styles.baArrow}>
                  <ArrowRight size={16} color={colors.primary} strokeWidth={1.5} />
                </View>
                <View style={styles.beforeAfterCol}>
                  {selectedLook && <Image source={{ uri: selectedLook.uri }} style={styles.beforeAfterImg} resizeMode="cover" />}
                  <View style={[styles.baLabel, { backgroundColor: colors.primary }]}>
                    <Text style={[styles.baLabelText, { color: colors.bg }]}>After</Text>
                  </View>
                </View>
              </View>

              {/* What was added — Pinterest Pins */}
              {selectedLook?.addedItems && selectedLook.addedItems.length > 0 && (
                <View style={styles.pinsSection}>
                  <View style={styles.pinsSectionHeader}>
                    <ListChecks size={13} color={colors.primary} strokeWidth={2} />
                    <Text style={styles.pinsSectionTitle}>What Was Added</Text>
                  </View>
                  <View style={styles.pinsGrid}>
                    {selectedLook.addedItems.map((item, i) => (
                      <View key={i} style={styles.pinRow}>
                        <View style={styles.pin}><Text style={styles.pinNum}>{i + 1}</Text></View>
                        <Text style={styles.pinText}>{item}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* Shop section */}
              {selectedLook?.shoppingItems && selectedLook.shoppingItems.length > 0 && (
                <View style={styles.modalShopSection}>
                  <View style={styles.pinsSectionHeader}>
                    <ShoppingBag size={13} color={colors.primary} strokeWidth={2} />
                    <Text style={styles.pinsSectionTitle}>Shop These Pieces</Text>
                  </View>
                  {selectedLook.shoppingItems.map((item, j) => (
                    <View key={j} style={styles.modalShopItem}>
                      <View style={styles.modalShopItemTop}>
                        <View style={styles.modalShopItemDot} />
                        <View>
                          <Text style={styles.shopItemName}>{item.name}</Text>
                          <Text style={styles.shopItemType}>{item.type}</Text>
                        </View>
                      </View>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                        {RETAILERS.map((r) => (
                          <TouchableOpacity key={r.name} style={styles.shopLink} onPress={() => Linking.openURL(r.url(item.search_query))}>
                            <Text style={styles.shopLinkText}>{r.name}</Text>
                            <ExternalLink size={8} color={colors.textMuted} strokeWidth={2} />
                          </TouchableOpacity>
                        ))}
                        <TouchableOpacity
                          style={[styles.shopLink, { borderColor: colors.primary + "55", backgroundColor: colors.primary + "12" }]}
                          onPress={() => Linking.openURL(googleShoppingUrl(item.search_query))}
                        >
                          <Text style={[styles.shopLinkText, { color: colors.primary }]}>All Stores</Text>
                          <ExternalLink size={8} color={colors.primary} strokeWidth={2} />
                        </TouchableOpacity>
                      </ScrollView>
                    </View>
                  ))}
                </View>
              )}

              {/* Actions */}
              <View style={styles.modalActions}>
                {selectedLook && (
                  <>
                    <TouchableOpacity style={styles.modalActionBtn} onPress={() => handleDownload(selectedLook.uri, selectedLook.title)}>
                      <Download size={15} color={colors.textPrimary} strokeWidth={2} />
                      <Text style={styles.modalActionText}>Save</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.modalActionBtn} onPress={() => handleShare(selectedLook.uri)}>
                      <Share2 size={15} color={colors.textPrimary} strokeWidth={2} />
                      <Text style={styles.modalActionText}>Share</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <PremiumPaywallModal
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onSuccess={() => setShowPaywall(false)}
      />

      <MagicalLoader
        text={mergeMutation.isPending ? "Merging all styles..." : `Generating ${pendingIndex !== null && enhancements[pendingIndex] ? enhancements[pendingIndex].title : "look"}...`}
        fullScreen
        visible={isGenerating}
      />
    </SafeAreaView>
  );
}

function createstylesStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: colors.separator,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder,
    alignItems: "center", justifyContent: "center",
  },
  headerTitle: { fontSize: 16, fontWeight: "700" as const, color: colors.textPrimary },
  headerBadge: {
    flexDirection: "row", alignItems: "center", gap: 5,
    backgroundColor: colors.primary + "18", borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 5,
    borderWidth: 1, borderColor: colors.primary + "33",
  },
  headerBadgeText: { fontSize: 13, fontWeight: "800" as const, color: colors.primary },

  creditBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 4,
    marginTop: 5,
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

  scrollContent: { paddingBottom: 48, gap: 0 },

  // Merge Banner
  mergeBanner: {
    margin: 16, borderRadius: 18, padding: 18,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.primary + "33",
  },
  merging: { opacity: 0.5 },
  mergeBannerLeft: { flexDirection: "row", alignItems: "center", gap: 14 },
  mergeIcon: {
    width: 42, height: 42, borderRadius: 12,
    backgroundColor: colors.primary + "18", alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: colors.primary + "33",
  },
  mergeBannerTitle: { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary },
  mergeBannerSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },

  mergeResultCard: {
    marginHorizontal: 16, marginBottom: 16, borderRadius: 18, overflow: "hidden",
    height: 260, position: "relative",
  },
  mergeResultImage: { width: "100%", height: "100%" },
  mergeResultOverlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.35)",
    flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between",
    padding: 14,
  },
  mergeResultBadge: {
    flexDirection: "row", alignItems: "center", gap: 5,
    backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
  },
  mergeResultBadgeText: { fontSize: 12, fontWeight: "700" as const, color: "#fff" },
  mergeResultActions: { flexDirection: "row", gap: 8 },
  mergeResultBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center",
  },

  cardsSection: { gap: 14, paddingHorizontal: 16 },
  cardsSectionTitle: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2, marginBottom: 4 },

  enhCard: {
    backgroundColor: colors.card, borderRadius: 18,
    borderWidth: 1, overflow: "hidden",
  },
  enhCardHeader: {
    flexDirection: "row", alignItems: "center", gap: 12,
    padding: 16,
  },
  enhNum: {
    width: 32, height: 32, borderRadius: 10,
    alignItems: "center", justifyContent: "center", flexShrink: 0,
  },
  enhNumText: { fontSize: 14, fontWeight: "800" as const },
  enhTitle: { fontSize: 15, fontWeight: "700" as const, color: colors.textPrimary },
  enhDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 2, lineHeight: 17 },

  enhBody: { padding: 14, gap: 12 },
  itemsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  itemChip: {
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 10, borderWidth: 1,
  },
  itemChipText: { fontSize: 12, fontWeight: "600" as const },

  generatedPreview: { borderRadius: 14, overflow: "hidden", height: 180, position: "relative" },
  generatedPreviewImage: { width: "100%", height: "100%" },
  generatedPreviewOverlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.28)",
    flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between",
    padding: 10,
  },
  generatedPreviewText: { fontSize: 12, color: "#fff", fontWeight: "600" as const },
  generatedPreviewActions: { flexDirection: "row", gap: 10 },

  shopBlock: {
    backgroundColor: colors.surface, borderRadius: 12,
    padding: 12, gap: 10, borderWidth: 1, borderColor: colors.separator,
  },
  shopBlockHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  shopBlockTitle: { fontSize: 12, fontWeight: "700" as const, color: colors.primary },
  shopRow: { paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.separator, gap: 6 },
  shopRowLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  shopItemName: { fontSize: 13, fontWeight: "600" as const, color: colors.textPrimary },
  shopItemType: { fontSize: 11, color: colors.textMuted },
  shopLinks: {},
  shopLink: {
    flexDirection: "row", alignItems: "center", gap: 3,
    paddingHorizontal: 9, paddingVertical: 4, borderRadius: 16,
    borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, marginRight: 5,
  },
  shopLinkText: { fontSize: 10, fontWeight: "700" as const, color: colors.textSecondary },

  generateBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 8, paddingVertical: 13, borderRadius: 12, borderWidth: 1.5,
  },
  generateBtnText: { fontSize: 14, fontWeight: "700" as const },
  disabled: { opacity: 0.38 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingTop: 12, maxHeight: "92%",
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.cardBorder, alignSelf: "center", marginBottom: 16 },
  modalHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, marginBottom: 16 },
  modalTitle: { fontSize: 15, fontWeight: "700" as const, color: colors.textPrimary, flex: 1 },
  modalClose: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },

  beforeAfterRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 8, marginBottom: 16 },
  beforeAfterCol: { flex: 1, borderRadius: 14, overflow: "hidden", position: "relative" },
  beforeAfterImg: { width: "100%", height: 190, backgroundColor: colors.card },
  baArrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  baLabel: { position: "absolute", bottom: 8, left: 8, backgroundColor: "rgba(0,0,0,0.65)", paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  baLabelText: { fontSize: 11, fontWeight: "700" as const, color: colors.textSecondary },

  pinsSection: { marginHorizontal: 16, marginBottom: 14, backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 10, borderWidth: 1, borderColor: colors.cardBorder },
  pinsSectionHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  pinsSectionTitle: { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary },
  pinsGrid: { gap: 8 },
  pinRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  pin: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  pinNum: { fontSize: 11, fontWeight: "800" as const, color: "#fff" },
  pinText: { fontSize: 13, color: colors.textSecondary, flex: 1, lineHeight: 20 },

  modalShopSection: { marginHorizontal: 16, marginBottom: 16, backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 12, borderWidth: 1, borderColor: colors.cardBorder },
  modalShopItem: { paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.separator },
  modalShopItemTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  modalShopItemDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },

  modalActions: { flexDirection: "row", gap: 8, padding: 16, paddingTop: 0 },
  modalActionBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder,
  },
  modalActionText: { fontSize: 13, fontWeight: "600" as const, color: colors.textPrimary },
});
}
