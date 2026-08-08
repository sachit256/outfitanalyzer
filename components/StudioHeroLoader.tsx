import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Platform,
  Easing,
  LayoutChangeEvent,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Sparkles } from "lucide-react-native";
import { HAIR_TRYON_LOADER } from "@/lib/hairTryOn";
import { HAIR_COLOR_LOADER } from "@/lib/hairColor";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const ND = Platform.OS !== "web";

const VARIANT_DEFAULTS = {
  hair: HAIR_TRYON_LOADER,
  hairColor: HAIR_COLOR_LOADER,
} as const;

type Variant = keyof typeof VARIANT_DEFAULTS;

type Props = {
  variant?: Variant;
  label?: string;
  steps?: readonly string[];
};

/** Inline hero overlay — gold scan sweep + pulsing brackets (hair studio). */
export default function StudioHeroLoader({ variant = "hair", label, steps }: Props) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const defaults = VARIANT_DEFAULTS[variant];
  const resolvedSteps = steps ?? defaults.steps;
  const [stepIdx, setStepIdx] = useState(0);
  const [frameH, setFrameH] = useState(0);

  const scanY = useRef(new Animated.Value(0)).current;
  const scanGlow = useRef(new Animated.Value(0.55)).current;
  const bracket = useRef(new Animated.Value(0)).current;
  const shimmer = useRef(new Animated.Value(0)).current;
  const dot1 = useRef(new Animated.Value(0.35)).current;
  const dot2 = useRef(new Animated.Value(0.35)).current;
  const dot3 = useRef(new Animated.Value(0.35)).current;
  const badgePulse = useRef(new Animated.Value(1)).current;

  const onLayout = (e: LayoutChangeEvent) => {
    setFrameH(e.nativeEvent.layout.height);
  };

  useEffect(() => {
    scanY.setValue(0);

    const scanLoop = Animated.loop(
      Animated.timing(scanY, {
        toValue: 1,
        duration: 2200,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: ND,
      }),
    );

    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanGlow, { toValue: 1, duration: 800, useNativeDriver: ND }),
        Animated.timing(scanGlow, { toValue: 0.45, duration: 800, useNativeDriver: ND }),
      ]),
    );

    const bracketLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bracket, { toValue: 1, duration: 700, useNativeDriver: ND }),
        Animated.timing(bracket, { toValue: 0.55, duration: 700, useNativeDriver: ND }),
      ]),
    );

    const shimmerLoop = Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 1800,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: ND,
      }),
    );

    const badgeLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(badgePulse, { toValue: 1.04, duration: 1200, useNativeDriver: ND }),
        Animated.timing(badgePulse, { toValue: 1, duration: 1200, useNativeDriver: ND }),
      ]),
    );

    const dotAnim = (anim: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 350, useNativeDriver: ND }),
          Animated.timing(anim, { toValue: 0.35, duration: 350, useNativeDriver: ND }),
        ]),
      );

    const d1 = dotAnim(dot1, 0);
    const d2 = dotAnim(dot2, 160);
    const d3 = dotAnim(dot3, 320);

    scanLoop.start();
    glowLoop.start();
    bracketLoop.start();
    shimmerLoop.start();
    badgeLoop.start();
    d1.start();
    d2.start();
    d3.start();

    const stepTimer = setInterval(() => {
      setStepIdx((i) => (i + 1) % resolvedSteps.length);
    }, 2000);

    return () => {
      scanLoop.stop();
      glowLoop.stop();
      bracketLoop.stop();
      shimmerLoop.stop();
      badgeLoop.stop();
      d1.stop();
      d2.stop();
      d3.stop();
      clearInterval(stepTimer);
    };
  }, [badgePulse, bracket, dot1, dot2, dot3, resolvedSteps.length, scanGlow, scanY, shimmer]);

  const scanTop = scanY.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(frameH, 1)],
  });
  const bracketOp = bracket.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
  const shimmerX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, 120],
  });

  const badgeLabel = label ?? defaults.label;

  return (
    <View style={s.root} onLayout={onLayout}>
      <LinearGradient
        colors={["rgba(8,8,8,0.42)", "rgba(8,8,8,0.58)", "rgba(8,8,8,0.48)"]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      {frameH > 0 && (
        <Animated.View
          style={[s.scanRow, { transform: [{ translateY: scanTop }], opacity: scanGlow }]}
          pointerEvents="none"
        >
          <LinearGradient
            colors={[
              "transparent",
              colors.primary + "22",
              colors.primary + "50",
              colors.primary + "22",
              "transparent",
            ]}
            locations={[0, 0.3, 0.5, 0.7, 1]}
            style={s.scanTrail}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
          />
          <View style={s.scanLine} />
          <LinearGradient
            colors={["transparent", colors.primary + "20", "transparent"]}
            style={s.scanBloom}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
          />
        </Animated.View>
      )}

      <Animated.View style={[s.bracket, s.bracketTL, { opacity: bracketOp }]} pointerEvents="none" />
      <Animated.View style={[s.bracket, s.bracketTR, { opacity: bracketOp }]} pointerEvents="none" />
      <Animated.View style={[s.bracket, s.bracketBL, { opacity: bracketOp }]} pointerEvents="none" />
      <Animated.View style={[s.bracket, s.bracketBR, { opacity: bracketOp }]} pointerEvents="none" />

      <View style={s.center} pointerEvents="none">
        <Animated.View>
          <Animated.View style={{ transform: [{ translateX: shimmerX }], opacity: 0.35 }}>
            <LinearGradient
              colors={["transparent", colors.primaryLight, "transparent"]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={s.badgeShimmer}
            />
          </Animated.View>
          {/* <Sparkles size={13} color={colors.primary} strokeWidth={2} /> */}
          {/* <Text style={s.badgeTxt}>{badgeLabel}</Text> */}
        </Animated.View>

        <Text style={s.stepText}>{resolvedSteps[stepIdx]}</Text>

        {/* <View style={s.dots}>
          <Animated.View style={[s.dot, { opacity: dot1 }]} />
          <Animated.View style={[s.dot, { opacity: dot2 }]} />
          <Animated.View style={[s.dot, { opacity: dot3 }]} />
        </View> */}
      </View>
    </View>
  );
}

const BRACKET = 18;
const BRACKET_W = 2;

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
    zIndex: 20,
  },
  scanRow: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 36,
    marginTop: -18,
    alignItems: "center",
    justifyContent: "center",
  },
  scanTrail: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 16,
    height: 3,
    borderRadius: 2,
  },
  scanLine: {
    width: "88%",
    height: 1.5,
    backgroundColor: colors.primaryLight,
    borderRadius: 1,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.85,
    shadowRadius: 6,
    elevation: 5,
  },
  scanBloom: {
    position: "absolute",
    left: "6%",
    right: "6%",
    top: 18,
    height: 24,
    borderRadius: 12,
  },
  bracket: {
    position: "absolute",
    width: BRACKET,
    height: BRACKET,
    borderColor: colors.primary,
  },
  bracketTL: {
    top: 10,
    left: 10,
    borderTopWidth: BRACKET_W,
    borderLeftWidth: BRACKET_W,
    borderTopLeftRadius: 8,
  },
  bracketTR: {
    top: 10,
    right: 10,
    borderTopWidth: BRACKET_W,
    borderRightWidth: BRACKET_W,
    borderTopRightRadius: 8,
  },
  bracketBL: {
    bottom: 10,
    left: 10,
    borderBottomWidth: BRACKET_W,
    borderLeftWidth: BRACKET_W,
    borderBottomLeftRadius: 8,
  },
  bracketBR: {
    bottom: 10,
    right: 10,
    borderBottomWidth: BRACKET_W,
    borderRightWidth: BRACKET_W,
    borderBottomRightRadius: 8,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 20,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: colors.card + "EE",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.primary + "55",
    overflow: "hidden",
  },
  badgeShimmer: {
    ...StyleSheet.absoluteFillObject,
    width: 80,
  },
  badgeTxt: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.textSecondary,
    letterSpacing: 1.8,
  },
  stepText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textPrimary,
    textAlign: "center",
    minHeight: 20,
  },
  dots: {
    flexDirection: "row",
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
});
}