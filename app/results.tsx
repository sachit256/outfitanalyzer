import React, { useMemo, useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Dimensions,
  Platform,
  Alert,
  Linking,
  TextInput,
  KeyboardAvoidingView,
  Modal,
  useWindowDimensions,
  Pressable,
  TouchableWithoutFeedback,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  Star,
  TrendingUp,
  ListChecks,
  Paintbrush,
  Layers,
  Share2,
  Download,
  Scissors,
  ShoppingBag,
  ExternalLink,
  Send,
  MessageSquare,
  Palette,
  Ruler,
  CheckCircle2,
  X,
  Tag,
  ArrowRight,
} from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";
import * as Sharing from "expo-sharing";
import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system";
import MagicalLoader from "@/components/MagicalLoader";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import FullscreenImageModal from "@/components/FullscreenImageModal";
import { useAiCredits } from "@/context/CreditsContext";
import { useMaybeShowInterstitial } from "@/lib/ads/useMaybeShowInterstitial";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";
import { stashEnhancementsPayload } from "@/lib/enhancementsHandoff";
import { ensureSaveToGalleryPermission } from "@/lib/mediaPermissions";
import { RETAILERS, googleShoppingUrl } from "@/lib/retailers";
import { IDENTITY_LOCK_RULES, WEAR_RULES } from "@/lib/imageEdit";
import { stripRorkWatermark } from "@/lib/rorkWatermark";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const { width: SCREEN_W } = Dimensions.get("window");

type Analysis = {
  overall_rating: number;
  style_category: string;
  strengths: string[];
  improvements: string[];
  color_analysis: string;
  fit_analysis: string;
  hairstyle_suggestions: { current_assessment: string; suggestions: string[] };
  alternative_looks: { title: string; description: string; items: string[] }[];
  style_enhancements: {
    title: string;
    description: string;
    items: string[];
    shopping_items: { name: string; type: string; search_query: string }[];
  }[];
};

type GeneratedLook = {
  uri: string;
  title: string;
  description: string;
  prompt?: string;
  addedItems?: string[];
  shoppingItems?: { name: string; type: string; search_query: string }[];
};

const ratingColor = (r: number, colors: AppColors) => {
  if (r >= 8) return colors.success;
  if (r >= 6) return colors.primary;
  if (r >= 4) return colors.warning;
  return colors.accent;
};

const STYLE_TABS = [
  { key: "strengths", label: "Works", icon: CheckCircle2 },
  { key: "improvements", label: "Improve", icon: TrendingUp },
  { key: "color", label: "Color", icon: Palette },
  { key: "fit", label: "Fit", icon: Ruler },
  { key: "hair", label: "Hair", icon: Scissors },
];

