import React, { useEffect, useRef, useState } from "react";
import {
  View, Text, StyleSheet, Animated, Modal, Image, Dimensions, Platform, Easing,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Shirt, Link2 } from "lucide-react-native";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const ND = Platform.OS !== "web";
const { width: SW, height: SH } = Dimensions.get("window");
const FRAME_W = Math.min(SW * 0.72, 280);
const FRAME_H = Math.round((FRAME_W * 4) / 3);

const FINDING_STEPS = [
  "Reading that link…",
  "Looking for the outfit photo…",
] as const;

const DRESSING_STEPS = [
  "Reading the outfit's silhouette",
  "Matching colors & fabric",
  "Blending it with your photo",
  "Preserving your face & expression",
  "Finishing your look",
] as const;

type Props = {
  visible: boolean;
  /** The user's own reference photo — base layer. */
  personUri: string | null;
  /** The resolved outfit photo — null while still reading the pasted link. */
  outfitUri: string | null;
};

/**
 * Full-screen "outfit going onto you" transition. While waiting on the AI,
 * the outfit photo wipes down over the person's photo on a loop — an
 * intuitive stand-in for the real dressing that's happening server-side.
 */
export default function OutfitApplyTransition({ visible, personUri, outfitUri }: Props) {
  const st = useThemedStyles(createstStyles);
  const { colors } = useTheme();
  const [stepIdx, setStepIdx] = useState(0);
  const wipe = useRef(new Animated.Value(0)).current;
  const entryOp = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0.5)).current;
  const orbDrift = useRef(new Animated.Value(0)).current;

  const steps = outfitUri ? DRESSING_STEPS : FINDING_STEPS;

  useEffect(() => {
    if (!visible) return;
    setStepIdx(0);
    entryOp.setValue(0);
    const entry = Animated.timing(entryOp, { toValue: 1, duration: 380, useNativeDriver: ND });
    entry.start();

    const stepTimer = setInterval(() => {
      setStepIdx((i) => (i + 1) % steps.length);
    }, 2200);

    return () => {
      entry.stop();
      clearInterval(stepTimer);
    };
  }, [visible, steps.length, entryOp]);

  useEffect(() => {
    if (!visible || !outfitUri) return;
    wipe.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wipe, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
        Animated.delay(400),
        Animated.timing(wipe, { toValue: 0, duration: 750, easing: Easing.in(Easing.cubic), useNativeDriver: false }),
        Animated.delay(250),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, outfitUri, wipe]);

  useEffect(() => {
    if (!visible) return;
    // JS-driven (not ND): glow's opacity is combined with the JS-driven `top: wipeHeight`
    // on the same Animated.View, and RN can't mix native/JS drivers on one view.
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 750, useNativeDriver: false }),
        Animated.timing(glow, { toValue: 0.4, duration: 750, useNativeDriver: false }),
      ]),
    );
    const orbLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(orbDrift, { toValue: 1, duration: 5000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
        Animated.timing(orbDrift, { toValue: 0, duration: 5000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      ]),
    );
    glowLoop.start();
    orbLoop.start();
    return () => {
      glowLoop.stop();
      orbLoop.stop();
    };
  }, [visible, glow, orbDrift]);

  if (!visible) return null;

  const wipeHeight = wipe.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  const orb1Y = orbDrift.interpolate({ inputRange: [0, 1], outputRange: [0, -16] });

  return (
    <Modal transparent visible={visible} animationType="fade" statusBarTranslucent>
      <Animated.View style={[st.overlay, { opacity: entryOp }]}>
        <View style={st.bgBase} />
        <Animated.View style={[st.orb, st.orb1, { transform: [{ translateY: orb1Y }] }]} />
        <View style={[st.orb, st.orb2]} />

        <View style={st.centerCol}>
          <View style={st.badgeRow}>
            <Shirt size={13} color={colors.primary} strokeWidth={2} />
            <Text style={st.badgeTxt}>{outfitUri ? "STYLING YOU" : "READING YOUR LINK"}</Text>
          </View>

          <View style={st.frameWrap}>
            {personUri ? (
              <Image source={{ uri: personUri }} style={st.basePhoto} resizeMode="cover" />
            ) : (
              <View style={[st.basePhoto, st.photoPlaceholder]} />
            )}

            {outfitUri ? (
              <Animated.View style={[st.wipeClip, { height: wipeHeight }]} pointerEvents="none">
                <Image source={{ uri: outfitUri }} style={st.revealPhoto} resizeMode="cover" />
              </Animated.View>
            ) : (
              <View style={st.findingOverlay}>
                <Link2 size={28} color={colors.primary} strokeWidth={1.4} />
              </View>
            )}

            {outfitUri ? (
              <Animated.View style={[st.wipeLine, { top: wipeHeight, opacity: glow }]} pointerEvents="none">
                <LinearGradient
                  colors={["transparent", colors.primaryLight, "transparent"]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={st.wipeLineGrad}
                />
              </Animated.View>
            ) : null}

            <View style={st.frameBorder} pointerEvents="none" />
          </View>

          <Text style={st.stepText}>{steps[stepIdx]}</Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

function createstStyles(colors: AppColors) {
  return StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "center" },
  bgBase: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.bg },
  orb: { position: "absolute", borderRadius: 999 },
  orb1: { width: 300, height: 300, backgroundColor: colors.primary, opacity: 0.05, top: SH * 0.08, left: -100 },
  orb2: { width: 220, height: 220, backgroundColor: colors.accent, opacity: 0.035, bottom: SH * 0.12, right: -80 },

  centerCol: { alignItems: "center", gap: 18, paddingHorizontal: 20 },

  badgeRow: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: colors.cardBorder,
  },
  badgeTxt: { fontSize: 10, fontWeight: "800" as const, color: colors.textSecondary, letterSpacing: 2 },

  frameWrap: {
    width: FRAME_W, height: FRAME_H, borderRadius: 20, overflow: "hidden",
    backgroundColor: colors.surface, position: "relative",
  },
  basePhoto: { width: "100%", height: "100%" },
  photoPlaceholder: { backgroundColor: colors.card },
  findingOverlay: {
    ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(8,8,8,0.4)",
  },

  // Clipping window that grows/shrinks — the image inside stays fixed size so
  // it looks like the outfit is being progressively revealed, not stretched.
  wipeClip: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" },
  revealPhoto: { width: FRAME_W, height: FRAME_H },

  wipeLine: { position: "absolute", left: 0, right: 0, height: 3, marginTop: -1.5 },
  wipeLineGrad: { flex: 1, borderRadius: 2 },

  frameBorder: {
    ...StyleSheet.absoluteFillObject, borderRadius: 20, borderWidth: 1, borderColor: colors.primary + "44",
  },

  stepText: { fontSize: 14, fontWeight: "600" as const, color: colors.textPrimary, textAlign: "center", minHeight: 20 },
});
}