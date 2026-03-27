import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  SafeAreaView,
} from "react-native";
import { useRouter } from "expo-router";
import { Camera, Wand2, Sparkles, Palette, ArrowRight } from "lucide-react-native";

type OnboardingStep = {
  id: number;
  icon: React.ReactNode;
  title: string;
  description: string;
  color: string;
};

const steps: OnboardingStep[] = [
  {
    id: 1,
    icon: <Camera size={64} color="#FF6B9D" strokeWidth={2} />,
    title: "Capture Your Look",
    description: "Take or upload a photo of your outfit to get started with AI-powered analysis",
    color: "#FFE5F0",
  },
  {
    id: 2,
    icon: <Sparkles size={64} color="#9C27B0" strokeWidth={2} />,
    title: "Get Expert Analysis",
    description: "Receive detailed feedback on your style, colors, fit, and what's working great",
    color: "#F3E5F5",
  },
  {
    id: 3,
    icon: <Wand2 size={64} color="#FF9800" strokeWidth={2} />,
    title: "AI Style Enhancement",
    description: "See your look enhanced with AI-generated accessories, hairstyles, and more",
    color: "#FFF3E0",
  },
  {
    id: 4,
    icon: <Palette size={64} color="#4CAF50" strokeWidth={2} />,
    title: "Discover New Styles",
    description: "Get personalized outfit suggestions and alternative looks tailored to you",
    color: "#E8F5E9",
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(0);
  const scrollX = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }),
    ]).start();
  }, [currentStep, fadeAnim, scaleAnim]);

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      fadeAnim.setValue(0);
      scaleAnim.setValue(0.8);
      setCurrentStep(currentStep + 1);
      Animated.timing(scrollX, {
        toValue: currentStep + 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
    } else {
      router.replace("/");
    }
  };

  const handleSkip = () => {
    router.replace("/");
  };

  const step = steps[currentStep];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: step.color }]}>
      <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
        <Text style={styles.skipText}>Skip</Text>
      </TouchableOpacity>

      <View style={styles.content}>
        <Animated.View
          style={[
            styles.iconContainer,
            {
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <View style={styles.iconCircle}>{step.icon}</View>
        </Animated.View>

        <Animated.View
          style={[
            styles.textContainer,
            {
              opacity: fadeAnim,
              transform: [
                {
                  translateY: fadeAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [30, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <Text style={styles.title}>{step.title}</Text>
          <Text style={styles.description}>{step.description}</Text>
        </Animated.View>
      </View>

      <View style={styles.footer}>
        <View style={styles.pagination}>
          {steps.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                index === currentStep && styles.dotActive,
              ]}
            />
          ))}
        </View>

        <TouchableOpacity style={styles.nextButton} onPress={handleNext}>
          <Text style={styles.nextButtonText}>
            {currentStep === steps.length - 1 ? "Get Started" : "Next"}
          </Text>
          <ArrowRight size={20} color="#FFFFFF" strokeWidth={2.5} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  skipButton: {
    alignSelf: "flex-end",
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  skipText: {
    fontSize: 16,
    fontWeight: "600" as const,
    color: "#666666",
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  iconContainer: {
    marginBottom: 60,
  },
  iconCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  textContainer: {
    alignItems: "center",
  },
  title: {
    fontSize: 32,
    fontWeight: "800" as const,
    color: "#1A1A1A",
    textAlign: "center",
    marginBottom: 16,
    letterSpacing: -0.5,
  },
  description: {
    fontSize: 18,
    color: "#666666",
    textAlign: "center",
    lineHeight: 28,
    paddingHorizontal: 16,
  },
  footer: {
    paddingHorizontal: 32,
    paddingBottom: 32,
    gap: 24,
  },
  pagination: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#CCCCCC",
  },
  dotActive: {
    width: 24,
    backgroundColor: "#FF6B9D",
  },
  nextButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FF6B9D",
    paddingVertical: 18,
    borderRadius: 16,
    gap: 8,
    shadowColor: "#FF6B9D",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  nextButtonText: {
    fontSize: 18,
    fontWeight: "700" as const,
    color: "#FFFFFF",
  },
});
