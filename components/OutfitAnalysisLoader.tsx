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
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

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

/** Progress fraction at which each step becomes active — steps follow the bar, never a separate clock. */
const STEP_AT = [0, 0.2, 0.42, 0.65, 0.85];

const TRACK_W = Math.min(SW * 0.62, 260);

/** Detection markers that pop in as the scan "finds" features. */
const MARKERS: {
  top: string;
  side: "left" | "right";
  inset: string;
  label: string;
  value: string;
}[] = [
  { top: "13%", side: "left", inset: "14%", label: "SILHOUETTE", value: "LOCKED" },
  { top: "34%", side: "right", inset: "10%", label: "COLOR TONE", value: "SAMPLED" },
  { top: "55%", side: "left", inset: "9%", label: "FIT", value: "MATCH 96%" },
  { top: "74%", side: "right", inset: "12%", label: "TEXTURE", value: "MAPPED" },
];

type Props = {
  visible: boolean;
  imageUri: string | null;
};

/** Full-screen outfit analysis overlay — on-brand gold scan over the full photo. */
export default function OutfitAnalysisLoader({ visible, imageUri }: Props) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const [stepIdx, setStepIdx] = useState(0);
  const [pct, setPct] = useState(0);
  const [dots, setDots] = useState(1);

  const scanY      = useRef(new Animated.Value(0)).current;
  const shimmerX   = useRef(new Animated.Value(0)).current;
  const scanGlow   = useRef(new Animated.Value(0.5)).current;
  const bracket    = useRef(new Animated.Value(0)).current;
  const progress   = useRef(new Animated.Value(0)).current;
  const entryOp    = useRef(new Animated.Value(0)).current;
  const framePulse = useRef(new Animated.Value(1)).current;
  const orbDrift   = useRef(new Animated.Value(0)).current;
  const ringPulse  = useRef(new Animated.Value(0)).current;
  const markerAnims = useRef(MARKERS.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (!visible) return;

    setStepIdx(0);
    setPct(0);
    entryOp.setValue(0);
    scanY.setValue(0);
    progress.setValue(0);
    markerAnims.forEach((v) => v.setValue(0));

    const entry = Animated.timing(entryOp, {
      toValue: 1,
      duration: 380,
      useNativeDriver: ND,
    });

    // Sweep down then back up — a beam that snaps back to the top reads as fake.
    const scanLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanY, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.quad), useNativeDriver: ND }),
        Animated.timing(scanY, { toValue: 0, duration: 2400, easing: Easing.inOut(Easing.quad), useNativeDriver: ND }),
      ]),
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

    const ringLoop = Animated.loop(
      Animated.timing(ringPulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: ND }),
    );

    // Staged progress that never completes: brisk start, steady middle, then an
    // asymptotic crawl toward 99% so the bar keeps inching while the API finishes.
    const progAnim = Animated.sequence([
      Animated.timing(progress, { toValue: 0.35, duration: 3500, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      Animated.timing(progress, { toValue: 0.62, duration: 4500, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      Animated.timing(progress, { toValue: 0.85, duration: 6000, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      Animated.timing(progress, { toValue: 0.99, duration: 90000, easing: Easing.out(Easing.quad), useNativeDriver: false }),
    ]);

    // Highlight band sweeping the progress track — keeps visible motion even when
    // the fill width is barely changing during the final crawl.
    const shimmerLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerX, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: ND }),
        Animated.timing(shimmerX, { toValue: 0, duration: 0, useNativeDriver: ND }),
        Animated.delay(400),
      ]),
    );

    // Markers pop in one by one as the scan "detects" features.
    const markerStagger = Animated.stagger(
      2200,
      markerAnims.map((v) =>
        Animated.spring(v, { toValue: 1, friction: 6, tension: 60, useNativeDriver: ND }),
      ),
    );
    const markerDelay = setTimeout(() => markerStagger.start(), 1400);

    entry.start();
    scanLoop.start();
    glowLoop.start();
    bracketLoop.start();
    frameLoop.start();
    orbLoop.start();
    ringLoop.start();
    progAnim.start();
    shimmerLoop.start();

    // Percent and step both derive from the same progress value, so they can
    // never disagree or stall independently.
    const pctListener = progress.addListener(({ value }) => {
      const next = Math.min(99, Math.round(value * 100));
      setPct((prev) => (prev === next ? prev : next));
      let idx = 0;
      for (let i = 0; i < STEP_AT.length; i++) {
        if (value >= STEP_AT[i]) idx = i;
      }
      setStepIdx((prev) => (prev === idx ? prev : idx));
    });

    // Trailing ellipsis on the step text — a heartbeat during the long final step.
    const dotsTimer = setInterval(() => {
      setDots((d) => (d % 3) + 1);
    }, 500);

    return () => {
      entry.stop();
      scanLoop.stop();
      glowLoop.stop();
      bracketLoop.stop();
      frameLoop.stop();
      orbLoop.stop();
      ringLoop.stop();
      progAnim.stop();
      shimmerLoop.stop();
      markerStagger.stop();
      clearTimeout(markerDelay);
      progress.removeListener(pctListener);
      clearInterval(dotsTimer);
    };
  }, [visible, bracket, entryOp, framePulse, orbDrift, progress, ringPulse, scanGlow, scanY, shimmerX, markerAnims]);

  const scanTop = scanY.interpolate({ inputRange: [0, 1], outputRange: [0, FRAME_H] });
  const progWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "98%"] });
  const bracketOp = bracket.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  const orb1Y = orbDrift.interpolate({ inputRange: [0, 1], outputRange: [0, -18] });
  const orb2Y = orbDrift.interpolate({ inputRange: [0, 1], outputRange: [0, 14] });
  const ringScale = ringPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] });
  const ringOp = ringPulse.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.55, 0.15, 0] });
  const shimmerTx = shimmerX.interpolate({ inputRange: [0, 1], outputRange: [-50, TRACK_W + 10] });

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
              <Animated.View style={[s.liveDot, { opacity: scanGlow }]} />
              <Text style={s.liveTxt}>LIVE</Text>
            </View>
          </View>

          {/* Photo frame */}
          <Animated.View style={[s.frameWrap, { transform: [{ scale: framePulse }] }]}>
            <View style={s.frameInner}>
              {imageUri ? (
                <>
                  {/* Blurred cover fill behind the sharp photo so the frame never shows empty gutters */}
                  <Image
                    source={{ uri: imageUri }}
                    style={s.photoBackdrop}
                    resizeMode="cover"
                    blurRadius={Platform.OS === "ios" ? 26 : 16}
                  />
                  <Image source={{ uri: imageUri }} style={s.photo} resizeMode="contain" />
                </>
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

              {/* Analysis grid */}
              <View style={s.grid} pointerEvents="none">
                {["25%", "50%", "75%"].map((p) => (
                  <View key={`v${p}`} style={[s.gridLineV, { left: p as any }]} />
                ))}
                {["25%", "50%", "75%"].map((p) => (
                  <View key={`h${p}`} style={[s.gridLineH, { top: p as any }]} />
                ))}
              </View>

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

              {/* Detection markers */}
              {MARKERS.map((m, i) => {
                const anim = markerAnims[i];
                const chipOnLeft = m.side === "right";
                return (
                  <Animated.View
                    key={m.label}
                    pointerEvents="none"
                    style={[
                      s.marker,
                      { top: m.top as any, [m.side]: m.inset as any },
                      {
                        opacity: anim,
                        transform: [
                          { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
                        ],
                      },
                    ]}
                  >
                    {chipOnLeft && (
                      <View style={s.markerChip}>
                        <Text style={s.markerLabel}>{m.label}</Text>
                        <Text style={s.markerValue}>{m.value}</Text>
                      </View>
                    )}
                    <View style={s.markerDotWrap}>
                      <Animated.View
                        style={[s.markerRing, { opacity: ringOp, transform: [{ scale: ringScale }] }]}
                      />
                      <View style={s.markerDot} />
                    </View>
                    {!chipOnLeft && (
                      <View style={s.markerChip}>
                        <Text style={s.markerLabel}>{m.label}</Text>
                        <Text style={s.markerValue}>{m.value}</Text>
                      </View>
                    )}
                  </Animated.View>
                );
              })}
            </View>

            {/* Corner brackets */}
            <Animated.View style={[s.bracket, s.bracketTL, { opacity: bracketOp }]} pointerEvents="none" />
            <Animated.View style={[s.bracket, s.bracketTR, { opacity: bracketOp }]} pointerEvents="none" />
            <Animated.View style={[s.bracket, s.bracketBL, { opacity: bracketOp }]} pointerEvents="none" />
            <Animated.View style={[s.bracket, s.bracketBR, { opacity: bracketOp }]} pointerEvents="none" />
          </Animated.View>

          <View style={s.stepRow}>
            <Text style={s.stepCount}>{`${Math.min(stepIdx + 1, SCAN_STEPS.length)}/${SCAN_STEPS.length}`}</Text>
            <Text style={s.stepText}>
              {SCAN_STEPS[stepIdx]}
              <Text style={s.stepDots}>{".".repeat(dots)}</Text>
            </Text>
          </View>

          <View style={s.progressRow}>
            <View style={s.progressTrack}>
              <Animated.View style={[s.progressFill, { width: progWidth }]}>
                <LinearGradient
                  colors={[colors.primaryDark, colors.primary, colors.primaryLight]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>
              <Animated.View style={[s.progressShimmer, { transform: [{ translateX: shimmerTx }] }]}>
                <LinearGradient
                  colors={["transparent", "rgba(255,255,255,0.55)", "transparent"]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>
            </View>
            <Text style={s.progressPct}>{pct}%</Text>
          </View>

          <Text style={s.footerHint}>Reading every detail of your look</Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

const BRACKET = 22;
const BRACKET_W = 2;

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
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
    ...StyleSheet.absoluteFillObject,
  },
  photoBackdrop: {
    ...StyleSheet.absoluteFillObject,
    transform: [{ scale: 1.15 }],
    opacity: 0.85,
  },
  photoPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
  },

  edgeVignette: {
    ...StyleSheet.absoluteFillObject,
  },

  grid: {
    ...StyleSheet.absoluteFillObject,
  },
  gridLineV: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.primary + "20",
  },
  gridLineH: {
    position: "absolute",
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.primary + "20",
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

  marker: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  markerDotWrap: {
    width: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  markerDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  markerRing: {
    position: "absolute",
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  markerChip: {
    backgroundColor: "rgba(8,8,8,0.78)",
    borderWidth: 1,
    borderColor: colors.primary + "3A",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  markerLabel: {
    fontSize: 8,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 1.2,
  },
  markerValue: {
    fontSize: 9,
    fontWeight: "600",
    color: colors.textSecondary,
    marginTop: 1,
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

  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    minHeight: 22,
  },
  stepCount: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 1,
  },
  stepText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.textPrimary,
    textAlign: "center",
    letterSpacing: 0.1,
  },
  stepDots: {
    color: colors.primary,
  },

  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  progressTrack: {
    width: TRACK_W,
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
  progressShimmer: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 50,
  },
  progressPct: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.primary,
    fontVariant: ["tabular-nums"],
    minWidth: 34,
  },
  footerHint: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    paddingHorizontal: 24,
  },
});
}