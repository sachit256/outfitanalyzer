import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Animated,
  StatusBar,
} from "react-native";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { Camera, Image as ImageIcon, Sparkles, Zap, Star, TrendingUp } from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";
import { generateObject } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import MagicalLoader from "@/components/MagicalLoader";
import AsyncStorage from "@react-native-async-storage/async-storage";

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
  alternative_looks: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
      items: z.array(z.string()),
    })
  ),
  style_enhancements: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
      items: z.array(z.string()),
      shopping_items: z.array(
        z.object({
          name: z.string(),
          type: z.string(),
          search_query: z.string(),
        })
      ),
    })
  ),
});



export default function HomeScreen() {
  const router = useRouter();
  const [scaleAnim] = useState(new Animated.Value(1));
  const floatAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const checkOnboarding = async () => {
      const hasSeenOnboarding = await AsyncStorage.getItem("hasSeenOnboarding");
      if (!hasSeenOnboarding) {
        await AsyncStorage.setItem("hasSeenOnboarding", "true");
        router.replace("/onboarding");
      }
    };
    checkOnboarding();

    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 2000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [floatAnim, router]);

  const floatY = floatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -10],
  });

  const analysisMutation = useMutation({
    mutationFn: async (imageUri: string) => {
      console.log('[Performance] Starting image analysis...');
      const startTime = Date.now();
      
      const response = await fetch(imageUri);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
      
      console.log(`[Performance] Image converted to base64 in ${Date.now() - startTime}ms`);
      const analysisStartTime = Date.now();

      const analysis = await generateObject({
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                image: base64,
              },
              {
                type: "text",
                text: "Analyze this outfit: 1) Rate 1-10, 2) Style category, 3) 3-4 strengths, 4) 3-4 improvements, 5) Color analysis, 6) Fit analysis, 7) Hairstyle assessment + 3-4 suggestions, 8) 3 alternative looks, 9) 3 style enhancements with title, description, items to add, and 2-3 shopping_items (name, type, search_query). Be specific and constructive.",
              },
            ],
          },
        ],
        schema: analysisSchema,
      });
      
      console.log(`[Performance] AI analysis completed in ${Date.now() - analysisStartTime}ms`);
      console.log(`[Performance] Total time: ${Date.now() - startTime}ms`);

      return { analysis, imageUri, base64 };
    },
    onSuccess: (data) => {
      router.push({
        pathname: "/results" as any,
        params: {
          imageUri: data.imageUri,
          imageBase64: data.base64,
          analysis: JSON.stringify(data.analysis),
        },
      });
    },
  });

  const handleImagePick = async (useCamera: boolean) => {
    const { status } = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (status !== "granted") {
      alert("Permission required to access photos");
      return;
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({
          allowsEditing: true,
          aspect: [3, 4],
          quality: 0.5,
        })
      : await ImagePicker.launchImageLibraryAsync({
          allowsEditing: true,
          aspect: [3, 4],
          quality: 0.5,
        });

    if (!result.canceled) {
      analysisMutation.mutate(result.assets[0].uri);
    }
  };

  const animateButton = (callback: () => void) => {
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.95,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start(() => callback());
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAFAFA" />
      <View style={styles.gradientBackground}>
        <View style={styles.circle1} />
        <View style={styles.circle2} />
        <View style={styles.circle3} />
      </View>
      
      <View style={styles.content}>
        <Animated.View style={[styles.header, { transform: [{ translateY: floatY }] }]}>
          <View style={styles.iconContainer}>
            <Sparkles size={56} color="#FF6B9D" strokeWidth={2.5} fill="#FF6B9D" />
          </View>
          <Text style={styles.title}>StyleSense AI</Text>
          <Text style={styles.subtitle}>
            Your personal AI stylist powered by advanced analysis
          </Text>
        </Animated.View>

        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Star size={24} color="#FFD700" fill="#FFD700" strokeWidth={2} />
            <Text style={styles.statNumber}>10/10</Text>
            <Text style={styles.statLabel}>Style Rating</Text>
          </View>
          <View style={styles.statCard}>
            <Zap size={24} color="#FF6B9D" strokeWidth={2} />
            <Text style={styles.statNumber}>Instant</Text>
            <Text style={styles.statLabel}>Analysis</Text>
          </View>
          <View style={styles.statCard}>
            <TrendingUp size={24} color="#4CAF50" strokeWidth={2} />
            <Text style={styles.statNumber}>AI</Text>
            <Text style={styles.statLabel}>Enhanced</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[
              styles.primaryButton,
              analysisMutation.isPending && styles.buttonDisabled,
            ]}
            onPress={() => animateButton(() => handleImagePick(true))}
            disabled={analysisMutation.isPending}
          >
            <Camera size={24} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.primaryButtonText}>Take Photo</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.secondaryButton,
              analysisMutation.isPending && styles.buttonDisabled,
            ]}
            onPress={() => animateButton(() => handleImagePick(false))}
            disabled={analysisMutation.isPending}
          >
            <ImageIcon size={24} color="#1A1A1A" strokeWidth={2} />
            <Text style={styles.secondaryButtonText}>Choose from Gallery</Text>
          </TouchableOpacity>
        </View>

        <MagicalLoader
          text="Analyzing your outfit..."
          fullScreen
          visible={analysisMutation.isPending}
        />

        {analysisMutation.isError && (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>
              Failed to analyze. Please try again.
            </Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAFAFA",
  },
  gradientBackground: {
    position: "absolute" as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
  },
  circle1: {
    position: "absolute" as const,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: "#FFE5F0",
    opacity: 0.3,
    top: -100,
    left: -50,
  },
  circle2: {
    position: "absolute" as const,
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: "#F3E5F5",
    opacity: 0.3,
    top: 100,
    right: -80,
  },
  circle3: {
    position: "absolute" as const,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "#E8F5E9",
    opacity: 0.3,
    bottom: 150,
    left: "30%",
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: "center",
  },
  header: {
    alignItems: "center",
    marginBottom: 40,
  },
  iconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
    shadowColor: "#FF6B9D",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  title: {
    fontSize: 48,
    fontWeight: "800" as const,
    color: "#1A1A1A",
    marginBottom: 12,
    letterSpacing: -1.5,
  },
  subtitle: {
    fontSize: 17,
    color: "#666666",
    textAlign: "center",
    paddingHorizontal: 40,
    lineHeight: 26,
    fontWeight: "500" as const,
  },
  statsContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 40,
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    paddingVertical: 20,
    paddingHorizontal: 12,
    alignItems: "center",
    gap: 8,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  statNumber: {
    fontSize: 20,
    fontWeight: "800" as const,
    color: "#1A1A1A",
  },
  statLabel: {
    fontSize: 12,
    fontWeight: "600" as const,
    color: "#999999",
    textAlign: "center",
  },
  actions: {
    gap: 16,
  },
  primaryButton: {
    backgroundColor: "#FF6B9D",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
    borderRadius: 18,
    gap: 12,
    shadowColor: "#FF6B9D",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 6,
  },
  primaryButtonText: {
    fontSize: 19,
    fontWeight: "800" as const,
    color: "#FFFFFF",
    letterSpacing: 0.3,
  },
  secondaryButton: {
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
    borderRadius: 18,
    gap: 12,
    borderWidth: 2.5,
    borderColor: "#FF6B9D",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  secondaryButtonText: {
    fontSize: 19,
    fontWeight: "800" as const,
    color: "#FF6B9D",
    letterSpacing: 0.3,
  },
  buttonDisabled: {
    opacity: 0.5,
  },

  errorContainer: {
    marginTop: 24,
    padding: 16,
    backgroundColor: "#FFE5E5",
    borderRadius: 12,
  },
  errorText: {
    fontSize: 14,
    color: "#D32F2F",
    textAlign: "center",
  },
});
