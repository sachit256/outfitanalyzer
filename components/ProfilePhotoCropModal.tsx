import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  ActivityIndicator,
  Dimensions,
  Platform,
  Animated,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import {
  GestureHandlerRootView,
  PanGestureHandler,
  State,
  type PanGestureHandlerGestureEvent,
  type PanGestureHandlerStateChangeEvent,
} from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, Minus, Plus, Sparkles, X } from "lucide-react-native";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { ThemedStatusBarOverride } from "@/components/ThemedStatusBar";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";
import {
  clampPan,
  cropProfilePhoto,
  defaultProfilePan,
  minCoverScale,
  normalizeImageOrientation,
  type ImageSize,
} from "@/lib/cropProfilePhoto";

type Props = {
  visible: boolean;
  imageUri: string;
  onCancel: () => void;
  onComplete: (croppedUri: string) => void;
};

const SW = Dimensions.get("window").width;
const CROP_SIZE = Math.min(SW - 56, 300);
const MIN_SCALE_FACTOR = 1;
const MAX_SCALE_FACTOR = 3;
const ND = Platform.OS !== "web";

function GlassCircle({
  children,
  onPress,
  disabled,
  size = 44,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  size?: number;
}) {
  const st = useThemedStyles(createstStyles);
  const inner = (
    <View style={[st.glassCircle, { width: size, height: size, borderRadius: size / 2 }]}>
      {Platform.OS === "ios" ? (
        <BlurView intensity={32} tint="dark" style={StyleSheet.absoluteFillObject} />
      ) : (
        <View style={[StyleSheet.absoluteFillObject, st.glassFallback]} />
      )}
      <View style={st.glassCircleContent}>{children}</View>
    </View>
  );

  if (!onPress) return inner;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        { opacity: disabled ? 0.45 : pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] },
      ]}
      hitSlop={8}
    >
      {inner}
    </Pressable>
  );
}

