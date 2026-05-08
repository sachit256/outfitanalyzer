import React, { useMemo, useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  Image,
  Dimensions,
  Platform,
  Alert,
  Linking,
  TextInput,
  KeyboardAvoidingView,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  Star,
  TrendingUp,
  Lightbulb,
  Sparkles,
  Wand2,
  Share2,
  Download,
  Scissors,
  ShoppingBag,
  ExternalLink,
  Send,
  MessageSquare,
  Palette,
  Ruler,
  ChevronRight,
} from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";
import * as Sharing from "expo-sharing";
import * as MediaLibrary from "expo-media-library";
import { File, Paths } from "expo-file-system";
import MagicalLoader from "@/components/MagicalLoader";
import Accordion from "@/components/Accordion";
import colors from "@/constants/colors";

const { width } = Dimensions.get("window");

type Analysis = {
  overall_rating: number;
  style_category: string;
  strengths: string[];
  improvements: string[];
  color_analysis: string;
  fit_analysis: string;
  hairstyle_suggestions: {
    current_assessment: string;
    suggestions: string[];
  };
  alternative_looks: {
    title: string;
    description: string;
    items: string[];
  }[];
  style_enhancements: {
    title: string;
    description: string;
    items: string[];
    shopping_items: {
      name: string;
      type: string;
      search_query: string;
    }[];
  }[];
};

type EnhancedImage = {
  uri: string;
  title: string;
  description: string;
  prompt?: string;
};

type RetailerLink = {
  name: string;
  color: string;
  url: (query: string) => string;
};

