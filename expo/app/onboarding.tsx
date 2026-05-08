import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  SafeAreaView,
  StatusBar,
  Dimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { Camera, Wand2, Sparkles, ShoppingBag, ArrowRight } from "lucide-react-native";
import colors from "@/constants/colors";

const { width } = Dimensions.get("window");

type OnboardingStep = {
  id: number;
  icon: React.ReactNode;
  tag: string;
  title: string;
  description: string;
  accentColor: string;
};

const steps: OnboardingStep[] = [
  {
    id: 1,
    icon: <Camera size={52} color={colors.primary} strokeWidth={1.5} />,
    tag: "STEP 01",
    title: "Capture\nYour Look",
    description: "Take or upload a photo of any outfit. Our AI analyzes every detail — colors, fit, and style.",
    accentColor: colors.primary,
  },
  {
    id: 2,
    icon: <Sparkles size={52} color={colors.purple} strokeWidth={1.5} />,
    tag: "STEP 02",
    title: "Get Expert\nAnalysis",
    description: "Receive AI-powered feedback on your style score, color harmony, fit, and trending look categories.",
    accentColor: colors.purple,
  },
  {
    id: 3,
    icon: <Wand2 size={52} color={colors.accent} strokeWidth={1.5} />,
    tag: "STEP 03",
    title: "Transform\nWith Prompts",
    description: "Say \"add a green jacket\" or \"swap to streetwear\" and watch AI restyle your outfit instantly.",
    accentColor: colors.accent,
  },
  {
    id: 4,
    icon: <ShoppingBag size={52} color={colors.success} strokeWidth={1.5} />,
    tag: "STEP 04",
    title: "Shop the\nLook",
    description: "Get direct links to buy recommended items from top retailers like ASOS, Zara, H&M and more.",
    accentColor: colors.success,
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(0);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const scaleAnim = useRef(new Animated.Value(0.85)).current;

  const animate = () => {
    fadeAnim.setValue(0);
    slideAnim.setValue(30);
    scaleAnim.setValue(0.85);
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, tension: 60, friction: 8, useNativeDriver: true }),
    ]).start();
  };

  useEffect(() => {
    animate();
  }, [currentStep]);

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      router.replace("/");
    }
  };

  const step = steps[currentStep];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />

      <View style={[styles.accentGlow, { backgroundColor: step.accentColor }]} />

      <TouchableOpacity style={styles.skipBtn} onPress={() => router.replace("/")}>
        <Text style={styles.skipText}>Skip</Text>
      </TouchableOpacity>

      <View style={styles.body}>
        <Animated.View
          style={[
            styles.iconWrapper,
            {
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }],
              borderColor: step.accentColor + "44",
            },
          ]}
        >
          <View style={[styles.iconBg, { backgroundColor: step.accentColor + "15" }]}>
            {step.icon}
          </View>
        </Animated.View>

        <Animated.View
          style={[
            styles.textBlock,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <Text style={[styles.tag, { color: step.accentColor }]}>{step.tag}</Text>
          <Text style={styles.title}>{step.title}</Text>
          <Text style={styles.description}>{step.description}</Text>
        </Animated.View>
      </View>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {steps.map((_, i) => (
            <Animated.View
              key={i}
              style={[
                styles.dot,
                i === currentStep && [styles.dotActive, { backgroundColor: step.accentColor }],
              ]}
            />
          ))}
        </View>

        <TouchableOpacity
          style={[styles.nextBtn, { backgroundColor: step.accentColor }]}
          onPress={handleNext}
          activeOpacity={0.85}
        >
          <Text style={styles.nextBtnText}>
            {currentStep === steps.length - 1 ? "Get Started" : "Next"}
          </Text>
          <ArrowRight size={20} color={colors.bg} strokeWidth={2.5} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  accentGlow: {
    position: "absolute",
    width: 400,
    height: 400,
    borderRadius: 200,
    opacity: 0.06,
    top: -120,
    alignSelf: "center",
  },
  skipBtn: {
    alignSelf: "flex-end",
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  skipText: {
    fontSize: 15,
    fontWeight: "600" as const,
    color: colors.textMuted,
  },
  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 40,
  },
  iconWrapper: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBg: {
    width: 110,
    height: 110,
    borderRadius: 55,
    alignItems: "center",
    justifyContent: "center",
  },
  textBlock: {
    alignItems: "center",
    gap: 12,
  },
  tag: {
    fontSize: 11,
    fontWeight: "800" as const,
    letterSpacing: 2.5,
  },
  title: {
    fontSize: 40,
    fontWeight: "800" as const,
    color: colors.textPrimary,
    textAlign: "center",
    letterSpacing: -1.5,
    lineHeight: 44,
  },
  description: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 26,
    paddingHorizontal: 8,
  },
  footer: {
    paddingHorizontal: 32,
    paddingBottom: 40,
    gap: 24,
  },
  dots: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.cardBorder,
  },
  dotActive: {
    width: 28,
    height: 8,
    borderRadius: 4,
  },
  nextBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 18,
    borderRadius: 16,
    gap: 8,
  },
  nextBtnText: {
    fontSize: 17,
    fontWeight: "800" as const,
    color: colors.bg,
  },
});
