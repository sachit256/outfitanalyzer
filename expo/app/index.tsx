import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Animated,
  StatusBar,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { Camera, Image as ImageIcon, Sparkles, Zap, Star, TrendingUp, ChevronRight } from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";
import { generateObject } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import MagicalLoader from "@/components/MagicalLoader";
import AsyncStorage from "@react-native-async-storage/async-storage";
import colors from "@/constants/colors";

const nativeDriver = Platform.OS !== "web";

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
  const fadeIn = useRef(new Animated.Value(0)).current;
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const checkOnboarding = async () => {
      const hasSeenOnboarding = await AsyncStorage.getItem("hasSeenOnboarding");
      if (!hasSeenOnboarding) {
        await AsyncStorage.setItem("hasSeenOnboarding", "true");
        router.replace("/onboarding");
      }
    };
    checkOnboarding();

    Animated.timing(fadeIn, {
      toValue: 1,
      duration: 900,
      useNativeDriver: nativeDriver,
    }).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 2800,
          useNativeDriver: nativeDriver,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 2800,
          useNativeDriver: nativeDriver,
        }),
      ])
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: nativeDriver,
        }),
        Animated.timing(shimmer, {
          toValue: 0,
          duration: 2000,
          useNativeDriver: nativeDriver,
        }),
      ])
    ).start();
  }, [floatAnim, router, fadeIn, shimmer]);

  const floatY = floatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -12],
  });

  const shimmerOpacity = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [0.5, 1],
  });

  const analysisMutation = useMutation({
    mutationFn: async (imageUri: string) => {
      const response = await fetch(imageUri);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });

      const analysis = await generateObject({
        messages: [
          {
            role: "user",
            content: [
              { type: "image", image: base64 },
              {
                type: "text",
                text: "Analyze this outfit in detail: 1) Rate 1-10, 2) Style category, 3) 3-4 strengths, 4) 3-4 improvements, 5) Color analysis, 6) Fit analysis, 7) Hairstyle assessment + 3-4 suggestions, 8) 3 alternative looks, 9) 3 style enhancements with title, description, items to add, and 2-3 shopping_items (name, type, search_query for finding online). Be specific and constructive with fashion-forward market trend insights.",
              },
            ],
          },
        ],
        schema: analysisSchema,
      });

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
          quality: 0.6,
        })
      : await ImagePicker.launchImageLibraryAsync({
          allowsEditing: true,
          aspect: [3, 4],
          quality: 0.6,
        });

    if (!result.canceled) {
      analysisMutation.mutate(result.assets[0].uri);
    }
  };

  const animateButton = (callback: () => void) => {
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.96,
        duration: 80,
        useNativeDriver: nativeDriver,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 80,
        useNativeDriver: nativeDriver,
      }),
    ]).start(() => callback());
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />

      <View style={styles.bgGlow1} />
      <View style={styles.bgGlow2} />

      <Animated.View style={[styles.content, { opacity: fadeIn }]}>
        <View style={styles.topBadge}>
          <View style={styles.liveDot} />
          <Text style={styles.topBadgeText}>AI POWERED STYLIST</Text>
        </View>

        <Animated.View style={[styles.logoArea, { transform: [{ translateY: floatY }] }]}>
          <Animated.View style={[styles.iconRing, { opacity: shimmerOpacity }]}>
            <View style={styles.iconInner}>
              <Sparkles size={44} color={colors.primary} strokeWidth={1.5} />
            </View>
          </Animated.View>
          <Text style={styles.title}>StyleSense</Text>
          <Text style={styles.titleAccent}>AI</Text>
          <Text style={styles.subtitle}>
            Upload your outfit. Get expert AI analysis{"\n"}and on-trend style recommendations.
          </Text>
        </Animated.View>

        <View style={styles.statsRow}>
          {[
            { icon: <Star size={18} color={colors.primary} fill={colors.primary} strokeWidth={1.5} />, value: "10/10", label: "Style Score" },
            { icon: <Zap size={18} color={colors.accent} strokeWidth={1.5} />, value: "Instant", label: "Analysis" },
            { icon: <TrendingUp size={18} color={colors.success} strokeWidth={1.5} />, value: "2025", label: "Trend-Ready" },
          ].map((stat, i) => (
            <View key={i} style={styles.statCard}>
              {stat.icon}
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>

        <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
          <TouchableOpacity
            style={[styles.primaryBtn, analysisMutation.isPending && styles.btnDisabled]}
            onPress={() => animateButton(() => handleImagePick(true))}
            disabled={analysisMutation.isPending}
            activeOpacity={0.85}
          >
            <View style={styles.primaryBtnGlow} />
            <Camera size={22} color={colors.bg} strokeWidth={2} />
            <Text style={styles.primaryBtnText}>Take Photo</Text>
            <ChevronRight size={18} color={colors.bg} strokeWidth={2.5} />
          </TouchableOpacity>
        </Animated.View>

        <TouchableOpacity
          style={[styles.secondaryBtn, analysisMutation.isPending && styles.btnDisabled]}
          onPress={() => animateButton(() => handleImagePick(false))}
          disabled={analysisMutation.isPending}
          activeOpacity={0.8}
        >
          <ImageIcon size={22} color={colors.primary} strokeWidth={2} />
          <Text style={styles.secondaryBtnText}>Choose from Gallery</Text>
        </TouchableOpacity>

        {analysisMutation.isError && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>Analysis failed. Please try again.</Text>
          </View>
        )}
      </Animated.View>

      <MagicalLoader
        text="Reading your style DNA..."
        fullScreen
        visible={analysisMutation.isPending}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  bgGlow1: {
    position: "absolute",
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: colors.primary,
    opacity: 0.04,
    top: -80,
    left: -80,
  },
  bgGlow2: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: colors.accent,
    opacity: 0.05,
    bottom: 60,
    right: -60,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: "center",
    gap: 28,
  },
  topBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    gap: 8,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  topBadgeText: {
    fontSize: 11,
    fontWeight: "700" as const,
    color: colors.textSecondary,
    letterSpacing: 1.5,
  },
  logoArea: {
    alignItems: "center",
    gap: 12,
  },
  iconRing: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  iconInner: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 44,
    fontWeight: "800" as const,
    color: colors.textPrimary,
    letterSpacing: -2,
    lineHeight: 46,
  },
  titleAccent: {
    fontSize: 44,
    fontWeight: "800" as const,
    color: colors.primary,
    letterSpacing: -2,
    marginTop: -8,
    lineHeight: 46,
  },
  subtitle: {
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 23,
    marginTop: 4,
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 6,
  },
  statValue: {
    fontSize: 16,
    fontWeight: "800" as const,
    color: colors.textPrimary,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: "500" as const,
    color: colors.textMuted,
    textAlign: "center",
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    paddingVertical: 18,
    borderRadius: 16,
    gap: 10,
    overflow: "hidden",
    position: "relative",
  },
  primaryBtnGlow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "50%",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  primaryBtnText: {
    fontSize: 17,
    fontWeight: "800" as const,
    color: colors.bg,
    letterSpacing: 0.2,
    flex: 1,
    textAlign: "center",
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    paddingVertical: 18,
    borderRadius: 16,
    gap: 10,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  secondaryBtnText: {
    fontSize: 17,
    fontWeight: "700" as const,
    color: colors.primary,
    letterSpacing: 0.2,
  },
  btnDisabled: {
    opacity: 0.4,
  },
  errorBox: {
    backgroundColor: "#2A0A0A",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#5C1A1A",
  },
  errorText: {
    fontSize: 14,
    color: colors.accent,
    textAlign: "center",
  },
});
