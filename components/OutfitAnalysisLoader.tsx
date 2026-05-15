import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Modal,
  Image,
  Dimensions,
  Platform,
  Easing,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Sparkles, ScanLine } from "lucide-react-native";
import colors from "@/constants/colors";

const ND = Platform.OS !== "web";
const { width: SW, height: SH } = Dimensions.get("window");
const FRAME_W = Math.min(SW * 0.82, 340);
const FRAME_H = FRAME_W * 1.22;

const SCAN_STEPS = [
  "Mapping silhouette & proportions",
  "Extracting color palette",
  "Evaluating fit & tailoring",
  "Scoring style & trend alignment",
  "Building your style report",
];

type Props = {
  visible: boolean;
  imageUri: string | null;
};

/** Full-screen “AI scan” overlay — zoomed outfit photo with 3D-style scan FX. */
export default function OutfitAnalysisLoader({ visible, imageUri }: Props) {
  const [stepIdx, setStepIdx] = useState(0);

  const zoom      = useRef(new Animated.Value(1)).current;
  const tilt      = useRef(new Animated.Value(0)).current;
  const scanY     = useRef(new Animated.Value(0)).current;
  const gridOp    = useRef(new Animated.Value(0.35)).current;
  const ringRot   = useRef(new Animated.Value(0)).current;
  const ringPulse = useRef(new Animated.Value(1)).current;
  const glowOp    = useRef(new Animated.Value(0.4)).current;
  const bracket   = useRef(new Animated.Value(0)).current;
  const progress  = useRef(new Animated.Value(0)).current;
  const float1    = useRef(new Animated.Value(0)).current;
  const float2    = useRef(new Animated.Value(0)).current;
  const entryOp   = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    setStepIdx(0);
    entryOp.setValue(0);
    scanY.setValue(0);
    progress.setValue(0);

    const entry = Animated.timing(entryOp, {
      toValue: 1,
      duration: 420,
      useNativeDriver: ND,
    });

    const zoomLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(zoom, { toValue: 1.12, duration: 2800, easing: Easing.inOut(Easing.quad), useNativeDriver: ND }),
        Animated.timing(zoom, { toValue: 1, duration: 2800, easing: Easing.inOut(Easing.quad), useNativeDriver: ND }),
      ]),
    );

    const tiltLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(tilt, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
        Animated.timing(tilt, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      ]),
    );

    const scanLoop = Animated.loop(
      Animated.timing(scanY, { toValue: 1, duration: 2200, easing: Easing.linear, useNativeDriver: ND }),
    );

    const gridLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(gridOp, { toValue: 0.75, duration: 900, useNativeDriver: ND }),
        Animated.timing(gridOp, { toValue: 0.25, duration: 900, useNativeDriver: ND }),
      ]),
    );

    const rotLoop = Animated.loop(
      Animated.timing(ringRot, { toValue: 1, duration: 8000, easing: Easing.linear, useNativeDriver: ND }),
    );

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringPulse, { toValue: 1.06, duration: 1100, useNativeDriver: ND }),
        Animated.timing(ringPulse, { toValue: 1, duration: 1100, useNativeDriver: ND }),
      ]),
    );

    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowOp, { toValue: 0.85, duration: 1400, useNativeDriver: ND }),
        Animated.timing(glowOp, { toValue: 0.35, duration: 1400, useNativeDriver: ND }),
      ]),
    );

    const bracketLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bracket, { toValue: 1, duration: 700, useNativeDriver: ND }),
        Animated.timing(bracket, { toValue: 0.55, duration: 700, useNativeDriver: ND }),
      ]),
    );

    const progAnim = Animated.timing(progress, {
      toValue: 1,
      duration: 14000,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    });

    const floatLoop = (v: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
          Animated.timing(v, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
        ]),
      );

    const f1 = floatLoop(float1, 0);
    const f2 = floatLoop(float2, 600);

    entry.start();
    zoomLoop.start();
    tiltLoop.start();
    scanLoop.start();
    gridLoop.start();
    rotLoop.start();
    pulseLoop.start();
    glowLoop.start();
    bracketLoop.start();
    progAnim.start();
    f1.start();
    f2.start();

    const stepTimer = setInterval(() => {
      setStepIdx((i) => (i + 1) % SCAN_STEPS.length);
    }, 2400);

    return () => {
      entry.stop();
      zoomLoop.stop();
      tiltLoop.stop();
      scanLoop.stop();
      gridLoop.stop();
      rotLoop.stop();
      pulseLoop.stop();
      glowLoop.stop();
      bracketLoop.stop();
      progAnim.stop();
      f1.stop();
      f2.stop();
      clearInterval(stepTimer);
    };
  }, [visible, bracket, entryOp, float1, float2, glowOp, gridOp, progress, ringPulse, ringRot, scanY, tilt, zoom]);

  const rotateX = tilt.interpolate({ inputRange: [0, 1], outputRange: ["4deg", "-4deg"] });
  const rotateZ = ringRot.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const scanTop = scanY.interpolate({ inputRange: [0, 1], outputRange: [-24, FRAME_H + 24] });
  const progWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "92%"] });
  const bracketScale = bracket.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] });
  const orbit1Y = float1.interpolate({ inputRange: [0, 1], outputRange: [8, -12] });
  const orbit2Y = float2.interpolate({ inputRange: [0, 1], outputRange: [-10, 14] });

  if (!visible) return null;

  return (
    <Modal transparent visible={visible} animationType="fade" statusBarTranslucent>
      <Animated.View style={[s.overlay, { opacity: entryOp }]}>
        <LinearGradient
          colors={["rgba(0,0,0,0.92)", "rgba(8,8,8,0.97)", "rgba(0,0,0,0.94)"]}
          style={StyleSheet.absoluteFill}
        />

        {/* Ambient orbs */}
        <Animated.View style={[s.ambientOrb, s.orbLeft, { opacity: glowOp }]} />
        <Animated.View style={[s.ambientOrb, s.orbRight, { opacity: glowOp }]} />

        <View style={s.centerCol}>
          <View style={s.badgeRow}>
            <ScanLine size={14} color={colors.primary} strokeWidth={2.2} />
            <Text style={s.badgeTxt}>AI STYLE SCAN</Text>
            <View style={s.livePill}>
              <View style={s.liveDot} />
              <Text style={s.liveTxt}>LIVE</Text>
            </View>
          </View>

          {/* 3D frame */}
          <Animated.View
            style={[
              s.frameOuter,
              {
                transform: [
                  { perspective: 900 },
                  { scale: ringPulse },
                ],
              },
            ]}
          >
            <Animated.View
              style={[
                s.rotRing,
                { transform: [{ rotate: rotateZ }] },
              ]}
            />
            <Animated.View
              style={[
                s.frameInner,
                {
                  transform: [
                    { perspective: 900 },
                    { rotateX },
                    { scale: zoom },
                  ],
                },
              ]}
            >
              {imageUri ? (
                <Image source={{ uri: imageUri }} style={s.photo} resizeMode="cover" />
              ) : (
                <View style={[s.photo, s.photoPlaceholder]}>
                  <Sparkles size={48} color={colors.primary} strokeWidth={1.4} />
                </View>
              )}

              {/* Holographic grid */}
              <Animated.View style={[s.gridOverlay, { opacity: gridOp }]} pointerEvents="none">
                {Array.from({ length: 10 }).map((_, i) => (
                  <View key={i} style={[s.gridLine, { top: `${(i + 1) * 9}%` }]} />
                ))}
                {Array.from({ length: 6 }).map((_, i) => (
                  <View key={`v${i}`} style={[s.gridLineV, { left: `${(i + 1) * 14}%` }]} />
                ))}
              </Animated.View>

              {/* Scan beam */}
              <Animated.View style={[s.scanBeam, { transform: [{ translateY: scanTop }] }]} pointerEvents="none">
                <LinearGradient
                  colors={["transparent", colors.primary + "55", colors.primary, colors.primary + "55", "transparent"]}
                  style={s.scanGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                />
                <View style={s.scanCore} />
              </Animated.View>

              <LinearGradient
                colors={["transparent", "rgba(0,0,0,0.35)", "transparent"]}
                style={s.vignette}
                pointerEvents="none"
              />
            </Animated.View>

            {/* Corner brackets */}
            <Animated.View
              style={[s.bracket, s.bracketTL, { opacity: bracket, transform: [{ scale: bracketScale }] }]}
              pointerEvents="none"
            />
            <Animated.View
              style={[s.bracket, s.bracketTR, { opacity: bracket, transform: [{ scale: bracketScale }] }]}
              pointerEvents="none"
            />
            <Animated.View
              style={[s.bracket, s.bracketBL, { opacity: bracket, transform: [{ scale: bracketScale }] }]}
              pointerEvents="none"
            />
            <Animated.View
              style={[s.bracket, s.bracketBR, { opacity: bracket, transform: [{ scale: bracketScale }] }]}
              pointerEvents="none"
            />
          </Animated.View>

          {/* Floating sparkles */}
          <Animated.View style={[s.orbitSpark, s.orbit1, { transform: [{ translateY: orbit1Y }] }]}>
            <Sparkles size={16} color={colors.primary} strokeWidth={2} />
          </Animated.View>
          <Animated.View style={[s.orbitSpark, s.orbit2, { transform: [{ translateY: orbit2Y }] }]}>
            <Sparkles size={12} color={colors.primaryLight} strokeWidth={2} />
          </Animated.View>

          <Text style={s.stepText}>{SCAN_STEPS[stepIdx]}</Text>

          <View style={s.progressTrack}>
            <Animated.View style={[s.progressFill, { width: progWidth }]} />
          </View>
          <Text style={s.footerHint}>StyleSense AI is reading every detail of your look</Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

const BRACKET = 28;
const BRACKET_W = 3;

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  ambientOrb: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: colors.primary,
  },
  orbLeft:  { top: SH * 0.12, left: -80 },
  orbRight: { bottom: SH * 0.14, right: -90, backgroundColor: colors.accent, opacity: 0.15 },

  centerCol: {
    alignItems: "center",
    paddingHorizontal: 20,
    gap: 16,
    position: "relative",
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.card + "CC",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.primary + "40",
  },
  badgeTxt: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 2,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginLeft: 4,
    backgroundColor: colors.success + "22",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  liveDot:  { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success },
  liveTxt:  { fontSize: 9, fontWeight: "800", color: colors.success, letterSpacing: 1 },

  frameOuter: {
    width: FRAME_W + 24,
    height: FRAME_H + 24,
    alignItems: "center",
    justifyContent: "center",
  },
  rotRing: {
    position: "absolute",
    width: FRAME_W + 20,
    height: FRAME_H + 20,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.primary + "35",
    borderStyle: "dashed",
  },
  frameInner: {
    width: FRAME_W,
    height: FRAME_H,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.primary + "70",
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 16,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  photoPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
  },

  gridOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  gridLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: colors.primary + "35",
  },
  gridLineV: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: colors.primary + "22",
  },

  scanBeam: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 56,
    alignItems: "center",
  },
  scanGradient: {
    ...StyleSheet.absoluteFillObject,
  },
  scanCore: {
    height: 2,
    width: "100%",
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 8,
  },

  vignette: {
    ...StyleSheet.absoluteFillObject,
  },

  bracket: {
    position: "absolute",
    width: BRACKET,
    height: BRACKET,
    borderColor: colors.primary,
  },
  bracketTL: {
    top: 8,
    left: 8,
    borderTopWidth: BRACKET_W,
    borderLeftWidth: BRACKET_W,
    borderTopLeftRadius: 8,
  },
  bracketTR: {
    top: 8,
    right: 8,
    borderTopWidth: BRACKET_W,
    borderRightWidth: BRACKET_W,
    borderTopRightRadius: 8,
  },
  bracketBL: {
    bottom: 8,
    left: 8,
    borderBottomWidth: BRACKET_W,
    borderLeftWidth: BRACKET_W,
    borderBottomLeftRadius: 8,
  },
  bracketBR: {
    bottom: 8,
    right: 8,
    borderBottomWidth: BRACKET_W,
    borderRightWidth: BRACKET_W,
    borderBottomRightRadius: 8,
  },

  orbitSpark: {
    position: "absolute",
  },
  orbit1: { top: FRAME_H * 0.5 + 20, left: SW * 0.08 },
  orbit2: { top: FRAME_H * 0.5 - 10, right: SW * 0.1 },

  stepText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.textPrimary,
    textAlign: "center",
    letterSpacing: 0.2,
    minHeight: 22,
    paddingHorizontal: 12,
  },
  progressTrack: {
    width: SW * 0.72,
    maxWidth: 300,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.separator,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
  footerHint: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    paddingHorizontal: 24,
  },
});