const RETAILERS: RetailerLink[] = [
  { name: "ASOS", color: "#2C2C2C", url: (q) => `https://www.asos.com/search/?q=${encodeURIComponent(q)}` },
  { name: "Zara", color: "#1A1A1A", url: (q) => `https://www.zara.com/us/en/search?searchTerm=${encodeURIComponent(q)}` },
  { name: "H&M", color: "#CC0000", url: (q) => `https://www2.hm.com/en_us/search-results.html?q=${encodeURIComponent(q)}` },
  { name: "Amazon", color: "#FF9900", url: (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}+fashion` },
];

const ratingColor = (r: number) => {
  if (r >= 8) return colors.success;
  if (r >= 6) return colors.primary;
  if (r >= 4) return colors.warning;
  return colors.accent;
};

export default function ResultsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [enhancedImages, setEnhancedImages] = useState<EnhancedImage[]>([]);
  const [promptText, setPromptText] = useState("");
  const [promptImages, setPromptImages] = useState<EnhancedImage[]>([]);
  const scrollRef = useRef<ScrollView>(null);

  const analysis = useMemo(() => {
    if (typeof params.analysis === "string") {
      return JSON.parse(params.analysis) as Analysis;
    }
    return null;
  }, [params.analysis]);

  const imageUri = typeof params.imageUri === "string" ? params.imageUri : "";
  const cachedBase64 = typeof params.imageBase64 === "string" ? params.imageBase64 : null;

  const [activeImage, setActiveImage] = useState<string>(imageUri);

  const enhanceImageMutation = useMutation({
    mutationFn: async ({
      enhancement,
      imageBase64,
    }: {
      enhancement: { title: string; description: string; items: string[] };
      imageBase64: string;
    }) => {
      const prompt = `ABSOLUTE PRIORITY: DO NOT MODIFY THE PERSON'S FACE IN ANY WAY. The face MUST remain 100% identical — same features, same skin tone, same face structure.

Your ONLY task: Add these items/changes to the outfit: ${enhancement.items.join(", ")}. ${enhancement.description}.

STRICT RULES:
- Face = UNTOUCHABLE. Zero face modifications.
- For hairstyle: change ONLY hair, NOT face/forehead/facial features.
- Add accessories/items to body/outfit only.
- Person must be instantly recognizable as the exact same individual.`;

      const response = await fetch("https://toolkit.rork.com/images/edit/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          images: [{ type: "image", image: imageBase64 }],
          aspectRatio: "3:4",
        }),
      });

      if (!response.ok) throw new Error("Failed to enhance image");
      const data = await response.json();
      return {
        uri: `data:${data.image.mimeType};base64,${data.image.base64Data}`,
        title: enhancement.title,
        description: enhancement.description,
      };
    },
    onSuccess: (data) => {
      setEnhancedImages((prev) => [...prev, data]);
      setActiveImage(data.uri);
    },
  });

  const promptMutation = useMutation({
    mutationFn: async ({ userPrompt, imageBase64 }: { userPrompt: string; imageBase64: string }) => {
      const prompt = `ABSOLUTE PRIORITY: DO NOT MODIFY THE PERSON'S FACE IN ANY WAY. Face must remain 100% identical — same features, skin tone, structure, and everything about the face stays untouched.

User request: "${userPrompt}"

Apply ONLY the outfit/clothing/accessory changes the user asked for. Do not alter face, hair (unless specifically asked), or body proportions. The person must look exactly the same, just with the clothing changes applied.

RULES:
- Zero face modifications.
- Only change what was explicitly requested.
- Person must be instantly recognizable as the same individual.`;

      const response = await fetch("https://toolkit.rork.com/images/edit/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          images: [{ type: "image", image: imageBase64 }],
          aspectRatio: "3:4",
        }),
      });

      if (!response.ok) throw new Error("Failed to apply outfit change");
      const data = await response.json();
      return {
        uri: `data:${data.image.mimeType};base64,${data.image.base64Data}`,
        title: `Custom: ${userPrompt}`,
        description: userPrompt,
        prompt: userPrompt,
      };
    },
    onSuccess: (data) => {
      setPromptImages((prev) => [data, ...prev]);
      setActiveImage(data.uri);
      setPromptText("");
    },
  });

  const mergeAllMutation = useMutation({
    mutationFn: async ({ imageBase64 }: { imageBase64: string }) => {
      if (!analysis) throw new Error("No analysis data");
      const allEnhancements = analysis.style_enhancements.map((e) => e.items.join(", ")).join(", ");

      const prompt = `ABSOLUTE PRIORITY: The person's FACE must remain 100% IDENTICAL. DO NOT change facial features, skin tone, or face structure in ANY way.

Apply ALL these enhancements together: ${allEnhancements}.

STRICT RULES:
- ZERO face modifications.
- Combine all accessories, jewelry, and hairstyle changes harmoniously.
- For hair: change style only, never face/forehead.`;

      const response = await fetch("https://toolkit.rork.com/images/edit/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          images: [{ type: "image", image: imageBase64 }],
          aspectRatio: "3:4",
        }),
      });

      if (!response.ok) throw new Error("Failed to merge styles");
      const data = await response.json();
      return {
        uri: `data:${data.image.mimeType};base64,${data.image.base64Data}`,
        title: "Complete Style Transformation",
        description: "All enhancements merged into one look",
      };
    },
    onSuccess: (data) => {
      setEnhancedImages((prev) => [data, ...prev]);
      setActiveImage(data.uri);
    },
  });

  const handleEnhance = (enhancement: { title: string; description: string; items: string[] }) => {
    if (!cachedBase64) { Alert.alert("Error", "Image not ready. Please try again."); return; }
    enhanceImageMutation.mutate({ enhancement, imageBase64: cachedBase64 });
  };

  const handlePromptSubmit = () => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    if (!cachedBase64) { Alert.alert("Error", "Image not ready. Please try again."); return; }
    promptMutation.mutate({ userPrompt: trimmed, imageBase64: cachedBase64 });
  };

  const handleMergeAll = () => {
    if (!cachedBase64) { Alert.alert("Error", "Image not ready. Please try again."); return; }
    mergeAllMutation.mutate({ imageBase64: cachedBase64 });
  };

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
    } catch {
      Alert.alert("Error", "Failed to share image");
    }
  };

  const handleDownload = async (uri: string, title: string) => {
    try {
      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.href = uri;
        link.download = `${title.replace(/\s+/g, "_")}_${Date.now()}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        Alert.alert("Success", "Image downloaded!");
      } else {
        const { status } = await MediaLibrary.requestPermissionsAsync();
        if (status !== "granted") { Alert.alert("Permission Required", "Grant permission to save images"); return; }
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
    } catch {
      Alert.alert("Error", "Failed to download image");
    }
  };

  if (!analysis) {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={{ color: colors.textSecondary, textAlign: "center", marginTop: 40 }}>No analysis data available</Text>
      </SafeAreaView>
    );
  }

  const isLoading = enhanceImageMutation.isPending || mergeAllMutation.isPending || promptMutation.isPending;
  const loaderText = promptMutation.isPending
    ? `Applying "${promptText || "change"}"...`
    : enhanceImageMutation.isPending
    ? "Generating enhanced look..."
    : "Merging all styles...";

  const scoreColor = ratingColor(analysis.overall_rating);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={20} color={colors.textPrimary} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Style Analysis</Text>
        <View style={styles.headerRight}>
          <View style={[styles.scorePill, { borderColor: scoreColor + "55", backgroundColor: scoreColor + "18" }]}>
            <Star size={12} color={scoreColor} fill={scoreColor} strokeWidth={1.5} />
            <Text style={[styles.scorePillText, { color: scoreColor }]}>{analysis.overall_rating}/10</Text>
          </View>
        </View>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.imageSection}>
            <Image source={{ uri: activeImage }} style={styles.mainImage} resizeMode="cover" />
            <View style={styles.imageOverlay}>
              <View style={[styles.categoryChip, { borderColor: colors.primary + "55" }]}>
                <Text style={styles.categoryText}>{analysis.style_category}</Text>
              </View>
              <View style={[styles.ratingChip, { backgroundColor: scoreColor }]}>
                <Star size={14} color={colors.bg} fill={colors.bg} strokeWidth={2} />
                <Text style={styles.ratingChipText}>{analysis.overall_rating}/10</Text>
              </View>
            </View>
            {activeImage !== imageUri && (
              <TouchableOpacity style={styles.resetImageBtn} onPress={() => setActiveImage(imageUri)}>
                <Text style={styles.resetImageText}>View Original</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.body}>

            {/* Prompt-based outfit change */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionLabel}>
                <View style={[styles.labelDot, { backgroundColor: colors.accent }]} />
                <Text style={styles.sectionLabelText}>OUTFIT EDITOR</Text>
              </View>
              <View style={styles.promptCard}>
                <View style={styles.promptHeader}>
                  <MessageSquare size={18} color={colors.accent} strokeWidth={1.5} />
                  <Text style={styles.promptTitle}>Change Any Outfit Element</Text>
                </View>
                <Text style={styles.promptHint}>
                  Try: "add a green shirt", "swap to all black", "add leather jacket", "streetwear style"
                </Text>
                <View style={styles.promptInputRow}>
                  <TextInput
                    style={styles.promptInput}
                    placeholder="Describe the outfit change..."
                    placeholderTextColor={colors.textMuted}
                    value={promptText}
                    onChangeText={setPromptText}
                    multiline={false}
                    returnKeyType="send"
                    onSubmitEditing={handlePromptSubmit}
                    editable={!isLoading}
                  />
                  <TouchableOpacity
                    style={[styles.sendBtn, (!promptText.trim() || isLoading) && styles.sendBtnDisabled]}
                    onPress={handlePromptSubmit}
                    disabled={!promptText.trim() || isLoading}
                  >
                    <Send size={18} color={colors.bg} strokeWidth={2} />
                  </TouchableOpacity>
                </View>

                {promptImages.length > 0 && (
                  <View style={styles.promptResults}>
                    <Text style={styles.promptResultsLabel}>Your Custom Looks</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.promptImagesScroll}>
                      {promptImages.map((img, i) => (
                        <TouchableOpacity key={i} onPress={() => setActiveImage(img.uri)} style={styles.promptThumb}>
                          <Image source={{ uri: img.uri }} style={styles.promptThumbImage} />
                          <Text style={styles.promptThumbLabel} numberOfLines={1}>{img.prompt}</Text>
                          <View style={styles.promptThumbActions}>
                            <TouchableOpacity onPress={() => handleDownload(img.uri, img.title)}>
                              <Download size={14} color={colors.textSecondary} strokeWidth={2} />
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleShare(img.uri)}>
                              <Share2 size={14} color={colors.textSecondary} strokeWidth={2} />
                            </TouchableOpacity>
                          </View>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </View>
            </View>

            {/* Analysis Sections */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionLabel}>
                <View style={[styles.labelDot, { backgroundColor: colors.primary }]} />
                <Text style={styles.sectionLabelText}>STYLE REPORT</Text>
              </View>

              <Accordion
                title="What's Working"
                icon={<Sparkles size={16} color={colors.success} strokeWidth={2} />}
                accentColor={colors.success}
                defaultExpanded
              >
                {analysis.strengths.map((s, i) => (
                  <View key={i} style={styles.bulletRow}>
                    <View style={[styles.bullet, { backgroundColor: colors.success }]} />
                    <Text style={styles.bulletText}>{s}</Text>
                  </View>
                ))}
              </Accordion>

              <Accordion
                title="Room for Improvement"
                icon={<TrendingUp size={16} color={colors.warning} strokeWidth={2} />}
                accentColor={colors.warning}
              >
                {analysis.improvements.map((s, i) => (
                  <View key={i} style={styles.bulletRow}>
                    <View style={[styles.bullet, { backgroundColor: colors.warning }]} />
                    <Text style={styles.bulletText}>{s}</Text>
                  </View>
                ))}
              </Accordion>

              <Accordion
                title="Color Analysis"
                icon={<Palette size={16} color={colors.purple} strokeWidth={2} />}
                accentColor={colors.purple}
              >
                <Text style={styles.analysisText}>{analysis.color_analysis}</Text>
              </Accordion>

              <Accordion
                title="Fit Analysis"
                icon={<Ruler size={16} color={colors.primary} strokeWidth={2} />}
                accentColor={colors.primary}
              >
                <Text style={styles.analysisText}>{analysis.fit_analysis}</Text>
              </Accordion>

              <Accordion
                title="Hairstyle Suggestions"
                icon={<Scissors size={16} color={colors.accent} strokeWidth={2} />}
                accentColor={colors.accent}
              >
                <Text style={styles.analysisText}>{analysis.hairstyle_suggestions.current_assessment}</Text>
                <View style={styles.divider} />
                <Text style={styles.suggestionsLabel}>Suggested Styles</Text>
                {analysis.hairstyle_suggestions.suggestions.map((s, i) => (
                  <View key={i} style={styles.bulletRow}>
                    <View style={[styles.bullet, { backgroundColor: colors.accent }]} />
                    <Text style={styles.bulletText}>{s}</Text>
                  </View>
                ))}
              </Accordion>
            </View>

            {/* AI Style Enhancements */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionLabel}>
                <View style={[styles.labelDot, { backgroundColor: colors.purple }]} />
                <Text style={styles.sectionLabelText}>AI ENHANCEMENTS</Text>
              </View>

              <TouchableOpacity
                style={[styles.mergeAllBtn, mergeAllMutation.isPending && styles.btnDisabled]}
                onPress={handleMergeAll}
                disabled={mergeAllMutation.isPending}
                activeOpacity={0.8}
              >
                <Sparkles size={18} color={colors.bg} fill={colors.bg} strokeWidth={1.5} />
                <Text style={styles.mergeAllBtnText}>Merge All Styles Into One Look</Text>
                <ChevronRight size={16} color={colors.bg} strokeWidth={2.5} />
              </TouchableOpacity>

              {analysis.style_enhancements.map((enh, i) => (
                <View key={i} style={styles.enhCard}>
                  <View style={styles.enhCardHeader}>
                    <View style={styles.enhNum}>
                      <Text style={styles.enhNumText}>{i + 1}</Text>
                    </View>
                    <Text style={styles.enhTitle}>{enh.title}</Text>
                  </View>
                  <Text style={styles.enhDesc}>{enh.description}</Text>

                  <View style={styles.tagRow}>
                    {enh.items.map((item, j) => (
                      <View key={j} style={styles.tag}>
                        <Text style={styles.tagText}>{item}</Text>
                      </View>
                    ))}
                  </View>

                  {enh.shopping_items && enh.shopping_items.length > 0 && (
                    <View style={styles.shopSection}>
                      <View style={styles.shopSectionHeader}>
                        <ShoppingBag size={14} color={colors.primary} strokeWidth={2} />
                        <Text style={styles.shopSectionTitle}>Shop These Items</Text>
                      </View>
                      {enh.shopping_items.map((item, j) => (
                        <View key={j} style={styles.shopItem}>
                          <View style={styles.shopItemInfo}>
                            <Text style={styles.shopItemName}>{item.name}</Text>
                            <Text style={styles.shopItemType}>{item.type}</Text>
                          </View>
                          <View style={styles.retailerLinks}>
                            {RETAILERS.map((retailer) => (
                              <TouchableOpacity
                                key={retailer.name}
                                style={[styles.retailerBtn, { borderColor: retailer.color + "66" }]}
                                onPress={() => Linking.openURL(retailer.url(item.search_query))}
                              >
                                <Text style={[styles.retailerBtnText, { color: retailer.name === "Amazon" ? colors.warning : colors.textSecondary }]}>
                                  {retailer.name}
                                </Text>
                                <ExternalLink size={9} color={colors.textMuted} strokeWidth={2} />
                              </TouchableOpacity>
                            ))}
                          </View>
                          <TouchableOpacity
                            style={styles.googleShopBtn}
                            onPress={() => Linking.openURL(`https://www.google.com/search?tbm=shop&q=${encodeURIComponent(item.search_query)}`)}
                          >
                            <ShoppingBag size={12} color={colors.primary} strokeWidth={2} />
                            <Text style={styles.googleShopText}>Search All Stores</Text>
                            <ExternalLink size={11} color={colors.primary} strokeWidth={2} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}

                  <TouchableOpacity
                    style={[styles.enhBtn, enhanceImageMutation.isPending && styles.btnDisabled]}
                    onPress={() => handleEnhance(enh)}
                    disabled={enhanceImageMutation.isPending}
                    activeOpacity={0.8}
                  >
                    <Wand2 size={16} color={colors.primary} strokeWidth={2} />
                    <Text style={styles.enhBtnText}>
                      {enhanceImageMutation.isPending && enhanceImageMutation.variables?.enhancement.title === enh.title
                        ? "Generating..."
                        : "Generate Enhanced Look"}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            {/* Generated Looks */}
            {enhancedImages.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionLabel}>
                  <View style={[styles.labelDot, { backgroundColor: colors.success }]} />
                  <Text style={styles.sectionLabelText}>GENERATED LOOKS</Text>
                </View>
                {enhancedImages.map((img, i) => (
                  <View key={i} style={styles.generatedCard}>
                    <TouchableOpacity onPress={() => setActiveImage(img.uri)}>
                      <Image source={{ uri: img.uri }} style={styles.generatedImage} resizeMode="cover" />
                    </TouchableOpacity>
                    <View style={styles.generatedInfo}>
                      <Text style={styles.generatedTitle}>{img.title}</Text>
                      <Text style={styles.generatedDesc}>{img.description}</Text>
                      <View style={styles.actionRow}>
                        <TouchableOpacity style={styles.actionBtn} onPress={() => handleDownload(img.uri, img.title)}>
                          <Download size={15} color={colors.textPrimary} strokeWidth={2} />
                          <Text style={styles.actionBtnText}>Save</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.actionBtn} onPress={() => handleShare(img.uri)}>
                          <Share2 size={15} color={colors.textPrimary} strokeWidth={2} />
                          <Text style={styles.actionBtnText}>Share</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.actionBtn, styles.actionBtnPrimary]} onPress={() => setActiveImage(img.uri)}>
                          <Text style={styles.actionBtnPrimaryText}>Set as Main</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Alternative Looks */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionLabel}>
                <View style={[styles.labelDot, { backgroundColor: colors.textMuted }]} />
                <Text style={styles.sectionLabelText}>ALTERNATIVE LOOKS</Text>
              </View>
              {analysis.alternative_looks.map((look, i) => (
                <View key={i} style={styles.altCard}>
                  <View style={styles.enhCardHeader}>
                    <View style={[styles.enhNum, { backgroundColor: colors.cardBorder }]}>
                      <Text style={[styles.enhNumText, { color: colors.textSecondary }]}>{i + 1}</Text>
                    </View>
                    <Text style={styles.enhTitle}>{look.title}</Text>
                  </View>
                  <Text style={styles.enhDesc}>{look.description}</Text>
                  <View style={styles.tagRow}>
                    {look.items.map((item, j) => (
                      <View key={j} style={[styles.tag, styles.tagAlt]}>
                        <Text style={[styles.tagText, { color: colors.textSecondary }]}>{item}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </View>

            <TouchableOpacity style={styles.analyzeAgainBtn} onPress={() => router.back()}>
              <Text style={styles.analyzeAgainText}>Analyze Another Outfit</Text>
            </TouchableOpacity>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <MagicalLoader
        text={loaderText}
        fullScreen
        visible={isLoading}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700" as const,
    color: colors.textPrimary,
    letterSpacing: 0.3,
  },
  headerRight: {
    width: 72,
    alignItems: "flex-end",
  },
  scorePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  scorePillText: {
    fontSize: 13,
    fontWeight: "800" as const,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 48,
  },
  imageSection: {
    width: width,
    height: width * 1.15,
    backgroundColor: colors.card,
    position: "relative",
  },
  mainImage: {
    width: "100%",
    height: "100%",
  },
  imageOverlay: {
    position: "absolute",
    bottom: 16,
    left: 16,
    right: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  categoryChip: {
    backgroundColor: "rgba(0,0,0,0.75)",
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backdropFilter: "blur(10px)",
  },
  categoryText: {
    fontSize: 13,
    fontWeight: "700" as const,
    color: colors.primary,
    letterSpacing: 0.5,
  },
  ratingChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },
  ratingChipText: {
    fontSize: 14,
    fontWeight: "800" as const,
    color: colors.bg,
  },
  resetImageBtn: {
    position: "absolute",
    top: 14,
    right: 14,
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  resetImageText: {
    fontSize: 12,
    fontWeight: "600" as const,
    color: colors.textSecondary,
  },
  body: {
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 24,
  },
  sectionBlock: {
    gap: 12,
  },
  sectionLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 2,
  },
  labelDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sectionLabelText: {
    fontSize: 11,
    fontWeight: "800" as const,
    color: colors.textMuted,
    letterSpacing: 2,
  },

  // Prompt Section
  promptCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.accent + "33",
    padding: 16,
    gap: 12,
  },
  promptHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  promptTitle: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: colors.textPrimary,
  },
  promptHint: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 18,
    fontStyle: "italic",
  },
  promptInputRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  promptInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.textPrimary,
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
  promptResults: {
    gap: 10,
  },
  promptResultsLabel: {
    fontSize: 12,
    fontWeight: "600" as const,
    color: colors.textSecondary,
  },
  promptImagesScroll: {
    marginHorizontal: -4,
  },
  promptThumb: {
    width: 110,
    marginHorizontal: 4,
    gap: 6,
  },
  promptThumbImage: {
    width: 110,
    height: 140,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  promptThumbLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: "500" as const,
  },
  promptThumbActions: {
    flexDirection: "row",
    gap: 10,
  },

  // Analysis
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 8,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 7,
    flexShrink: 0,
  },
  bulletText: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 22,
    flex: 1,
  },
  analysisText: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 22,
  },
  divider: {
    height: 1,
    backgroundColor: colors.separator,
    marginVertical: 12,
  },
  suggestionsLabel: {
    fontSize: 12,
    fontWeight: "700" as const,
    color: colors.textMuted,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 8,
  },

  // Enhancements
  mergeAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.purple,
    paddingVertical: 15,
    borderRadius: 14,
    gap: 8,
  },
  mergeAllBtnText: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: colors.bg,
    flex: 1,
    textAlign: "center",
  },
  enhCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 16,
    gap: 12,
  },
  enhCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  enhNum: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: colors.primary + "22",
    alignItems: "center",
    justifyContent: "center",
  },
  enhNumText: {
    fontSize: 13,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  enhTitle: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: colors.textPrimary,
    flex: 1,
  },
  enhDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  tag: {
    backgroundColor: colors.primary + "18",
    borderWidth: 1,
    borderColor: colors.primary + "33",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagAlt: {
    backgroundColor: colors.cardBorder,
    borderColor: "transparent",
  },
  tagText: {
    fontSize: 12,
    fontWeight: "600" as const,
    color: colors.primary,
  },

  // Shopping
  shopSection: {
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  shopSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  shopSectionTitle: {
    fontSize: 12,
    fontWeight: "700" as const,
    color: colors.primary,
    letterSpacing: 0.5,
  },
  shopItem: {
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.separator,
  },
  shopItemInfo: {
    gap: 2,
  },
  shopItemName: {
    fontSize: 14,
    fontWeight: "600" as const,
    color: colors.textPrimary,
  },
  shopItemType: {
    fontSize: 12,
    color: colors.textMuted,
  },
  retailerLinks: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  retailerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: colors.card,
  },
  retailerBtnText: {
    fontSize: 11,
    fontWeight: "700" as const,
    letterSpacing: 0.3,
  },
  googleShopBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.primary + "44",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignSelf: "flex-start",
  },
  googleShopText: {
    fontSize: 12,
    fontWeight: "600" as const,
    color: colors.primary,
    flex: 1,
  },
  enhBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.primary + "55",
    borderRadius: 12,
    paddingVertical: 12,
    backgroundColor: colors.primary + "0A",
  },
  enhBtnText: {
    fontSize: 14,
    fontWeight: "700" as const,
    color: colors.primary,
  },
  btnDisabled: {
    opacity: 0.4,
  },

  // Generated Looks
  generatedCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: "hidden",
  },
  generatedImage: {
    width: "100%",
    height: 280,
  },
  generatedInfo: {
    padding: 14,
    gap: 8,
  },
  generatedTitle: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: colors.textPrimary,
  },
  generatedDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: "600" as const,
    color: colors.textSecondary,
  },
  actionBtnPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    flex: 1,
    justifyContent: "center",
  },
  actionBtnPrimaryText: {
    fontSize: 13,
    fontWeight: "700" as const,
    color: colors.bg,
    textAlign: "center",
  },

  // Alternative Looks
  altCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 16,
    gap: 10,
  },

  analyzeAgainBtn: {
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 8,
  },
  analyzeAgainText: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: colors.textSecondary,
  },
});