export default function ResultsScreen() {
  const styles = useThemedStyles(createstylesStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const [activeTab, setActiveTab] = useState("strengths");
  const [promptText, setPromptText] = useState("");
  const [generatedLooks, setGeneratedLooks] = useState<GeneratedLook[]>([]);
  const [activeImage, setActiveImage] = useState<string>("");
  const [selectedLook, setSelectedLook] = useState<GeneratedLook | null>(null);
  const [heroIntrinsic, setHeroIntrinsic] = useState<{ w: number; h: number } | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [fullscreenImage, setFullscreenImage] = useState<{ uri: string; label?: string } | null>(null);
  const { balance, unlimited, ensureCreditsForGeneration, commitGenerationCredit, refundGenerationCredit } = useAiCredits();
  const maybeShowInterstitial = useMaybeShowInterstitial();
  const scrollRef = useRef<ScrollView>(null);

  const analysis = useMemo(() => {
    if (typeof params.analysis === "string") {
      return JSON.parse(params.analysis) as Analysis;
    }
    return null;
  }, [params.analysis]);

  const imageUri = typeof params.imageUri === "string" ? params.imageUri : "";
  const cachedBase64 = typeof params.imageBase64 === "string" ? params.imageBase64 : null;

  React.useEffect(() => {
    setActiveImage(imageUri);
  }, [imageUri]);

  const displayUri = activeImage || imageUri;
  React.useEffect(() => {
    setHeroIntrinsic(null);
  }, [displayUri]);

  /** Fit width for portrait shots (no side gutters); cap height so the block stays compact on tall photos. */
  const heroDisplayHeight = useMemo(() => {
    const fallbackAr = 4 / 3;
    const ar =
      heroIntrinsic && heroIntrinsic.w > 0 ? heroIntrinsic.h / heroIntrinsic.w : fallbackAr;
    const naturalFullWidth = winW * ar;
    const maxH = Math.min(winH * 0.4, winW * 1.05);
    const minH = winW * 0.42;
    return Math.round(Math.max(minH, Math.min(naturalFullWidth, maxH)));
  }, [heroIntrinsic, winW, winH]);

  const promptMutation = useMutation({
    mutationFn: async ({ userPrompt, imageBase64 }: { userPrompt: string; imageBase64: string }) => {
      interstitialAdService.beginGeneration();
      const prompt = `${IDENTITY_LOCK_RULES}

User request: "${userPrompt}"

Apply ONLY the outfit/clothing/accessory changes the user asked for. Do not alter hair unless asked. The person must look exactly the same, just wearing the requested changes.

${WEAR_RULES}`;

      const response = await fetch("https://toolkit.rork.com/images/edit/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, images: [{ type: "image", image: imageBase64 }], aspectRatio: "3:4" }),
      });
      if (!response.ok) throw new Error("Failed to apply outfit change");
      const data = await response.json();
      const rawUri = `data:${data.image.mimeType};base64,${data.image.base64Data}`;
      return {
        uri: await stripRorkWatermark(rawUri),
        title: `Custom: ${userPrompt}`,
        description: userPrompt,
        prompt: userPrompt,
        addedItems: [userPrompt],
      };
    },
    onSuccess: async (data) => {
      const cleanUri = await stripRorkWatermark(data.uri);
      const look = { ...data, uri: cleanUri };
      setGeneratedLooks((prev) => [look, ...prev]);
      setActiveImage(cleanUri);
      setPromptText("");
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
      if (!isAvailable) return;

      const cleanUri = await stripRorkWatermark(uri);
      if (cleanUri.startsWith("data:")) {
        const base64Data = cleanUri.split(",")[1];
        const fileUri = `${FileSystem.cacheDirectory}style_${Date.now()}.jpg`;
        await FileSystem.writeAsStringAsync(fileUri, base64Data, { encoding: FileSystem.EncodingType.Base64 });
        await Sharing.shareAsync(fileUri);
      } else {
        await Sharing.shareAsync(cleanUri);
      }
    } catch {
      Alert.alert("Error", "Failed to share image");
    }
  };

  const handleDownload = async (uri: string, title: string) => {
    try {
      const cleanUri = await stripRorkWatermark(uri);
      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.href = cleanUri;
        link.download = `${title.replace(/\s+/g, "_")}_${Date.now()}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        if (!(await ensureSaveToGalleryPermission())) return;
        if (cleanUri.startsWith("data:")) {
          const base64Data = cleanUri.split(",")[1];
          const fileUri = `${FileSystem.cacheDirectory}${title.replace(/\s+/g, "_")}_${Date.now()}.jpg`;
          await FileSystem.writeAsStringAsync(fileUri, base64Data, { encoding: FileSystem.EncodingType.Base64 });
          await MediaLibrary.saveToLibraryAsync(fileUri);
        } else {
          await MediaLibrary.saveToLibraryAsync(cleanUri);
        }
        Alert.alert("Saved!", "Image saved to your gallery.");
      }
    } catch {
      Alert.alert("Error", "Failed to download image");
    }
  };

  if (!analysis) {
    return (
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        <Text style={{ color: colors.textSecondary, textAlign: "center", marginTop: 40 }}>No analysis data</Text>
      </SafeAreaView>
    );
  }

  const scoreColor = ratingColor(analysis.overall_rating, colors);
  const isLoading = promptMutation.isPending;

  const submitPrompt = async () => {
    if (!promptText.trim() || !cachedBase64) return;
    if (!(await ensureCreditsForGeneration())) return;
    promptMutation.mutate({ userPrompt: promptText.trim(), imageBase64: cachedBase64 });
  };

  const openFullscreen = (uri: string, label?: string) => {
    if (!uri?.trim()) return;
    setFullscreenImage({ uri, label });
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case "strengths":
        return (
          <View style={styles.tabContent}>
            {analysis.strengths.map((s, i) => (
              <View key={i} style={styles.insightRow}>
                <CheckCircle2 size={14} color={colors.primary} strokeWidth={2} style={{ marginTop: 2 }} />
                <Text style={styles.insightText}>{s}</Text>
              </View>
            ))}
          </View>
        );
      case "improvements":
        return (
          <View style={styles.tabContent}>
            {analysis.improvements.map((s, i) => (
              <View key={i} style={styles.insightRow}>
                <TrendingUp size={14} color={colors.primary} strokeWidth={2} style={{ marginTop: 2 }} />
                <Text style={styles.insightText}>{s}</Text>
              </View>
            ))}
          </View>
        );
      case "color":
        return (
          <View style={styles.tabContent}>
            <Text style={styles.insightBlock}>{analysis.color_analysis}</Text>
          </View>
        );
      case "fit":
        return (
          <View style={styles.tabContent}>
            <Text style={styles.insightBlock}>{analysis.fit_analysis}</Text>
          </View>
        );
      case "hair":
        return (
          <View style={styles.tabContent}>
            <Text style={styles.insightBlock}>{analysis.hairstyle_suggestions.current_assessment}</Text>
            <View style={styles.hairDivider} />
            <Text style={styles.hairSubLabel}>STYLE IDEAS</Text>
            {analysis.hairstyle_suggestions.suggestions.map((s, i) => (
              <View key={i} style={styles.insightRow}>
                <Scissors size={13} color={colors.primary} strokeWidth={2} style={{ marginTop: 2 }} />
                <Text style={styles.insightText}>{s}</Text>
              </View>
            ))}
          </View>
        );
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={20} color={colors.textPrimary} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Style Analysis</Text>
        <View style={styles.headerRight} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={[styles.scrollContent, { paddingBottom: 48 + insets.bottom }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

          {/* Hero — tap photo to view full size */}
          <View style={[styles.heroPhotoWrap, { width: winW, height: heroDisplayHeight }]}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => openFullscreen(displayUri, "Your outfit")}
              accessibilityRole="button"
              accessibilityLabel="View full size outfit photo"
            >
              <View style={styles.heroPhotoInner} pointerEvents="none">
                <Image
                  source={{ uri: displayUri }}
                  style={styles.heroPhotoBackdrop}
                  resizeMode="cover"
                  blurRadius={Platform.OS === "ios" ? 28 : 18}
                />
                <Image
                  source={{ uri: displayUri }}
                  style={styles.heroPhoto}
                  resizeMode="contain"
                  onLoad={(e) => {
                    const { width: iw, height: ih } = e.nativeEvent.source;
                    if (iw > 0 && ih > 0) setHeroIntrinsic({ w: iw, h: ih });
                  }}
                />
                <View style={styles.imageOverlay}>
                  <View style={styles.categoryChip}>
                    <Text style={styles.categoryText}>{analysis.style_category}</Text>
                  </View>
                  <View style={styles.expandHint}>
                    <Text style={styles.expandHintText}>Tap to enlarge</Text>
                  </View>
                </View>
              </View>
            </Pressable>
            {activeImage !== imageUri && (
              <TouchableOpacity
                style={styles.resetBtn}
                onPress={() => setActiveImage(imageUri)}
                accessibilityLabel="Show original outfit photo"
              >
                <Text style={styles.resetText}>Original</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.body}>

            {/* Outfit Editor */}
            <View style={styles.section}>
              <View style={styles.sectionLabel}>
                <View style={styles.labelDot} />
                <Text style={styles.sectionLabelText}>OUTFIT EDITOR</Text>
              </View>

              <View style={styles.promptCard}>
                <View style={styles.promptHeader}>
                  <MessageSquare size={16} color={colors.primary} strokeWidth={1.5} />
                  <Text style={styles.promptTitle}>Restyle with AI</Text>
                  {!unlimited && (
                    <View style={styles.creditsPill}>
                      <Text style={styles.creditsPillTxt}>{balance} left</Text>
                    </View>
                  )}
                </View>
                <View style={styles.promptInputRow}>
                  <TextInput
                    style={styles.promptInput}
                    placeholder='e.g. "add a leather jacket", "all black look"'
                    placeholderTextColor={colors.textMuted}
                    value={promptText}
                    onChangeText={setPromptText}
                    returnKeyType="send"
                    onSubmitEditing={submitPrompt}
                    editable={!isLoading}
                  />
                  <TouchableOpacity
                    style={[styles.sendBtn, (!promptText.trim() || isLoading) && styles.disabled]}
                    onPress={submitPrompt}
                    disabled={!promptText.trim() || isLoading}
                  >
                    <Send size={16} color={colors.bg} strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Generated Looks — Pinterest Style */}
              {generatedLooks.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.looksScroll} contentContainerStyle={styles.looksScrollContent}>
                  {generatedLooks.map((look, i) => (
                    <TouchableOpacity
                      key={i}
                      style={styles.lookCard}
                      onPress={() => {
                        setActiveImage(look.uri);
                        setSelectedLook(look);
                      }}
                      activeOpacity={0.85}
                    >
                      <Image
                        source={{ uri: look.uri }}
                        style={styles.lookCardImage}
                        resizeMode="contain"
                        pointerEvents="none"
                      />
                      <View style={styles.lookCardBadge}>
                        <Layers size={10} color={colors.bg} strokeWidth={2} />
                      </View>
                      <View style={styles.lookCardFooter}>
                        <Text style={styles.lookCardLabel} numberOfLines={1}>{look.prompt || look.title}</Text>
                        <View style={styles.lookCardActions}>
                          <TouchableOpacity onPress={() => handleDownload(look.uri, look.title)}>
                            <Download size={13} color={colors.textMuted} strokeWidth={2} />
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => handleShare(look.uri)}>
                            <Share2 size={13} color={colors.textMuted} strokeWidth={2} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </View>

            {/* Style Report — Compact Tabs */}
            <View style={styles.section}>
              <View style={styles.sectionLabel}>
                <View style={styles.labelDot} />
                <Text style={styles.sectionLabelText}>STYLE REPORT</Text>
              </View>

              <View style={styles.reportCard}>
                {/* Metric Row */}
                <View style={styles.metricRow}>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricValue}>{analysis.overall_rating}<Text style={styles.metricSuffix}>/10</Text></Text>
                    <Text style={styles.metricLabel}>Score</Text>
                  </View>
                  <View style={[styles.metricBox, { flex: 2 }]}>
                    <Text style={styles.metricCategory} numberOfLines={2}>{analysis.style_category}</Text>
                    <Text style={styles.metricLabel}>Style Category</Text>
                  </View>
                </View>

                {/* Tabs */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabsRow}>
                  {STYLE_TABS.map((tab) => {
                    const IconComp = tab.icon;
                    const isActive = activeTab === tab.key;
                    return (
                      <TouchableOpacity
                        key={tab.key}
                        style={[styles.tab, isActive && styles.tabActive]}
                        onPress={() => setActiveTab(tab.key)}
                        activeOpacity={0.75}
                      >
                        <IconComp size={13} color={isActive ? colors.primary : colors.textMuted} strokeWidth={2} />
                        <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>{tab.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Tab content */}
                {renderTabContent()}
              </View>
            </View>

            {/* AI Enhancements CTA */}
            <View style={styles.section}>
              <View style={styles.sectionLabel}>
                <View style={styles.labelDot} />
                <Text style={styles.sectionLabelText}>AI ENHANCEMENTS</Text>
              </View>

              <TouchableOpacity
                style={styles.enhCta}
                onPress={() => {
                  const hid = stashEnhancementsPayload({
                    analysis,
                    imageBase64: cachedBase64 || "",
                    imageUri,
                  });
                  router.push({ pathname: "/enhancements" as any, params: { hid } });
                }}
                activeOpacity={0.85}
              >
                <View style={styles.enhCtaLeft}>
                  <ListChecks size={24} color={colors.primary} strokeWidth={1.5} />
                  <View>
                    <Text style={styles.enhCtaTitle}>Explore AI Looks</Text>
                    <Text style={styles.enhCtaSubtitle}>{analysis.style_enhancements.length} enhancement ideas ready</Text>
                  </View>
                </View>
                <ArrowRight size={18} color={colors.primary} strokeWidth={2} />
              </TouchableOpacity>

              {/* Alternative looks preview */}
              <View style={styles.altRow}>
                {analysis.alternative_looks.map((look, i) => (
                  <View key={i} style={styles.altChip}>
                    <Text style={styles.altChipNum}>{i + 1}</Text>
                    <Text style={styles.altChipText} numberOfLines={1}>{look.title}</Text>
                  </View>
                ))}
              </View>
            </View>

            <TouchableOpacity style={styles.analyzeAgainBtn} onPress={() => router.back()}>
              <Text style={styles.analyzeAgainText}>Analyze Another Outfit</Text>
            </TouchableOpacity>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Pinterest Look Modal — hidden while fullscreen viewer is open */}
      <Modal
        visible={!!selectedLook && !fullscreenImage}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedLook(null)}
      >
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback onPress={() => setSelectedLook(null)} accessibilityRole="button">
            <View style={styles.modalBackdrop} />
          </TouchableWithoutFeedback>
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{selectedLook?.prompt || selectedLook?.title}</Text>
              <TouchableOpacity style={styles.modalClose} onPress={() => setSelectedLook(null)}>
                <X size={18} color={colors.textSecondary} strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Before/After — tap either photo for full screen */}
              <Text style={styles.tapPhotoHint}>Tap a photo to view it full size</Text>
              <View style={styles.beforeAfterRow}>
                <TouchableOpacity
                  style={styles.beforeAfterItem}
                  activeOpacity={0.9}
                  onPress={() => openFullscreen(imageUri, "Before")}
                >
                  <Image
                    source={{ uri: imageUri }}
                    style={styles.beforeAfterImage}
                    resizeMode="contain"
                    pointerEvents="none"
                  />
                  <View style={styles.beforeAfterLabel}><Text style={styles.beforeAfterLabelText}>Before</Text></View>
                </TouchableOpacity>
                <View style={styles.beforeAfterArrow}>
                  <ArrowRight size={16} color={colors.primary} strokeWidth={1.5} />
                </View>
                <TouchableOpacity
                  style={styles.beforeAfterItem}
                  activeOpacity={0.9}
                  onPress={() =>
                    selectedLook && openFullscreen(selectedLook.uri, "After")
                  }
                  disabled={!selectedLook}
                >
                  {selectedLook && (
                    <Image
                      source={{ uri: selectedLook.uri }}
                      style={styles.beforeAfterImage}
                      resizeMode="contain"
                      pointerEvents="none"
                    />
                  )}
                  <View style={[styles.beforeAfterLabel, { backgroundColor: colors.primary }]}>
                    <Text style={[styles.beforeAfterLabelText, { color: colors.bg }]}>After</Text>
                  </View>
                </TouchableOpacity>
              </View>

              {/* What was added */}
              {selectedLook?.addedItems && selectedLook.addedItems.length > 0 && (
                <View style={styles.addedSection}>
                  <View style={styles.addedHeader}>
                    <ListChecks size={14} color={colors.primary} strokeWidth={2} />
                    <Text style={styles.addedTitle}>What Changed</Text>
                  </View>
                  {selectedLook.addedItems.map((item, i) => (
                    <View key={i} style={styles.addedItem}>
                      <View style={styles.addedPin}><Text style={styles.addedPinText}>{i + 1}</Text></View>
                      <Text style={styles.addedItemText}>{item}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Shopping */}
              {selectedLook?.shoppingItems && selectedLook.shoppingItems.length > 0 && (
                <View style={styles.shopSection}>
                  <View style={styles.shopHeader}>
                    <ShoppingBag size={14} color={colors.primary} strokeWidth={2} />
                    <Text style={styles.shopTitle}>Shop These Items</Text>
                  </View>
                  {selectedLook.shoppingItems.map((item, j) => (
                    <View key={j} style={styles.shopItem}>
                      <View style={styles.shopItemTop}>
                        <Tag size={13} color={colors.primary} strokeWidth={2} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.shopItemName}>{item.name}</Text>
                          <Text style={styles.shopItemType}>{item.type}</Text>
                        </View>
                      </View>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.retailerScroll}>
                        {RETAILERS.map((r) => (
                          <TouchableOpacity key={r.name} style={styles.retailerPill} onPress={() => Linking.openURL(r.url(item.search_query))}>
                            <Text style={styles.retailerPillText}>{r.name}</Text>
                            <ExternalLink size={9} color={colors.textMuted} strokeWidth={2} />
                          </TouchableOpacity>
                        ))}
                        <TouchableOpacity style={[styles.retailerPill, { borderColor: colors.primary + "55", backgroundColor: colors.primary + "15" }]} onPress={() => Linking.openURL(googleShoppingUrl(item.search_query))}>
                          <Text style={[styles.retailerPillText, { color: colors.primary }]}>All Stores</Text>
                          <ExternalLink size={9} color={colors.primary} strokeWidth={2} />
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
                      <Download size={16} color={colors.textPrimary} strokeWidth={2} />
                      <Text style={styles.modalActionText}>Save</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.modalActionBtn} onPress={() => handleShare(selectedLook.uri)}>
                      <Share2 size={16} color={colors.textPrimary} strokeWidth={2} />
                      <Text style={styles.modalActionText}>Share</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.modalActionBtn, { flex: 1, backgroundColor: colors.primary, borderColor: colors.primary }]} onPress={() => { setActiveImage(selectedLook.uri); setSelectedLook(null); }}>
                      <Text style={[styles.modalActionText, { color: colors.bg, fontWeight: "700" }]}>Set as Main</Text>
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

      <FullscreenImageModal
        visible={!!fullscreenImage}
        uri={fullscreenImage?.uri ?? null}
        label={fullscreenImage?.label}
        onClose={() => setFullscreenImage(null)}
      />

      <MagicalLoader text={`Applying "${promptText || "change"}"...`} fullScreen visible={isLoading} />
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
  headerRight: { width: 36 },

  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 48 },

  heroPhotoWrap: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  heroPhotoInner: {
    ...StyleSheet.absoluteFillObject,
  },
  heroPhotoBackdrop: {
    ...StyleSheet.absoluteFillObject,
    transform: [{ scale: 1.12 }],
  },
  heroPhoto: { ...StyleSheet.absoluteFillObject, zIndex: 1 },
  imageOverlay: {
    position: "absolute", bottom: 14, left: 14, right: 14,
    zIndex: 2,
    flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end",
  },
  categoryChip: {
    backgroundColor: "rgba(0,0,0,0.75)", borderWidth: 1,
    borderColor: colors.primary + "44", borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 7,
  },
  categoryText: { fontSize: 12, fontWeight: "700" as const, color: colors.primary },
  expandHint: {
    backgroundColor: colors.overlayScrim,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  expandHintText: {
    fontSize: 11,
    fontWeight: "600" as const,
    color: colors.textSecondary,
  },
  ratingChip: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20,
  },
  ratingChipText: { fontSize: 13, fontWeight: "800" as const, color: colors.bg },
  resetBtn: {
    position: "absolute", top: 12, right: 12,
    zIndex: 3,
    backgroundColor: "rgba(0,0,0,0.65)", paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder,
  },
  resetText: { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary },

  body: { paddingHorizontal: 16, paddingTop: 20, gap: 24 },
  section: { gap: 12 },
  sectionLabel: { flexDirection: "row", alignItems: "center", gap: 8 },
  labelDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary },
  sectionLabelText: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2 },

  // Prompt
  promptCard: {
    backgroundColor: colors.card, borderRadius: 16,
    borderWidth: 1, borderColor: colors.cardBorder, padding: 14, gap: 10,
  },
  promptHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  promptTitle: { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
  creditsPill: {
    marginLeft: "auto" as const,
    backgroundColor: colors.primary + "1A", borderWidth: 1, borderColor: colors.primary + "44",
    borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2,
  },
  creditsPillTxt: { fontSize: 9, fontWeight: "800" as const, color: colors.primary, letterSpacing: 0.4 },
  promptInputRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  promptInput: {
    flex: 1, backgroundColor: colors.surface, borderWidth: 1,
    borderColor: colors.cardBorder, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, color: colors.textPrimary,
  },
  sendBtn: {
    width: 44, height: 44, borderRadius: 11,
    backgroundColor: colors.primary, alignItems: "center", justifyContent: "center",
  },
  disabled: { opacity: 0.38 },

  // Looks scroll
  looksScroll: { marginTop: 4 },
  looksScrollContent: { paddingRight: 4, gap: 10, flexDirection: "row" },
  lookCard: { width: 120, borderRadius: 14, overflow: "hidden", backgroundColor: colors.imagePlaceholder },
  lookCardImage: { width: 120, height: 160, backgroundColor: colors.imagePlaceholder },
  lookCardBadge: {
    position: "absolute", top: 8, right: 8,
    backgroundColor: colors.primary, borderRadius: 8,
    width: 22, height: 22, alignItems: "center", justifyContent: "center",
  },
  lookCardFooter: { padding: 8, gap: 4 },
  lookCardLabel: { fontSize: 11, color: colors.textSecondary, fontWeight: "500" as const },
  lookCardActions: { flexDirection: "row", gap: 10 },

  // Report Card
  reportCard: {
    backgroundColor: colors.card, borderRadius: 18,
    borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden",
  },
  metricRow: {
    flexDirection: "row", gap: 1,
    borderBottomWidth: 1, borderBottomColor: colors.separator,
  },
  metricBox: {
    flex: 1, padding: 14, alignItems: "center",
    borderWidth: 0, borderRightWidth: 1, borderColor: colors.separator,
  },
  metricValue: { fontSize: 26, fontWeight: "800" as const, lineHeight: 30, color: colors.primary },
  metricSuffix: { fontSize: 14, fontWeight: "600" as const, color: colors.primary },
  metricCategory: { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary, textAlign: "center", lineHeight: 18 },
  metricLabel: { fontSize: 10, color: colors.textMuted, fontWeight: "600" as const, letterSpacing: 1, marginTop: 2 },

  tabsScroll: { borderBottomWidth: 1, borderBottomColor: colors.separator },
  tabsRow: { flexDirection: "row", gap: 6, paddingHorizontal: 12, paddingVertical: 10 },
  tab: {
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
    borderWidth: 1, borderColor: colors.separator, backgroundColor: "transparent",
  },
  tabActive: { backgroundColor: colors.primary + "18", borderColor: colors.primary + "44" },
  tabLabel: { fontSize: 12, fontWeight: "700" as const, color: colors.textMuted },
  tabLabelActive: { color: colors.primary },

  tabContent: { padding: 14, gap: 8 },
  insightRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  insightText: { fontSize: 13, color: colors.textSecondary, lineHeight: 20, flex: 1 },
  insightBlock: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
  hairDivider: { height: 1, backgroundColor: colors.separator, marginVertical: 6 },
  hairSubLabel: { fontSize: 10, fontWeight: "700" as const, color: colors.textMuted, letterSpacing: 1.5, marginBottom: 4 },

  // Enhancements CTA
  enhCta: {
    backgroundColor: colors.card, borderRadius: 16,
    borderWidth: 1, borderColor: colors.primary + "33",
    padding: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
  },
  enhCtaLeft: { flexDirection: "row", alignItems: "center", gap: 14 },
  enhCtaTitle: { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary },
  enhCtaSubtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },

  altRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  altChip: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: colors.card, borderRadius: 12,
    borderWidth: 1, borderColor: colors.cardBorder,
    paddingHorizontal: 10, paddingVertical: 6,
  },
  altChipNum: { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted },
  altChipText: { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary },

  analyzeAgainBtn: {
    borderWidth: 1.5, borderColor: colors.cardBorder, borderRadius: 14,
    paddingVertical: 16, alignItems: "center", marginTop: 4,
  },
  analyzeAgainText: { fontSize: 15, fontWeight: "700" as const, color: colors.textSecondary },

  // Modal
  modalOverlay: { flex: 1, justifyContent: "flex-end" },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.7)",
  },
  modalSheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingTop: 12, maxHeight: "92%",
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.cardBorder, alignSelf: "center", marginBottom: 16 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, marginBottom: 16 },
  modalTitle: { fontSize: 15, fontWeight: "700" as const, color: colors.textPrimary, flex: 1 },
  modalClose: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },

  tapPhotoHint: {
    fontSize: 11,
    color: colors.textMuted,
    textAlign: "center",
    marginBottom: 10,
    letterSpacing: 0.2,
  },

  beforeAfterRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 8, marginBottom: 16 },
  beforeAfterItem: { flex: 1, position: "relative", borderRadius: 14, overflow: "hidden", backgroundColor: colors.imagePlaceholder },
  beforeAfterImage: {
    width: "100%",
    height: Math.min(300, Math.round((((SCREEN_W - 56) / 2) * 4) / 3)),
    backgroundColor: colors.imagePlaceholder,
  },
  beforeAfterArrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  beforeAfterLabel: {
    position: "absolute", bottom: 8, left: 8,
    backgroundColor: "rgba(0,0,0,0.65)", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
  },
  beforeAfterLabelText: { fontSize: 11, fontWeight: "700" as const, color: colors.textSecondary },

  addedSection: { marginHorizontal: 16, marginBottom: 16, backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 10, borderWidth: 1, borderColor: colors.cardBorder },
  addedHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  addedTitle: { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary },
  addedItem: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  addedPin: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", flexShrink: 0,
  },
  addedPinText: { fontSize: 11, fontWeight: "800" as const, color: "#fff" },
  addedItemText: { fontSize: 13, color: colors.textSecondary, flex: 1, lineHeight: 20 },

  shopSection: { marginHorizontal: 16, marginBottom: 16, backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 12, borderWidth: 1, borderColor: colors.cardBorder },
  shopHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  shopTitle: { fontSize: 13, fontWeight: "700" as const, color: colors.primary },
  shopItem: { gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.separator },
  shopItemTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  shopItemName: { fontSize: 13, fontWeight: "600" as const, color: colors.textPrimary },
  shopItemType: { fontSize: 11, color: colors.textMuted },
  retailerScroll: { marginTop: 2 },
  retailerPill: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20,
    borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.surface, marginRight: 6,
  },
  retailerPillText: { fontSize: 11, fontWeight: "700" as const, color: colors.textSecondary },

  modalActions: { flexDirection: "row", gap: 8, padding: 16, paddingTop: 0 },
  modalActionBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder,
  },
  modalActionText: { fontSize: 13, fontWeight: "600" as const, color: colors.textPrimary },
});
}
