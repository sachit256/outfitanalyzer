import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const ND = Platform.OS !== "web";
const { width: SCREEN_W } = Dimensions.get("window");

export function selectionHaptic() {
  const shimmerStyles = useThemedStyles(createshimmerStylesStyles);
  const { colors } = useTheme();
  if (Platform.OS !== "web") void Haptics.selectionAsync();
}

export function successHaptic() {
  const shimmerStyles = useThemedStyles(createshimmerStylesStyles);
  if (Platform.OS !== "web") {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }
}

export function errorHaptic() {
  const shimmerStyles = useThemedStyles(createshimmerStylesStyles);
  if (Platform.OS !== "web") {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }
}

type HeroSwapProps = {
  /** Replays the slide whenever this key changes. */
  swapKey: string;
  /** 1 = came from the left item, -1 = from the right. */
  direction: 1 | -1;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

/** Direction-aware slide + fade for the hero image when the selection changes. */
export function HeroSwap({ swapKey, direction, style, children }: HeroSwapProps) {
  const shimmerStyles = useThemedStyles(createshimmerStylesStyles);
  const tx = useRef(new Animated.Value(0)).current;
  const op = useRef(new Animated.Value(1)).current;
  const prevKey = useRef(swapKey);

  useEffect(() => {
    if (prevKey.current === swapKey) return;
    prevKey.current = swapKey;
    tx.setValue(24 * direction);
    op.setValue(0.25);
    Animated.parallel([
      Animated.spring(tx, { toValue: 0, friction: 9, tension: 70, useNativeDriver: ND }),
      Animated.timing(op, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.quad),
        useNativeDriver: ND,
      }),
    ]).start();
  }, [swapKey, direction, tx, op]);

  return (
    <Animated.View style={[style, { transform: [{ translateX: tx }], opacity: op }]}>
      {children}
    </Animated.View>
  );
}

type FadeSlideInProps = {
  delay?: number;
  dy?: number;
  pointerEvents?: "auto" | "none" | "box-none" | "box-only";
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

/** Fade + upward slide on mount. Re-key to replay. */
export function FadeSlideIn({ delay = 0, dy = 10, pointerEvents, style, children }: FadeSlideInProps) {
  const shimmerStyles = useThemedStyles(createshimmerStylesStyles);
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 320,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: ND,
    }).start();
  }, [delay, v]);

  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] });
  return (
    <Animated.View
      pointerEvents={pointerEvents}
      style={[style, { opacity: v, transform: [{ translateY }] }]}
    >
      {children}
    </Animated.View>
  );
}

/** One-shot gold shine sweep across the hero — plays whenever `playKey` changes. */
export function ResultShine({ playKey }: { playKey: string | null }) {
  const shimmerStyles = useThemedStyles(createshimmerStylesStyles);
  const { colors } = useTheme();
  const p = useRef(new Animated.Value(0)).current;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!playKey) {
      setVisible(false);
      return;
    }
    setVisible(true);
    p.setValue(0);
    Animated.timing(p, {
      toValue: 1,
      duration: 900,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: ND,
    }).start(({ finished }) => {
      if (finished) setVisible(false);
    });
  }, [playKey, p]);

  if (!visible) return null;
  const translateX = p.interpolate({ inputRange: [0, 1], outputRange: [-SCREEN_W, SCREEN_W] });
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}
    >
      <LinearGradient
        colors={[
          "transparent",
          colors.primaryLight + "30",
          "#FFFFFF26",
          colors.primaryLight + "30",
          "transparent",
        ]}
        locations={[0, 0.35, 0.5, 0.65, 1]}
        start={{ x: 0, y: 0.25 }}
        end={{ x: 1, y: 0.75 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

/** Slow looping light sweep for gold CTA buttons. Parent needs overflow: hidden. */
export function ButtonShimmer() {
  const shimmerStyles = useThemedStyles(createshimmerStylesStyles);
  const p = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(p, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: ND,
        }),
        Animated.delay(1100),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [p]);

  const translateX = p.interpolate({
    inputRange: [0, 1],
    outputRange: [-SCREEN_W * 0.6, SCREEN_W * 0.6],
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}
    >
      <LinearGradient
        colors={["transparent", "#FFFFFF38", "transparent"]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={shimmerStyles.band}
      />
    </Animated.View>
  );
}

type PressScaleProps = {
  onPress?: () => void;
  disabled?: boolean;
  haptic?: boolean;
  scaleTo?: number;
  /** Style for the animated content view. */
  style?: StyleProp<ViewStyle>;
  /** Style for the outer pressable. */
  containerStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

/** Pressable that springs down while pressed. */
export function PressScale({
  onPress,
  disabled,
  haptic,
  scaleTo = 0.94,
  style,
  containerStyle,
  children,
}: PressScaleProps) {
  const shimmerStyles = useThemedStyles(createshimmerStylesStyles);
  const scale = useRef(new Animated.Value(1)).current;
  const springTo = (to: number) =>
    Animated.spring(scale, { toValue: to, friction: 6, tension: 260, useNativeDriver: ND }).start();

  return (
    <Pressable
      onPress={() => {
        if (haptic) selectionHaptic();
        onPress?.();
      }}
      onPressIn={() => springTo(scaleTo)}
      onPressOut={() => springTo(1)}
      disabled={disabled}
      style={containerStyle}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

function createshimmerStylesStyles(colors: AppColors) {
  return StyleSheet.create({
  band: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 90,
  },
});
}