export default function ProfilePhotoCropModal({
  visible,
  imageUri,
  onCancel,
  onComplete,
}: Props) {
  const st = useThemedStyles(createstStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [sourceUri, setSourceUri] = useState(imageUri);
  const [imgSize, setImgSize] = useState<ImageSize | null>(null);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fadeIn = useRef(new Animated.Value(0)).current;

  const panRef = useRef(pan);
  const grantPanRef = useRef(pan);
  const scaleRef = useRef(scale);
  const imgSizeRef = useRef(imgSize);
  const sourceUriRef = useRef(sourceUri);
  panRef.current = pan;
  scaleRef.current = scale;
  imgSizeRef.current = imgSize;
  sourceUriRef.current = sourceUri;

  const applyPan = useCallback((x: number, y: number) => {
    const size = imgSizeRef.current;
    if (!size) return;
    const clamped = clampPan(x, y, size.width, size.height, scaleRef.current, CROP_SIZE);
    const next = { x: clamped.panX, y: clamped.panY };
    panRef.current = next;
    setPan(next);
  }, []);

  const resetTransform = useCallback((size: ImageSize) => {
    const base = minCoverScale(size.width, size.height, CROP_SIZE);
    const nextScale = base * MIN_SCALE_FACTOR;
    const nextPan = defaultProfilePan(size.width, size.height, nextScale, CROP_SIZE);
    scaleRef.current = nextScale;
    panRef.current = { x: nextPan.panX, y: nextPan.panY };
    setScale(nextScale);
    setPan({ x: nextPan.panX, y: nextPan.panY });
  }, []);

  useEffect(() => {
    if (!visible) {
      fadeIn.setValue(0);
      return;
    }
    Animated.timing(fadeIn, { toValue: 1, duration: 320, useNativeDriver: ND }).start();
  }, [visible, fadeIn]);

  useEffect(() => {
    if (!visible || !imageUri) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setImgSize(null);
    setSourceUri(imageUri);

    normalizeImageOrientation(imageUri)
      .then((normalized) => {
        if (cancelled) return;
        setSourceUri(normalized.uri);
        const size = { width: normalized.width, height: normalized.height };
        setImgSize(size);
        resetTransform(size);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load this image. Try another photo.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [visible, imageUri, resetTransform]);

  const onPanGesture = useCallback(
    (e: PanGestureHandlerGestureEvent) => {
      if (e.nativeEvent.state !== State.ACTIVE) return;
      const start = grantPanRef.current;
      applyPan(start.x + e.nativeEvent.translationX, start.y + e.nativeEvent.translationY);
    },
    [applyPan],
  );

  const onPanStateChange = useCallback(
    (e: PanGestureHandlerStateChangeEvent) => {
      const { state, translationX, translationY } = e.nativeEvent;
      if (state === State.BEGAN) {
        grantPanRef.current = { ...panRef.current };
      }
      if (state === State.END || state === State.CANCELLED) {
        const start = grantPanRef.current;
        applyPan(start.x + translationX, start.y + translationY);
      }
    },
    [applyPan],
  );

  const adjustZoom = useCallback((direction: "in" | "out") => {
    const size = imgSizeRef.current;
    if (!size) return;
    const base = minCoverScale(size.width, size.height, CROP_SIZE);
    const factor = direction === "in" ? 1.12 : 1 / 1.12;
    const nextScale = Math.min(
      base * MAX_SCALE_FACTOR,
      Math.max(base * MIN_SCALE_FACTOR, scaleRef.current * factor),
    );
    const clamped = clampPan(
      panRef.current.x,
      panRef.current.y,
      size.width,
      size.height,
      nextScale,
      CROP_SIZE,
    );
    scaleRef.current = nextScale;
    panRef.current = { x: clamped.panX, y: clamped.panY };
    setScale(nextScale);
    setPan({ x: clamped.panX, y: clamped.panY });
  }, []);

  const handleUsePhoto = async () => {
    if (!imgSizeRef.current || saving) return;
    setSaving(true);
    setError(null);
    try {
      const size = imgSizeRef.current;
      const croppedUri = await cropProfilePhoto(sourceUriRef.current, {
        imageWidth: size.width,
        imageHeight: size.height,
        scale: scaleRef.current,
        panX: panRef.current.x,
        panY: panRef.current.y,
        cropSize: CROP_SIZE,
      });
      onComplete(croppedUri);
    } catch {
      setError("Could not crop this photo. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const displayW = imgSize ? imgSize.width * scale : 0;
  const displayH = imgSize ? imgSize.height * scale : 0;
  const zoomFactor = imgSize
    ? scale / Math.max(0.0001, minCoverScale(imgSize.width, imgSize.height, CROP_SIZE))
    : 1;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <ThemedStatusBarOverride />
      <GestureHandlerRootView style={st.flex}>
        <View style={st.root}>
          {/* Soft atmosphere */}
          <View style={st.orbGold} pointerEvents="none" />
          <View style={st.orbWarm} pointerEvents="none" />
          <LinearGradient
            colors={["rgba(8,8,8,0.2)", colors.bg, colors.bg]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          <Animated.View
            style={[
              st.content,
              {
                opacity: fadeIn,
                paddingTop: insets.top + 10,
                paddingBottom: Math.max(insets.bottom, 12) + 8,
              },
            ]}
          >
            {/* Header */}
            <View style={st.header}>
              <GlassCircle onPress={onCancel} size={44}>
                <X size={18} color={colors.white} strokeWidth={2.4} />
              </GlassCircle>
              <View style={st.headerCenter}>
                <Text style={st.kicker}>PROFILE PHOTO</Text>
                <Text style={st.title}>Frame your face</Text>
              </View>
              <View style={{ width: 44 }} />
            </View>

            <Text style={st.hint}>
              Drag to center · pinch zoom with − / + · used for identity & AI try-ons
            </Text>

            {/* Crop stage */}
            <View style={st.cropArea}>
              <View style={st.cropGlow} pointerEvents="none" />

              {loading ? (
                <View style={st.loadingBox}>
                  <ActivityIndicator size="large" color={colors.primary} />
                  <Text style={st.loadingTxt}>Preparing photo…</Text>
                </View>
              ) : error && !imgSize ? (
                <Text style={st.errorText}>{error}</Text>
              ) : imgSize ? (
                <PanGestureHandler
                  onGestureEvent={onPanGesture}
                  onHandlerStateChange={onPanStateChange}
                  activeOffsetX={[-8, 8]}
                  activeOffsetY={[-8, 8]}
                >
                  <View style={[st.cropWindow, { width: CROP_SIZE, height: CROP_SIZE }]}>
                    <Image
                      source={{ uri: sourceUri }}
                      style={{
                        position: "absolute",
                        left: pan.x,
                        top: pan.y,
                        width: displayW,
                        height: displayH,
                      }}
                      contentFit="fill"
                      pointerEvents="none"
                    />
                    <View style={st.touchLayer} />

                    {/* Soft dissolve ring instead of hard border */}
                    <View style={st.cropRingSoft} pointerEvents="none" />
                    <View style={st.cropRingCore} pointerEvents="none" />
                  </View>
                </PanGestureHandler>
              ) : null}
            </View>

            {/* Zoom dock */}
            {!loading && imgSize ? (
              <View style={st.zoomDock}>
                {Platform.OS === "ios" ? (
                  <BlurView intensity={28} tint="dark" style={st.zoomDockInner}>
                    <GlassCircle onPress={() => adjustZoom("out")} size={40}>
                      <Minus size={18} color={colors.white} strokeWidth={2.2} />
                    </GlassCircle>
                    <View style={st.zoomMeta}>
                      <Text style={st.zoomLabel}>Zoom</Text>
                      <Text style={st.zoomValue}>{zoomFactor.toFixed(1)}×</Text>
                    </View>
                    <GlassCircle onPress={() => adjustZoom("in")} size={40}>
                      <Plus size={18} color={colors.white} strokeWidth={2.2} />
                    </GlassCircle>
                  </BlurView>
                ) : (
                  <View style={[st.zoomDockInner, st.glassFallback]}>
                    <GlassCircle onPress={() => adjustZoom("out")} size={40}>
                      <Minus size={18} color={colors.white} strokeWidth={2.2} />
                    </GlassCircle>
                    <View style={st.zoomMeta}>
                      <Text style={st.zoomLabel}>Zoom</Text>
                      <Text style={st.zoomValue}>{zoomFactor.toFixed(1)}×</Text>
                    </View>
                    <GlassCircle onPress={() => adjustZoom("in")} size={40}>
                      <Plus size={18} color={colors.white} strokeWidth={2.2} />
                    </GlassCircle>
                  </View>
                )}
              </View>
            ) : null}

            {error && imgSize ? (
              <Text style={st.errorText}>{error}</Text>
            ) : null}

            {/* Actions */}
            <View style={st.actions}>
              <Pressable
                onPress={onCancel}
                disabled={saving}
                style={({ pressed }) => [
                  st.cancelBtn,
                  pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
                ]}
              >
                {Platform.OS === "ios" ? (
                  <BlurView intensity={28} tint="dark" style={st.cancelInner}>
                    <Text style={st.cancelTxt}>Cancel</Text>
                  </BlurView>
                ) : (
                  <View style={[st.cancelInner, st.glassFallback]}>
                    <Text style={st.cancelTxt}>Cancel</Text>
                  </View>
                )}
              </Pressable>

              <Pressable
                onPress={handleUsePhoto}
                disabled={loading || saving || !imgSize}
                style={({ pressed }) => [
                  st.saveWrap,
                  (loading || saving || !imgSize) && { opacity: 0.5 },
                  pressed && !(loading || saving || !imgSize) && {
                    opacity: 0.92,
                    transform: [{ scale: 0.985 }],
                  },
                ]}
              >
                <LinearGradient
                  colors={[colors.primaryLight, colors.primary, colors.primaryDark]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={st.saveBtn}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color={colors.bg} />
                  ) : (
                    <>
                      <View style={st.saveIcon}>
                        <Check size={16} color={colors.bg} strokeWidth={2.6} />
                      </View>
                      <Text style={st.saveTxt}>Use photo</Text>
                      <Sparkles size={14} color={colors.bg} strokeWidth={2.2} />
                    </>
                  )}
                </LinearGradient>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function createstStyles(colors: AppColors) {
  return StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  orbGold: {
    position: "absolute",
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: colors.primary,
    opacity: 0.08,
    top: -80,
    alignSelf: "center",
  },
  orbWarm: {
    position: "absolute",
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: colors.primaryDark,
    opacity: 0.06,
    bottom: 120,
    right: -60,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  headerCenter: {
    alignItems: "center",
    gap: 2,
  },
  kicker: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 1.6,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.white,
    letterSpacing: -0.3,
  },
  hint: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 8,
    paddingHorizontal: 12,
  },
  cropArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cropGlow: {
    position: "absolute",
    width: CROP_SIZE + 48,
    height: CROP_SIZE + 48,
    borderRadius: (CROP_SIZE + 48) / 2,
    backgroundColor: colors.primary,
    opacity: 0.1,
  },
  loadingBox: {
    alignItems: "center",
    gap: 12,
  },
  loadingTxt: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: "600",
  },
  cropWindow: {
    overflow: "hidden",
    borderRadius: CROP_SIZE / 2,
    backgroundColor: colors.tabBar,
  },
  touchLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "transparent",
  },
  cropRingSoft: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: CROP_SIZE / 2,
    borderWidth: 10,
    borderColor: "rgba(8,8,8,0.55)",
  },
  cropRingCore: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: CROP_SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.primary + "99",
  },
  zoomDock: {
    alignSelf: "center",
    marginBottom: 16,
    borderRadius: 28,
    overflow: "hidden",
  },
  zoomDockInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.12)",
  },
  zoomMeta: {
    alignItems: "center",
    minWidth: 56,
  },
  zoomLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.textMuted,
  },
  zoomValue: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.primaryLight,
    marginTop: 1,
  },
  glassCircle: {
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.16)",
  },
  glassCircleContent: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  glassFallback: {
    backgroundColor: "rgba(24,24,24,0.82)",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  cancelInner: {
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.14)",
  },
  cancelTxt: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  saveWrap: {
    flex: 1.45,
    borderRadius: 16,
    overflow: "hidden",
    ...Platform.select({
      ios: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.32,
        shadowRadius: 14,
      },
      android: { elevation: 5 },
      default: {},
    }),
  },
  saveBtn: {
    height: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  saveIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: "rgba(8,8,8,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  saveTxt: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.bg,
    letterSpacing: -0.2,
  },
  errorText: {
    fontSize: 13,
    color: colors.accent,
    textAlign: "center",
    marginBottom: 10,
  },
});
}