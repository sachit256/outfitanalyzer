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
import { ScanLine } from "lucide-react-native";
import colors from "@/constants/colors";

const ND = Platform.OS !== "web";
const { width: SW, height: SH } = Dimensions.get("window");
const FRAME_W = Math.min(SW * 0.84, 340);
const FRAME_H = FRAME_W * 1.28;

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

/** Full-screen outfit analysis overlay — on-brand gold scan over the full photo. */
export default function OutfitAnalysisLoader({ visible, imageUri }: Props) {
  const [stepIdx, setStepIdx] = useState(0);

  const scanY      = useRef(new Animated.Value(0)).current;
  const scanGlow   = useRef(new Animated.Value(0.5)).current;
  const bracket    = useRef(new Animated.Value(0)).current;
  const progress   = useRef(new Animated.Value(0)).current;
  const entryOp    = useRef(new Animated.Value(0)).current;
  const framePulse = useRef(new Animated.Value(1)).current;
  const orbDrift   = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    setStepIdx(0);
    entryOp.setValue(0);
    scanY.setValue(0);
    progress.setValue(0);

    const entry = Animated.timing(entryOp, {
      toValue: 1,
      duration: 380,
      useNativeDriver: ND,
    });

    const scanLoop = Animated.loop(
      Animated.timing(scanY, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.quad), useNativeDriver: ND }),
    );

    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanGlow, { toValue: 1, duration: 900, useNativeDriver: ND }),
        Animated.timing(scanGlow, { toValue: 0.45, duration: 900, useNativeDriver: ND }),
      ]),
    );

    const bracketLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bracket, { toValue: 1, duration: 800, useNativeDriver: ND }),
        Animated.timing(bracket, { toValue: 0.6, duration: 800, useNativeDriver: ND }),
      ]),
    );

    const frameLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(framePulse, { toValue: 1.012, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
        Animated.timing(framePulse, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      ]),
    );

    const orbLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(orbDrift, { toValue: 1, duration: 5000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
        Animated.timing(orbDrift, { toValue: 0, duration: 5000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      ]),
    );

    const progAnim = Animated.timing(progress, {
      toValue: 1,
      duration: 14000,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    });

    entry.start();
    scanLoop.start();
    glowLoop.start();
    bracketLoop.start();
    frameLoop.start();
    orbLoop.start();
    progAnim.start();

    const stepTimer = setInterval(() => {
      setStepIdx((i) => (i + 1) % SCAN_STEPS.length);
    }, 2400);

    return () => {
      entry.stop();
      scanLoop.stop();
      glowLoop.stop();
      bracketLoop.stop();
      frameLoop.stop();
      orbLoop.stop();
      progAnim.stop();
      clearInterval(stepTimer);
    };
  }, [visible, bracket, entryOp, framePulse, orbDrift, progress, scanGlow, scanY]);

  const scanTop = scanY.interpolate({ inputRange: [0, 1], outputRange: [0, FRAME_H] });
  const progWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "92%"] });
  const bracketOp = bracket.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  const orb1Y = orbDrift.interpolate({ inputRange: [0, 1], outputRange: [0, -18] });
  const orb2Y = orbDrift.interpolate({ inputRange: [0, 1], outputRange: [0, 14] });

  if (!visible) return null;

  return (
    <Modal transparent visible={visible} animationType="fade" statusBarTranslucent>
      <Animated.View style={[s.overlay, { opacity: entryOp }]}>
        {/* Background — matches Analyze tab atmosphere */}
        <View style={s.bgBase} />
        <Animated.View style={[s.orb, s.orb1, { transform: [{ translateY: orb1Y }] }]} />
        <Animated.View style={[s.orb, s.orb2, { transform: [{ translateY: orb2Y }] }]} />
        <Animated.View style={[s.orb, s.orb3]} />

        <View style={s.centerCol}>
          {/* Status badge */}
          <View style={s.badgeRow}>
            <ScanLine size={13} color={colors.primary} strokeWidth={2} />
            <Text style={s.badgeTxt}>ANALYZING OUTFIT</Text>
            <View style={s.livePill}>
              <View style={s.liveDot} />
              <Text style={s.liveTxt}>LIVE</Text>
            </View>
          </View>

          {/* Photo frame */}
          <Animated.View style={[s.frameWrap, { transform: [{ scale: framePulse }] }]}>
            <View style={s.frameInner}>
              {imageUri ? (
                <Image source={{ uri: imageUri }} style={s.photo} resizeMode="contain" />
              ) : (
                <View style={[s.photo, s.photoPlaceholder]}>
                  <ScanLine size={40} color={colors.primary} strokeWidth={1.5} />
                </View>
              )}

              {/* Soft edge vignette */}
              <LinearGradient
                colors={["rgba(8,8,8,0.35)", "transparent", "transparent", "rgba(8,8,8,0.25)"]}
                locations={[0, 0.12, 0.88, 1]}
                style={s.edgeVignette}
                pointerEvents="none"
              />

              {/* Gold scan line */}
              <Animated.View
                style={[s.scanRow, { transform: [{ translateY: scanTop }], opacity: scanGlow }]}
                pointerEvents="none"
              >
                <LinearGradient
                  colors={[
                    "transparent",
                    colors.primaryDark + "00",
                    colors.primary + "30",
                    colors.primary + "55",
                    colors.primary + "30",
                    colors.primaryDark + "00",
                    "transparent",
                  ]}
                  locations={[0, 0.15, 0.35, 0.5, 0.65, 0.85, 1]}
                  style={s.scanTrail}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                />
                <View style={s.scanLine} />
                <LinearGradient
                  colors={["transparent", colors.primary + "18", "transparent"]}
                  style={s.scanBloom}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                />
              </Animated.View>
            </View>

            {/* Corner brackets */}
            <Animated.View style={[s.bracket, s.bracketTL, { opacity: bracketOp }]} pointerEvents="none" />
            <Animated.View style={[s.bracket, s.bracketTR, { opacity: bracketOp }]} pointerEvents="none" />
            <Animated.View style={[s.bracket, s.bracketBL, { opacity: bracketOp }]} pointerEvents="none" />
            <Animated.View style={[s.bracket, s.bracketBR, { opacity: bracketOp }]} pointerEvents="none" />
          </Animated.View>

          <Text style={s.stepText}>{SCAN_STEPS[stepIdx]}</Text>

          <View style={s.progressTrack}>
            <Animated.View style={[s.progressFill, { width: progWidth }]}>
              <LinearGradient
                colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          </View>

          <Text style={s.footerHint}>Reading every detail of your look</Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

const BRACKET = 22;
const BRACKET_W = 2;

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  bgBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.bg,
  },
  orb: {
    position: "absolute",
    borderRadius: 999,
  },
  orb1: {
    width: 320,
    height: 320,
    backgroundColor: colors.primary,
    opacity: 0.05,
    top: SH * 0.06,
    left: -100,
  },
  orb2: {
    width: 260,
    height: 260,
    backgroundColor: colors.accent,
    opacity: 0.035,
    bottom: SH * 0.1,
    right: -80,
  },
  orb3: {
    width: 180,
    height: 180,
    backgroundColor: colors.primary,
    opacity: 0.03,
    bottom: SH * 0.28,
    left: 40,
  },

  centerCol: {
    alignItems: "center",
    paddingHorizontal: 20,
    gap: 18,
  },

  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  badgeTxt: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.textSecondary,
    letterSpacing: 2,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginLeft: 2,
    backgroundColor: colors.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  liveDot:  { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.success },
  liveTxt:  { fontSize: 9, fontWeight: "800", color: colors.success, letterSpacing: 0.8 },

  frameWrap: {
    width: FRAME_W,
    height: FRAME_H,
    position: "relative",
  },
  frameInner: {
    width: FRAME_W,
    height: FRAME_H,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary + "44",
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

  edgeVignette: {
    ...StyleSheet.absoluteFillObject,
  },

  scanRow: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 40,
    marginTop: -20,
    alignItems: "center",
    justifyContent: "center",
  },
  scanTrail: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 18,
    height: 3,
    borderRadius: 2,
  },
  scanLine: {
    width: "92%",
    height: 1.5,
    backgroundColor: colors.primaryLight,
    borderRadius: 1,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 8,
    elevation: 6,
  },
  scanBloom: {
    position: "absolute",
    left: "4%",
    right: "4%",
    top: 20,
    height: 28,
    borderRadius: 14,
  },

  bracket: {
    position: "absolute",
    width: BRACKET,
    height: BRACKET,
    borderColor: colors.primary,
  },
  bracketTL: {
    top: -2,
    left: -2,
    borderTopWidth: BRACKET_W,
    borderLeftWidth: BRACKET_W,
    borderTopLeftRadius: 10,
  },
  bracketTR: {
    top: -2,
    right: -2,
    borderTopWidth: BRACKET_W,
    borderRightWidth: BRACKET_W,
    borderTopRightRadius: 10,
  },
  bracketBL: {
    bottom: -2,
    left: -2,
    borderBottomWidth: BRACKET_W,
    borderLeftWidth: BRACKET_W,
    borderBottomLeftRadius: 10,
  },
  bracketBR: {
    bottom: -2,
    right: -2,
    borderBottomWidth: BRACKET_W,
    borderRightWidth: BRACKET_W,
    borderBottomRightRadius: 10,
  },

  stepText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.textPrimary,
    textAlign: "center",
    letterSpacing: 0.1,
    minHeight: 22,
    paddingHorizontal: 12,
  },
  progressTrack: {
    width: SW * 0.72,
    maxWidth: 300,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.separator,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
    overflow: "hidden",
  },
  footerHint: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    paddingHorizontal: 24,
  },
});
