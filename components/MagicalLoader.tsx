import React, { useEffect, useRef } from "react";
import { View, Text, StyleSheet, Animated, Modal, Platform } from "react-native";
import { Loader2 } from "lucide-react-native";
import colors from "@/constants/colors";

const nativeDriver = Platform.OS !== "web";

type MagicalLoaderProps = {
  text?: string;
  fullScreen?: boolean;
  visible?: boolean;
};

export default function MagicalLoader({
  text,
  fullScreen = false,
  visible = true,
}: MagicalLoaderProps) {
  const rotation = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const dot1 = useRef(new Animated.Value(0.3)).current;
  const dot2 = useRef(new Animated.Value(0.3)).current;
  const dot3 = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    if (!visible) return;

    const r1 = Animated.loop(
      Animated.timing(rotation, { toValue: 1, duration: 2400, useNativeDriver: nativeDriver })
    );
    const r2 = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.15, duration: 900, useNativeDriver: nativeDriver }),
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: nativeDriver }),
      ])
    );
    const r3 = Animated.loop(
      Animated.sequence([
        Animated.timing(ring1, { toValue: 1, duration: 1200, useNativeDriver: nativeDriver }),
        Animated.timing(ring1, { toValue: 0, duration: 0, useNativeDriver: nativeDriver }),
      ])
    );
    const r4 = Animated.loop(
      Animated.sequence([
        Animated.delay(400),
        Animated.timing(ring2, { toValue: 1, duration: 1200, useNativeDriver: nativeDriver }),
        Animated.timing(ring2, { toValue: 0, duration: 0, useNativeDriver: nativeDriver }),
      ])
    );

    const dotAnim = (anim: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 400, useNativeDriver: nativeDriver }),
          Animated.timing(anim, { toValue: 0.3, duration: 400, useNativeDriver: nativeDriver }),
        ])
      );

    const d1 = dotAnim(dot1, 0);
    const d2 = dotAnim(dot2, 200);
    const d3 = dotAnim(dot3, 400);

    r1.start(); r2.start(); r3.start(); r4.start(); d1.start(); d2.start(); d3.start();

    return () => {
      r1.stop(); r2.stop(); r3.stop(); r4.stop(); d1.stop(); d2.stop(); d3.stop();
    };
  }, [visible]);

  const rotate = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const ring1Scale = ring1.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.8] });
  const ring1Opacity = ring1.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.5, 0.2, 0] });
  const ring2Scale = ring2.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.8] });
  const ring2Opacity = ring2.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.4, 0.15, 0] });

  const content = (
    <View style={styles.inner}>
      <View style={styles.loaderWrap}>
        <Animated.View style={[styles.ring, { transform: [{ scale: ring1Scale }], opacity: ring1Opacity }]} />
        <Animated.View style={[styles.ring, { transform: [{ scale: ring2Scale }], opacity: ring2Opacity }]} />
        <Animated.View style={[styles.circle, { transform: [{ scale: pulse }] }]}>
          <Animated.View style={{ transform: [{ rotate }] }}>
            <Loader2 size={32} color={colors.primary} strokeWidth={1.5} />
          </Animated.View>
        </Animated.View>
        <View style={styles.orbitDot1}>
          <View style={styles.orbitDot} />
        </View>
        <View style={styles.orbitDot2}>
          <View style={[styles.orbitDot, styles.orbitDotAccent]} />
        </View>
      </View>

      {text && (
        <View style={styles.textArea}>
          <Text style={styles.text}>{text}</Text>
          <View style={styles.dots}>
            <Animated.View style={[styles.dot, { opacity: dot1 }]} />
            <Animated.View style={[styles.dot, { opacity: dot2 }]} />
            <Animated.View style={[styles.dot, { opacity: dot3 }]} />
          </View>
        </View>
      )}
    </View>
  );

  if (fullScreen) {
    return (
      <Modal transparent visible={visible} animationType="fade">
        <View style={styles.overlay}>{content}</View>
      </Modal>
    );
  }

  return visible ? content : null;
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.88)",
    alignItems: "center",
    justifyContent: "center",
  },
  inner: {
    alignItems: "center",
    gap: 28,
  },
  loaderWrap: {
    width: 100,
    height: 100,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  ring: {
    position: "absolute",
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  circle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.primary + "44",
    alignItems: "center",
    justifyContent: "center",
  },
  orbitDot1: {
    position: "absolute",
    top: 8,
    right: 8,
  },
  orbitDot2: {
    position: "absolute",
    bottom: 10,
    left: 10,
  },
  orbitDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  orbitDotAccent: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  textArea: {
    alignItems: "center",
    gap: 14,
  },
  text: {
    fontSize: 17,
    fontWeight: "600" as const,
    color: colors.textPrimary,
    textAlign: "center",
    paddingHorizontal: 32,
  },
  dots: {
    flexDirection: "row",
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
});
