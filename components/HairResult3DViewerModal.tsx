import React, { useCallback, useEffect, useRef } from "react";
import {
  Modal,
  View,
  Text,
  Pressable,
  Image,
  Animated,
  StyleSheet,
  Dimensions,
  Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  GestureHandlerRootView,
  PanGestureHandler,
  State,
  type PanGestureHandlerGestureEvent,
  type PanGestureHandlerStateChangeEvent,
} from "react-native-gesture-handler";
import { X, FlipHorizontal2, RotateCw, RotateCcw } from "lucide-react-native";
import colors from "@/constants/colors";

const { width: SCREEN_W } = Dimensions.get("window");
const MAX_ROTATE_Y = 58;
const MAX_ROTATE_X = 38;
const PAN_Y_SENS = 0.28;
const PAN_X_SENS = 0.22;

type Props = {
  visible: boolean;
  imageUri: string;
  onClose: () => void;
};

export default function HairResult3DViewerModal({ visible, imageUri, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const rotateY = useRef(new Animated.Value(0)).current;
  const rotateX = useRef(new Animated.Value(0)).current;
  const rotateZ = useRef(new Animated.Value(0)).current;
  const mirror = useRef(new Animated.Value(1)).current;

  const baseY = useRef(0);
  const baseX = useRef(0);
  const grantY = useRef(0);
  const grantX = useRef(0);
  const mirroredRef = useRef(false);
  const zHalfRef = useRef(false);

  const resetTransforms = useCallback(
    (animated: boolean) => {
      baseY.current = 0;
      baseX.current = 0;
      mirroredRef.current = false;
      zHalfRef.current = false;
      if (animated) {
        Animated.parallel([
          Animated.spring(rotateY, { toValue: 0, useNativeDriver: true, friction: 8, tension: 48 }),
          Animated.spring(rotateX, { toValue: 0, useNativeDriver: true, friction: 8, tension: 48 }),
          Animated.spring(rotateZ, { toValue: 0, useNativeDriver: true, friction: 8, tension: 48 }),
          Animated.spring(mirror, { toValue: 1, useNativeDriver: true, friction: 9, tension: 80 }),
        ]).start();
      } else {
        rotateY.setValue(0);
        rotateX.setValue(0);
        rotateZ.setValue(0);
        mirror.setValue(1);
      }
    },
    [rotateY, rotateX, rotateZ, mirror],
  );

  useEffect(() => {
    if (visible) {
      resetTransforms(false);
      if (Platform.OS === "ios") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    }
  }, [visible, imageUri, resetTransforms]);

  const applyAngles = useCallback(
    (yDeg: number, xDeg: number) => {
      const ny = Math.max(-MAX_ROTATE_Y, Math.min(MAX_ROTATE_Y, yDeg));
      const nx = Math.max(-MAX_ROTATE_X, Math.min(MAX_ROTATE_X, xDeg));
      rotateY.setValue(ny);
      rotateX.setValue(nx);
      return { ny, nx };
    },
    [rotateY, rotateX],
  );

  const onPanGesture = useCallback(
    (e: PanGestureHandlerGestureEvent) => {
      if (e.nativeEvent.state !== State.ACTIVE) return;
      const { translationX, translationY } = e.nativeEvent;
      const y = grantY.current + translationX * PAN_Y_SENS;
      const x = grantX.current - translationY * PAN_X_SENS;
      applyAngles(y, x);
    },
    [applyAngles],
  );

  const onPanStateChange = useCallback(
    (e: PanGestureHandlerStateChangeEvent) => {
      const { state, translationX, translationY } = e.nativeEvent;
      if (state === State.BEGAN) {
        grantY.current = baseY.current;
        grantX.current = baseX.current;
      }
      if (state === State.END || state === State.CANCELLED) {
        const y = grantY.current + translationX * PAN_Y_SENS;
        const x = grantX.current - translationY * PAN_X_SENS;
        const { ny, nx } = applyAngles(y, x);
        baseY.current = ny;
        baseX.current = nx;
      }
    },
    [applyAngles],
  );

  const yDeg = rotateY.interpolate({
    inputRange: [-MAX_ROTATE_Y - 1, MAX_ROTATE_Y + 1],
    outputRange: [`-${MAX_ROTATE_Y + 1}deg`, `${MAX_ROTATE_Y + 1}deg`],
    extrapolate: "clamp",
  });

  const xDeg = rotateX.interpolate({
    inputRange: [-MAX_ROTATE_X - 1, MAX_ROTATE_X + 1],
    outputRange: [`-${MAX_ROTATE_X + 1}deg`, `${MAX_ROTATE_X + 1}deg`],
    extrapolate: "clamp",
  });

  const zDeg = rotateZ.interpolate({
    inputRange: [0, 360],
    outputRange: ["0deg", "360deg"],
  });

  const flipMirror = () => {
    mirroredRef.current = !mirroredRef.current;
    Animated.spring(mirror, {
      toValue: mirroredRef.current ? -1 : 1,
      useNativeDriver: true,
      friction: 7,
      tension: 80,
    }).start();
    if (Platform.OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
  };

  const flip180 = () => {
    zHalfRef.current = !zHalfRef.current;
    Animated.spring(rotateZ, {
      toValue: zHalfRef.current ? 180 : 0,
      useNativeDriver: true,
      friction: 8,
      tension: 56,
    }).start();
    if (Platform.OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
  };

  const cardW = Math.min(SCREEN_W - 40, 340);

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.flex}>
        <View style={[styles.backdrop, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.header}>
            <Pressable onPress={onClose} hitSlop={14} style={styles.iconBtn}>
              <X size={24} color={colors.textPrimary} strokeWidth={2} />
            </Pressable>
            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>3D hair look</Text>
              <Text style={styles.headerSub}>Drag to rotate · fine-check the cut from any angle</Text>
            </View>
            <View style={styles.iconBtn} />
          </View>

          <PanGestureHandler
            onGestureEvent={onPanGesture}
            onHandlerStateChange={onPanStateChange}
            activeOffsetX={[-10, 10]}
            activeOffsetY={[-10, 10]}
          >
            <View style={styles.panShell}>
              <Animated.View
                style={[
                  styles.cardStage,
                  {
                    transform: [{ perspective: 1200 }, { rotateY: yDeg }, { rotateX: xDeg }, { rotateZ: zDeg }, { scaleX: mirror }],
                  },
                ]}
              >
                <View style={[styles.cardChrome, { width: cardW }]}>
                  <View style={styles.cardInner}>
                    <Image source={{ uri: imageUri }} style={styles.cardImg} resizeMode="cover" />
                    <LinearGradient
                      colors={["rgba(255,255,255,0.22)", "rgba(255,255,255,0)", "rgba(255,255,255,0)", "rgba(0,0,0,0.2)"]}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={StyleSheet.absoluteFill}
                      pointerEvents="none"
                    />
                  </View>
                </View>
              </Animated.View>
            </View>
          </PanGestureHandler>

          <Text style={styles.dragCue}>← Drag horizontally or vertically →</Text>

          <View style={styles.toolbar}>
            <Pressable style={styles.toolBtn} onPress={flipMirror}>
              <FlipHorizontal2 size={20} color={colors.primary} strokeWidth={2.2} />
              <Text style={styles.toolLabel}>Mirror</Text>
              <Text style={styles.toolHint}>Swap L/R</Text>
            </Pressable>
            <Pressable style={styles.toolBtn} onPress={flip180}>
              <RotateCw size={20} color={colors.primary} strokeWidth={2.2} />
              <Text style={styles.toolLabel}>Turn 180°</Text>
              <Text style={styles.toolHint}>Back view</Text>
            </Pressable>
            <Pressable style={styles.toolBtn} onPress={() => resetTransforms(true)}>
              <RotateCcw size={20} color={colors.textSecondary} strokeWidth={2.2} />
              <Text style={[styles.toolLabel, { color: colors.textSecondary }]}>Reset</Text>
              <Text style={styles.toolHint}>Center view</Text>
            </Pressable>
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.94)",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerCenter: { flex: 1, alignItems: "center" },
  headerTitle: { fontSize: 17, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.2 },
  headerSub: { fontSize: 11, color: colors.textMuted, marginTop: 4, textAlign: "center", paddingHorizontal: 8, lineHeight: 15 },
  panShell: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 320,
  },
  cardStage: {
    alignItems: "center",
    justifyContent: "center",
  },
  cardChrome: {
    borderRadius: 20,
    borderWidth: 2.5,
    borderColor: colors.primary + "CC",
    backgroundColor: colors.surface,
    overflow: "hidden",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.55,
        shadowRadius: 20,
      },
      android: { elevation: 18 },
      default: {},
    }),
  },
  cardInner: {
    aspectRatio: 3 / 4,
    width: "100%",
    overflow: "hidden",
    backgroundColor: "#0a0a0a",
  },
  cardImg: { width: "100%", height: "100%" },
  dragCue: {
    fontSize: 11,
    fontWeight: "600" as const,
    color: colors.textMuted,
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  toolbar: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 16,
  },
  toolBtn: {
    flex: 1,
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: 4,
  },
  toolLabel: { fontSize: 12, fontWeight: "800" as const, color: colors.textPrimary, marginTop: 2 },
  toolHint: { fontSize: 10, color: colors.textMuted, fontWeight: "500" as const },
});
