import React, { useEffect, useRef } from "react";
import { View, Text, StyleSheet, Animated, Modal } from "react-native";
import { Sparkles, Wand2, Stars } from "lucide-react-native";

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
  const sparkle1 = useRef(new Animated.Value(0)).current;
  const sparkle2 = useRef(new Animated.Value(0)).current;
  const sparkle3 = useRef(new Animated.Value(0)).current;
  const sparkle4 = useRef(new Animated.Value(0)).current;
  const sparkle5 = useRef(new Animated.Value(0)).current;
  const sparkle6 = useRef(new Animated.Value(0)).current;
  const sparkle7 = useRef(new Animated.Value(0)).current;
  const sparkle8 = useRef(new Animated.Value(0)).current;
  const rotation = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const float1 = useRef(new Animated.Value(0)).current;
  const float2 = useRef(new Animated.Value(0)).current;
  const float3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    const createSparkleAnimation = (
      animValue: Animated.Value,
      delay: number,
      duration: number = 800
    ) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(animValue, {
            toValue: 1,
            duration,
            useNativeDriver: true,
          }),
          Animated.timing(animValue, {
            toValue: 0,
            duration,
            useNativeDriver: true,
          }),
        ])
      );
    };

    const createFloatAnimation = (
      animValue: Animated.Value,
      delay: number
    ) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(animValue, {
            toValue: 1,
            duration: 2500,
            useNativeDriver: true,
          }),
        ])
      );
    };

    const rotationAnimation = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 2000,
        useNativeDriver: true,
      })
    );

    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.3,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );

    const glowAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1500,
          useNativeDriver: true,
        }),
      ])
    );

    Animated.parallel([
      createSparkleAnimation(sparkle1, 0, 700),
      createSparkleAnimation(sparkle2, 200, 900),
      createSparkleAnimation(sparkle3, 400, 600),
      createSparkleAnimation(sparkle4, 100, 800),
      createSparkleAnimation(sparkle5, 500, 750),
      createSparkleAnimation(sparkle6, 300, 850),
      createSparkleAnimation(sparkle7, 600, 700),
      createSparkleAnimation(sparkle8, 150, 950),
      createFloatAnimation(float1, 0),
      createFloatAnimation(float2, 800),
      createFloatAnimation(float3, 1600),
      rotationAnimation,
      pulseAnimation,
      glowAnimation,
    ]).start();
  }, [sparkle1, sparkle2, sparkle3, sparkle4, sparkle5, sparkle6, sparkle7, sparkle8, rotation, pulse, glow, float1, float2, float3, visible]);

  const rotate = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const glowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.15, 0.4],
  });

  const floatY1 = float1.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -150],
  });

  const floatY2 = float2.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -150],
  });

  const floatY3 = float3.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -150],
  });

  const floatOpacity1 = float1.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.8, 0],
  });

  const floatOpacity2 = float2.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.8, 0],
  });

  const floatOpacity3 = float3.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.8, 0],
  });

  const content = (
    <View style={styles.container}>
      <Animated.View style={[styles.glowCircle, { transform: [{ scale: pulse }], opacity: glowOpacity }]} />
      <Animated.View style={[styles.glowCircle2, { transform: [{ scale: pulse }], opacity: 0.15 }]} />
      
      <Animated.View style={[styles.floatingParticle, { transform: [{ translateY: floatY1 }, { translateX: -20 }], opacity: floatOpacity1 }]}>
        <Stars size={12} color="#FFD700" fill="#FFD700" />
      </Animated.View>
      <Animated.View style={[styles.floatingParticle, { transform: [{ translateY: floatY2 }, { translateX: 30 }], opacity: floatOpacity2 }]}>
        <Sparkles size={10} color="#FF6B9D" fill="#FF6B9D" />
      </Animated.View>
      <Animated.View style={[styles.floatingParticle, { transform: [{ translateY: floatY3 }, { translateX: -10 }], opacity: floatOpacity3 }]}>
        <Stars size={14} color="#9C27B0" fill="#9C27B0" />
      </Animated.View>
      
      <View style={styles.sparklesContainer}>
        <Animated.View
          style={[
            styles.sparkle,
            {
              opacity: sparkle1,
              transform: [{ scale: sparkle1 }],
              top: -25,
              left: 35,
            },
          ]}
        >
          <Sparkles size={22} color="#FFD700" fill="#FFD700" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sparkle,
            {
              opacity: sparkle2,
              transform: [{ scale: sparkle2 }],
              top: 30,
              right: -10,
            },
          ]}
        >
          <Sparkles size={18} color="#FF6B9D" fill="#FF6B9D" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sparkle,
            {
              opacity: sparkle3,
              transform: [{ scale: sparkle3 }],
              bottom: -15,
              left: -10,
            },
          ]}
        >
          <Sparkles size={20} color="#9C27B0" fill="#9C27B0" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sparkle,
            {
              opacity: sparkle4,
              transform: [{ scale: sparkle4 }],
              top: -10,
              right: 20,
            },
          ]}
        >
          <Stars size={16} color="#FFD700" fill="#FFD700" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sparkle,
            {
              opacity: sparkle5,
              transform: [{ scale: sparkle5 }],
              bottom: 25,
              right: 15,
            },
          ]}
        >
          <Sparkles size={14} color="#FF6B9D" fill="#FF6B9D" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sparkle,
            {
              opacity: sparkle6,
              transform: [{ scale: sparkle6 }],
              top: 5,
              left: -15,
            },
          ]}
        >
          <Stars size={18} color="#9C27B0" fill="#9C27B0" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sparkle,
            {
              opacity: sparkle7,
              transform: [{ scale: sparkle7 }],
              bottom: 0,
              right: 35,
            },
          ]}
        >
          <Sparkles size={16} color="#FFD700" fill="#FFD700" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sparkle,
            {
              opacity: sparkle8,
              transform: [{ scale: sparkle8 }],
              top: 40,
              left: 10,
            },
          ]}
        >
          <Stars size={15} color="#FF6B9D" fill="#FF6B9D" />
        </Animated.View>
        <Animated.View style={{ transform: [{ rotate }] }}>
          <Wand2 size={36} color="#FF6B9D" strokeWidth={2.5} />
        </Animated.View>
      </View>
      {text && <Text style={styles.text}>{text}</Text>}
    </View>
  );

  if (fullScreen) {
    return (
      <Modal transparent visible={visible} animationType="fade">
        <View style={styles.fullScreenOverlay}>{content}</View>
      </Modal>
    );
  }

  return visible ? content : null;
}

const styles = StyleSheet.create({
  fullScreenOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    alignItems: "center",
    gap: 24,
  },
  glowCircle: {
    position: "absolute" as const,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "#FF6B9D",
  },
  glowCircle2: {
    position: "absolute" as const,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "#9C27B0",
  },
  sparklesContainer: {
    width: 100,
    height: 100,
    alignItems: "center",
    justifyContent: "center",
    position: "relative" as const,
  },
  sparkle: {
    position: "absolute" as const,
  },
  floatingParticle: {
    position: "absolute" as const,
  },
  text: {
    fontSize: 18,
    fontWeight: "600" as const,
    color: "#FFFFFF",
    textAlign: "center",
    paddingHorizontal: 32,
    marginTop: 8,
  },
});
