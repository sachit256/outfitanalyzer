import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  ActivityIndicator,
  Dimensions,
} from "react-native";
import { Image } from "expo-image";
import {
  GestureHandlerRootView,
  PanGestureHandler,
  State,
  type PanGestureHandlerGestureEvent,
  type PanGestureHandlerStateChangeEvent,
} from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Minus, Plus, X } from "lucide-react-native";
import colors from "@/constants/colors";
import {
  clampPan,
  cropProfilePhoto,
  defaultProfilePan,
  getImageSize,
  minCoverScale,
  type ImageSize,
} from "@/lib/cropProfilePhoto";

type Props = {
  visible: boolean;
  imageUri: string;
  onCancel: () => void;
  onComplete: (croppedUri: string) => void;
};

const CROP_SIZE = Math.min(Dimensions.get("window").width - 48, 320);
const MIN_SCALE_FACTOR = 1;
const MAX_SCALE_FACTOR = 3;

export default function ProfilePhotoCropModal({
  visible,
  imageUri,
  onCancel,
  onComplete,
}: Props) {
  const insets = useSafeAreaInsets();
  const [imgSize, setImgSize] = useState<ImageSize | null>(null);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const panRef = useRef(pan);
  const grantPanRef = useRef(pan);
  const scaleRef = useRef(scale);
  const imgSizeRef = useRef(imgSize);
  panRef.current = pan;
  scaleRef.current = scale;
  imgSizeRef.current = imgSize;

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
    if (!visible || !imageUri) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setImgSize(null);

    getImageSize(imageUri)
      .then((size) => {
        if (cancelled) return;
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
    if (!imgSize || saving) return;
    setSaving(true);
    setError(null);
    try {
      const croppedUri = await cropProfilePhoto(imageUri, {
        imageWidth: imgSize.width,
        imageHeight: imgSize.height,
        scale,
        panX: pan.x,
        panY: pan.y,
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

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onCancel}
    >
      <GestureHandlerRootView style={styles.flex}>
        <View
          style={[
            styles.root,
            { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 },
          ]}
        >
          <View style={styles.header}>
            <Pressable onPress={onCancel} hitSlop={12} style={styles.iconBtn}>
              <X size={22} color={colors.textPrimary} strokeWidth={2} />
            </Pressable>
            <Text style={styles.title}>Crop Photo</Text>
            <View style={styles.iconBtn} />
          </View>

          <Text style={styles.hint}>Drag the photo to center your face in the circle</Text>

          <View style={styles.cropArea}>
            {loading ? (
              <ActivityIndicator size="large" color={colors.primary} />
            ) : error ? (
              <Text style={styles.errorText}>{error}</Text>
            ) : imgSize ? (
              <PanGestureHandler
                onGestureEvent={onPanGesture}
                onHandlerStateChange={onPanStateChange}
                activeOffsetX={[-8, 8]}
                activeOffsetY={[-8, 8]}
              >
                <View
                  style={[styles.cropWindow, { width: CROP_SIZE, height: CROP_SIZE }]}
                >
                  <Image
                    source={{ uri: imageUri }}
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
                  <View style={styles.touchLayer} />
                  <View style={styles.cropRing} pointerEvents="none" />
                </View>
              </PanGestureHandler>
            ) : null}
          </View>

          {!loading && imgSize ? (
            <View style={styles.zoomRow}>
              <Pressable style={styles.zoomBtn} onPress={() => adjustZoom("out")}>
                <Minus size={20} color={colors.textPrimary} strokeWidth={2} />
              </Pressable>
              <Text style={styles.zoomLabel}>Zoom</Text>
              <Pressable style={styles.zoomBtn} onPress={() => adjustZoom("in")}>
                <Plus size={20} color={colors.textPrimary} strokeWidth={2} />
              </Pressable>
            </View>
          ) : null}

          {error && !loading ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : null}

          <View style={styles.actions}>
            <Pressable style={styles.cancelBtn} onPress={onCancel} disabled={saving}>
              <Text style={styles.cancelTxt}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.saveBtn, (loading || saving || !imgSize) && styles.saveBtnDisabled]}
              onPress={handleUsePhoto}
              disabled={loading || saving || !imgSize}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.bg} />
              ) : (
                <Text style={styles.saveTxt}>Use Photo</Text>
              )}
            </Pressable>
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  hint: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    marginBottom: 20,
  },
  cropArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cropWindow: {
    overflow: "hidden",
    borderRadius: CROP_SIZE / 2,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.primary + "AA",
  },
  touchLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "transparent",
  },
  cropRing: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: CROP_SIZE / 2,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  zoomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
    marginVertical: 16,
  },
  zoomBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  zoomLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textSecondary,
    minWidth: 48,
    textAlign: "center",
  },
  actions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },
  cancelBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelTxt: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  saveBtn: {
    flex: 1.4,
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnDisabled: {
    opacity: 0.5,
  },
  saveTxt: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.bg,
  },
  errorText: {
    fontSize: 14,
    color: colors.accent,
    textAlign: "center",
    marginVertical: 8,
  },
});
