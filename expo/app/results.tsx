import React, { useMemo, useState } from "react";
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
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Star, TrendingUp, Lightbulb, Sparkles, Wand2, Share2, Download, Scissors, ShoppingBag, ExternalLink } from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";
import * as Sharing from "expo-sharing";
import * as MediaLibrary from "expo-media-library";
import { File, Paths } from "expo-file-system";
import MagicalLoader from "@/components/MagicalLoader";
import Accordion from "@/components/Accordion";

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
};

export default function ResultsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [enhancedImages, setEnhancedImages] = useState<EnhancedImage[]>([]);
  const [mergedImage, setMergedImage] = useState<string | null>(null);

  
  const analysis = useMemo(() => {
    if (typeof params.analysis === "string") {
      return JSON.parse(params.analysis) as Analysis;
    }
    return null;
  }, [params.analysis]);

  const imageUri = typeof params.imageUri === "string" ? params.imageUri : "";
  const cachedBase64 = typeof params.imageBase64 === "string" ? params.imageBase64 : null;

  const enhanceImageMutation = useMutation({
    mutationFn: async ({
      enhancement,
      imageBase64,
    }: {
      enhancement: { title: string; description: string; items: string[] };
      imageBase64: string;
    }) => {
      console.log(`[Performance] Starting enhancement: ${enhancement.title}`);
      const startTime = Date.now();
      
      const prompt = `ABSOLUTE PRIORITY: DO NOT MODIFY THE PERSON'S FACE IN ANY WAY. The face MUST remain 100% identical - same features, same skin tone, same face structure, same everything about the face.

Your ONLY task: Add these items/changes to the outfit: ${enhancement.items.join(", ")}. ${enhancement.description}.

STRICT RULES:
- Face = UNTOUCHABLE. Zero face modifications.
- For hairstyle changes: Change ONLY hair, NOT face/forehead/facial features.
- Add accessories/items to the body/outfit, never alter the person's face.
- The person must be instantly recognizable as the exact same individual.`;

      const response = await fetch("https://toolkit.rork.com/images/edit/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt,
          images: [{ type: "image", image: imageBase64 }],
          aspectRatio: "3:4",
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to enhance image");
      }

      const data = await response.json();
      console.log(`[Performance] Enhancement completed in ${Date.now() - startTime}ms`);
      return {
        uri: `data:${data.image.mimeType};base64,${data.image.base64Data}`,
        title: enhancement.title,
        description: enhancement.description,
      };
    },
    onSuccess: (data) => {
      setEnhancedImages((prev) => [...prev, data]);
    },
  });

  const mergeAllStylesMutation = useMutation({
    mutationFn: async ({ imageBase64 }: { imageBase64: string }) => {
      console.log('[Performance] Starting merge all styles...');
      const startTime = Date.now();
      
      if (!analysis) throw new Error("No analysis data");

      const allEnhancements = analysis.style_enhancements
        .map((e) => e.items.join(", "))
        .join(", ");
      
      const prompt = `ABSOLUTE PRIORITY: The person's FACE must remain 100% IDENTICAL. DO NOT change facial features, skin tone, or face structure in ANY way.

Apply ALL these enhancements together: ${allEnhancements}.

STRICT RULES:
- ZERO face modifications allowed.
- Combine all accessories, jewelry, and hairstyle changes harmoniously on the outfit.
- For hair: change style only, never face/forehead.
- Person must be instantly recognizable as the exact same individual.`;

      const response = await fetch("https://toolkit.rork.com/images/edit/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt,
          images: [{ type: "image", image: imageBase64 }],
          aspectRatio: "3:4",
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to merge styles");
      }

      const data = await response.json();
      console.log(`[Performance] Merge completed in ${Date.now() - startTime}ms`);
      return `data:${data.image.mimeType};base64,${data.image.base64Data}`;
    },
    onSuccess: (data) => {
      setMergedImage(data);
    },
  });

  const handleEnhance = async (enhancement: {
    title: string;
    description: string;
    items: string[];
  }) => {
    if (!cachedBase64) {
      Alert.alert("Error", "Image not ready yet. Please try again.");
      return;
    }
    enhanceImageMutation.mutate({ enhancement, imageBase64: cachedBase64 });
  };

  const handleMergeAllStyles = async () => {
    if (!cachedBase64) {
      Alert.alert("Error", "Image not ready yet. Please try again.");
      return;
    }
    mergeAllStylesMutation.mutate({ imageBase64: cachedBase64 });
  };

  const handleShare = async (uri: string) => {
    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        if (uri.startsWith("data:")) {
          const base64Data = uri.split(",")[1];
          const fileName = `enhanced_style_${Date.now()}.jpg`;
          const file = new File(Paths.cache, fileName);
          
          const bytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
          file.write(bytes);
          
          await Sharing.shareAsync(file.uri);
        } else {
          await Sharing.shareAsync(uri);
        }
      }
    } catch (error) {
      console.error("Error sharing:", error);
      Alert.alert("Error", "Failed to share image");
    }
  };

  const handleDownload = async (uri: string, title: string) => {
    try {
      if (Platform.OS === 'web') {
        const link = document.createElement('a');
        link.href = uri;
        link.download = `${title.replace(/\s+/g, '_')}_${Date.now()}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        Alert.alert("Success", "Image downloaded successfully!");
      } else {
        const { status } = await MediaLibrary.requestPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert("Permission Required", "Please grant permission to save images");
          return;
        }

        if (uri.startsWith("data:")) {
          const base64Data = uri.split(",")[1];
          const fileName = `${title.replace(/\s+/g, '_')}_${Date.now()}.jpg`;
          const file = new File(Paths.cache, fileName);
          
          const bytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
          file.write(bytes);
          
          await MediaLibrary.saveToLibraryAsync(file.uri);
        } else {
          await MediaLibrary.saveToLibraryAsync(uri);
        }
        Alert.alert("Success", "Image saved to your gallery!");
      }
    } catch (error) {
      console.error("Error downloading:", error);
      Alert.alert("Error", "Failed to download image");
    }
  };

  if (!analysis) {
    return (
      <SafeAreaView style={styles.container}>
        <Text>No analysis data available</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <ArrowLeft size={24} color="#1A1A1A" strokeWidth={2} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Your Style Analysis</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.imageContainer}>
          <Image source={{ uri: imageUri }} style={styles.image} />
          <View style={styles.ratingBadge}>
            <Star size={20} color="#FFD700" fill="#FFD700" strokeWidth={2} />
            <Text style={styles.ratingText}>{analysis.overall_rating}/10</Text>
          </View>
        </View>

        <View style={styles.categoryContainer}>
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryText}>{analysis.style_category}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Accordion
            title="What's Working"
            icon={<Sparkles size={24} color="#4CAF50" strokeWidth={2} />}
            accentColor="#4CAF50"
            defaultExpanded
          >
            {analysis.strengths.map((strength, index) => (
              <View key={index} style={styles.listItem}>
                <View style={styles.bulletPoint} />
                <Text style={styles.listText}>{strength}</Text>
              </View>
            ))}
          </Accordion>
        </View>

        <View style={styles.section}>
          <Accordion
            title="Room for Improvement"
            icon={<TrendingUp size={24} color="#FF9800" strokeWidth={2} />}
            accentColor="#FF9800"
          >
            {analysis.improvements.map((improvement, index) => (
              <View key={index} style={styles.listItem}>
                <View style={[styles.bulletPoint, styles.bulletPointOrange]} />
                <Text style={styles.listText}>{improvement}</Text>
              </View>
            ))}
          </Accordion>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.iconCircle}>
              <Text style={styles.iconText}>C</Text>
            </View>
            <Text style={styles.sectionTitle}>Color Analysis</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.analysisText}>{analysis.color_analysis}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.iconCircle}>
              <Text style={styles.iconText}>F</Text>
            </View>
            <Text style={styles.sectionTitle}>Fit Analysis</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.analysisText}>{analysis.fit_analysis}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Scissors size={24} color="#E91E63" strokeWidth={2} />
            <Text style={styles.sectionTitle}>Hairstyle Suggestions</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.analysisText}>{analysis.hairstyle_suggestions.current_assessment}</Text>
            <View style={styles.divider} />
            <Text style={styles.suggestionsLabel}>Suggested Styles:</Text>
            {analysis.hairstyle_suggestions.suggestions.map((suggestion, index) => (
              <View key={index} style={styles.listItem}>
                <View style={[styles.bulletPoint, styles.bulletPointPink]} />
                <Text style={styles.listText}>{suggestion}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Wand2 size={24} color="#FF6B9D" strokeWidth={2} />
            <Text style={styles.sectionTitle}>AI Style Enhancements</Text>
          </View>
          <Text style={styles.sectionSubtitle}>
            Click to see your outfit enhanced with suggested accessories
          </Text>
          <TouchableOpacity
            style={[
              styles.mergeAllButton,
              mergeAllStylesMutation.isPending && styles.buttonDisabled,
            ]}
            onPress={handleMergeAllStyles}
            disabled={mergeAllStylesMutation.isPending}
          >
            {mergeAllStylesMutation.isPending ? (
              <Text style={styles.mergeAllButtonText}>Loading...</Text>
            ) : (
              <>
                <Sparkles size={20} color="#FFFFFF" fill="#FFFFFF" strokeWidth={2} />
                <Text style={styles.mergeAllButtonText}>✨ Merge All Styles Into One Look</Text>
              </>
            )}
          </TouchableOpacity>
          {analysis.style_enhancements.map((enhancement, index) => (
            <View key={index} style={styles.enhancementCard}>
              <View style={styles.lookHeader}>
                <Text style={styles.lookNumber}>{index + 1}</Text>
                <Text style={styles.lookTitle}>{enhancement.title}</Text>
              </View>
              <Text style={styles.lookDescription}>{enhancement.description}</Text>
              <View style={styles.itemsContainer}>
                {enhancement.items.map((item, itemIndex) => (
                  <View key={itemIndex} style={styles.enhancementBadge}>
                    <Text style={styles.enhancementItemText}>{item}</Text>
                  </View>
                ))}
              </View>
              
              {enhancement.shopping_items && enhancement.shopping_items.length > 0 && (
                <View style={styles.shoppingSection}>
                  <View style={styles.shoppingSectionHeader}>
                    <ShoppingBag size={18} color="#FF6B9D" strokeWidth={2} />
                    <Text style={styles.shoppingSectionTitle}>Shop These Items</Text>
                  </View>
                  <View style={styles.shoppingGrid}>
                    {enhancement.shopping_items.map((item, itemIndex) => (
                      <TouchableOpacity
                        key={itemIndex}
                        style={styles.shoppingCard}
                        onPress={() => {
                          const query = encodeURIComponent(item.search_query);
                          Linking.openURL(`https://www.google.com/search?tbm=shop&q=${query}`);
                        }}
                      >
                        <View style={styles.shoppingCardContent}>
                          <View style={styles.shoppingIconBadge}>
                            <ShoppingBag size={20} color="#FFFFFF" strokeWidth={2} />
                          </View>
                          <Text style={styles.shoppingItemName} numberOfLines={2}>
                            {item.name}
                          </Text>
                          <Text style={styles.shoppingItemType}>{item.type}</Text>
                          <View style={styles.shopNowButton}>
                            <Text style={styles.shopNowText}>Shop Now</Text>
                            <ExternalLink size={12} color="#FF6B9D" strokeWidth={2} />
                          </View>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
              
              <TouchableOpacity
                style={[
                  styles.enhanceButton,
                  enhanceImageMutation.isPending && styles.buttonDisabled,
                ]}
                onPress={() => handleEnhance(enhancement)}
                disabled={enhanceImageMutation.isPending}
              >
                {enhanceImageMutation.isPending &&
                enhanceImageMutation.variables?.enhancement.title ===
                  enhancement.title ? (
                  <Text style={styles.enhanceButtonText}>Loading...</Text>
                ) : (
                  <>
                    <Wand2 size={18} color="#FFFFFF" strokeWidth={2} />
                    <Text style={styles.enhanceButtonText}>Generate Enhanced Look</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          ))}
        </View>

        {mergedImage && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Sparkles size={24} color="#FFD700" fill="#FFD700" strokeWidth={2} />
              <Text style={styles.sectionTitle}>Complete Style Transformation</Text>
            </View>
            <View style={styles.enhancedImageCard}>
              <Text style={styles.enhancedImageTitle}>All Styles Combined</Text>
              <Image source={{ uri: mergedImage }} style={styles.enhancedImage} />
              <Text style={styles.enhancedImageDescription}>
                Your complete look with all style enhancements applied together
              </Text>
              <View style={styles.actionButtons}>
                <TouchableOpacity
                  style={styles.downloadButton}
                  onPress={() => handleDownload(mergedImage, "Complete_Style_Transformation")}
                >
                  <Download size={18} color="#FFFFFF" strokeWidth={2} />
                  <Text style={styles.downloadButtonText}>Download</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.shareButton}
                  onPress={() => handleShare(mergedImage)}
                >
                  <Share2 size={18} color="#FF6B9D" strokeWidth={2} />
                  <Text style={styles.shareButtonText}>Share</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {enhancedImages.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Wand2 size={24} color="#9C27B0" strokeWidth={2} />
              <Text style={styles.sectionTitle}>Individual Enhancements</Text>
            </View>
            {enhancedImages.map((img, index) => (
              <View key={index} style={styles.enhancedImageCard}>
                <Text style={styles.enhancedImageTitle}>{img.title}</Text>
                <Image source={{ uri: img.uri }} style={styles.enhancedImage} />
                <Text style={styles.enhancedImageDescription}>
                  {img.description}
                </Text>
                <View style={styles.actionButtons}>
                  <TouchableOpacity
                    style={styles.downloadButton}
                    onPress={() => handleDownload(img.uri, img.title)}
                  >
                    <Download size={18} color="#FFFFFF" strokeWidth={2} />
                    <Text style={styles.downloadButtonText}>Download</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.shareButton}
                    onPress={() => handleShare(img.uri)}
                  >
                    <Share2 size={18} color="#FF6B9D" strokeWidth={2} />
                    <Text style={styles.shareButtonText}>Share</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Lightbulb size={24} color="#9C27B0" strokeWidth={2} />
            <Text style={styles.sectionTitle}>Alternative Looks</Text>
          </View>
          {analysis.alternative_looks.map((look, index) => (
            <View key={index} style={styles.lookCard}>
              <View style={styles.lookHeader}>
                <Text style={styles.lookNumber}>{index + 1}</Text>
                <Text style={styles.lookTitle}>{look.title}</Text>
              </View>
              <Text style={styles.lookDescription}>{look.description}</Text>
              <View style={styles.itemsContainer}>
                {look.items.map((item, itemIndex) => (
                  <View key={itemIndex} style={styles.itemBadge}>
                    <Text style={styles.itemText}>{item}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>

        <TouchableOpacity
          style={styles.tryAgainButton}
          onPress={() => router.back()}
        >
          <Text style={styles.tryAgainText}>Analyze Another Outfit</Text>
        </TouchableOpacity>
      </ScrollView>

      <MagicalLoader
        text={enhanceImageMutation.isPending ? "Creating enhanced look..." : "Merging all styles..."}
        fullScreen
        visible={enhanceImageMutation.isPending || mergeAllStylesMutation.isPending}
      />


    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAFAFA",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E5E5",
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700" as const,
    color: "#1A1A1A",
  },
  placeholder: {
    width: 40,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  imageContainer: {
    width: width,
    height: width * 1.2,
    backgroundColor: "#F0F0F0",
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  ratingBadge: {
    position: "absolute",
    top: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    gap: 6,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  ratingText: {
    fontSize: 18,
    fontWeight: "700" as const,
    color: "#1A1A1A",
  },
  categoryContainer: {
    alignItems: "center",
    paddingVertical: 20,
  },
  categoryBadge: {
    backgroundColor: "#FF6B9D",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  categoryText: {
    fontSize: 16,
    fontWeight: "700" as const,
    color: "#FFFFFF",
    textTransform: "capitalize",
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700" as const,
    color: "#1A1A1A",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  listItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  bulletPoint: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#4CAF50",
    marginTop: 6,
    marginRight: 12,
  },
  bulletPointOrange: {
    backgroundColor: "#FF9800",
  },
  listText: {
    flex: 1,
    fontSize: 16,
    color: "#333333",
    lineHeight: 24,
  },
  analysisText: {
    fontSize: 16,
    color: "#333333",
    lineHeight: 24,
  },
  iconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#FF6B9D",
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: {
    fontSize: 14,
    fontWeight: "700" as const,
    color: "#FFFFFF",
  },
  lookCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  lookHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  lookNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#9C27B0",
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700" as const,
    textAlign: "center",
    lineHeight: 28,
  },
  lookTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "700" as const,
    color: "#1A1A1A",
  },
  lookDescription: {
    fontSize: 15,
    color: "#666666",
    lineHeight: 22,
    marginBottom: 12,
  },
  itemsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  itemBadge: {
    backgroundColor: "#F0E6F6",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  itemText: {
    fontSize: 13,
    fontWeight: "600" as const,
    color: "#9C27B0",
  },
  sectionSubtitle: {
    fontSize: 14,
    color: "#666666",
    marginBottom: 12,
    lineHeight: 20,
  },
  enhancementCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: "#FFE5F0",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  enhancementBadge: {
    backgroundColor: "#FFE5F0",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  enhancementItemText: {
    fontSize: 13,
    fontWeight: "600" as const,
    color: "#FF6B9D",
  },
  enhanceButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FF6B9D",
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 12,
    gap: 8,
  },
  enhanceButtonText: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: "#FFFFFF",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  enhancedImageCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  enhancedImageTitle: {
    fontSize: 18,
    fontWeight: "700" as const,
    color: "#1A1A1A",
    marginBottom: 12,
  },
  enhancedImage: {
    width: "100%",
    height: width * 1.2,
    borderRadius: 12,
    backgroundColor: "#F0F0F0",
    marginBottom: 12,
  },
  enhancedImageDescription: {
    fontSize: 14,
    color: "#666666",
    lineHeight: 20,
    marginBottom: 12,
  },
  actionButtons: {
    flexDirection: "row",
    gap: 12,
  },
  downloadButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FF6B9D",
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  downloadButtonText: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: "#FFFFFF",
  },
  shareButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFE5F0",
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  shareButtonText: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: "#FF6B9D",
  },

  tryAgainButton: {
    marginHorizontal: 20,
    marginTop: 8,
    backgroundColor: "#FF6B9D",
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: "center",
    shadowColor: "#FF6B9D",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  tryAgainText: {
    fontSize: 18,
    fontWeight: "700" as const,
    color: "#FFFFFF",
  },
  mergeAllButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#9C27B0",
    paddingVertical: 16,
    borderRadius: 16,
    marginBottom: 16,
    gap: 10,
    shadowColor: "#9C27B0",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  mergeAllButtonText: {
    fontSize: 16,
    fontWeight: "700" as const,
    color: "#FFFFFF",
  },
  divider: {
    height: 1,
    backgroundColor: "#E5E5E5",
    marginVertical: 16,
  },
  suggestionsLabel: {
    fontSize: 16,
    fontWeight: "700" as const,
    color: "#1A1A1A",
    marginBottom: 12,
  },
  bulletPointPink: {
    backgroundColor: "#E91E63",
  },
  shoppingSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#FFE5F0",
  },
  shoppingSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  shoppingSectionTitle: {
    fontSize: 16,
    fontWeight: "700" as const,
    color: "#FF6B9D",
  },
  shoppingGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  shoppingCard: {
    width: (width - 80) / 2,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#FFE5F0",
    overflow: "hidden",
    shadowColor: "#FF6B9D",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  shoppingCardContent: {
    padding: 12,
    alignItems: "center",
    gap: 8,
  },
  shoppingIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FF6B9D",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  shoppingItemName: {
    fontSize: 14,
    fontWeight: "700" as const,
    color: "#1A1A1A",
    textAlign: "center",
    height: 36,
  },
  shoppingItemType: {
    fontSize: 11,
    fontWeight: "600" as const,
    color: "#999999",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  shopNowButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "#FFE5F0",
    borderRadius: 12,
    marginTop: 4,
  },
  shopNowText: {
    fontSize: 12,
    fontWeight: "700" as const,
    color: "#FF6B9D",
  },

});
