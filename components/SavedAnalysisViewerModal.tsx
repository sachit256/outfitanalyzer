import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Image,
  Platform,
  Alert,
  ActivityIndicator,
  Dimensions,
  StatusBar,
  Animated,
  Pressable,
} from "react-native";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { X, Download, Trash2, FileText, Star } from "lucide-react-native";
import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system/legacy";
import {
  deleteSavedAnalysis,
  refreshSavedAnalysisUrl,
  type SavedAnalysisRecord,
} from "@/supabase";
import { ensureSaveToGalleryPermission } from "@/lib/mediaPermissions";
import { stripRorkWatermark } from "@/lib/rorkWatermark";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { ThemedStatusBarOverride } from "@/components/ThemedStatusBar";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const { width: SW, height: SH } = Dimensions.get("window");
const ND = Platform.OS !== "web";

function fallbackTopInset(): number {
  if (Platform.OS === "android") {
    return StatusBar.currentHeight ?? 24;
  }
  return 47;
}

type Props = {
  item: SavedAnalysisRecord | null;
  onClose: () => void;
  onViewResults: (item: SavedAnalysisRecord) => void;
  onDeleted: (id: string) => void;
};

function SavedAnalysisViewerBody({
  item,
  onClose,
  onViewResults,
  onDeleted,
}: {
  item: SavedAnalysisRecord;
  onClose: () => void;
  onViewResults: (item: SavedAnalysisRecord) => void;
  onDeleted: (id: string) => void;
}) {
  const st = useThemedStyles(createstStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [deleting, setDeleting] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [photoAspect, setPhotoAspect] = React.useState(3 / 4);
  const [displayUri, setDisplayUri] = React.useState(item.image_url);
  const fadeIn = useRef(new Animated.Value(0)).current;
  const sheetY = useRef(new Animated.Value(40)).current;

  const topPad = (insets.top > 0 ? insets.top : fallbackTopInset()) + 8;
  const bottomPad = Math.max(insets.bottom, Platform.OS === "android" ? 16 : 12);

  const dateLabel = new Date(item.created_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const score = item.overall_rating != null ? `${item.overall_rating}/10` : null;
  const category = item.style_category ?? "Outfit";

  useEffect(() => {
    let cancelled = false;
    setDisplayUri(item.image_url);
    if (!item.image_url) return;
    void (async () => {
      const clean = await stripRorkWatermark(item.image_url);
      if (!cancelled && clean) setDisplayUri(clean);
    })();
    return () => {
      cancelled = true;
    };
  }, [item.id, item.image_url]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeIn, { toValue: 1, duration: 380, useNativeDriver: ND }),
      Animated.spring(sheetY, {
        toValue: 0,
        friction: 9,
        tension: 70,
        useNativeDriver: ND,
      }),
    ]).start();
  }, [fadeIn, sheetY]);

  const handleDownload = async () => {
    if (!item.image_url && !item.storage_path) return;
    setSaving(true);
    try {
      let imageUrl = item.image_url;

      if (Platform.OS === "web") {
        if (!imageUrl && item.storage_path) {
          imageUrl = (await refreshSavedAnalysisUrl(item.storage_path)) ?? "";
        }
        if (!imageUrl) throw new Error("No image URL");
        const clean = await stripRorkWatermark(imageUrl);
        const link = document.createElement("a");
        link.href = clean;
        link.download = `outfit_${item.id.slice(0, 8)}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        Alert.alert("Saved", "Download started.");
        return;
      }

      if (!(await ensureSaveToGalleryPermission())) return;

      const cacheDir = FileSystem.cacheDirectory;
      if (!cacheDir) throw new Error("Cache directory unavailable");

      const dest = `${cacheDir}outfit_${item.id}_${Date.now()}.jpg`;

      const downloadToCache = async (url: string) => {
        const result = await FileSystem.downloadAsync(url, dest);
        if (result.status < 200 || result.status >= 300) {
          throw new Error(`Download failed (${result.status})`);
        }
        return result.uri;
      };

      let localUri: string;
      try {
        if (!imageUrl) throw new Error("Missing URL");
        localUri = await downloadToCache(imageUrl);
      } catch (firstErr) {
        if (!item.storage_path) throw firstErr;
        const fresh = await refreshSavedAnalysisUrl(item.storage_path);
        if (!fresh) throw firstErr;
        localUri = await downloadToCache(fresh);
      }

      localUri = await stripRorkWatermark(localUri);
      await MediaLibrary.saveToLibraryAsync(localUri);
      Alert.alert("Saved", "Photo saved to your gallery.");
      FileSystem.deleteAsync(localUri, { idempotent: true }).catch(() => {});
    } catch (e) {
      if (__DEV__) console.warn("[SavedAnalysis] download:", e);
      Alert.alert(
        "Error",
        e instanceof Error ? e.message : "Could not save the image.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      "Delete saved analysis?",
      "This removes the photo and saved report from your account. You cannot undo this.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            const ok = await deleteSavedAnalysis(item.id, item.storage_path);
            setDeleting(false);
            if (ok) {
              onDeleted(item.id);
              onClose();
            } else {
              Alert.alert("Error", "Could not delete. Try again.");
            }
          },
        },
      ],
    );
  };

  return (
    <View style={st.root}>
      <ThemedStatusBarOverride />

      {/* Soft blur backdrop + full subject (contain) so cover never crops the person away */}
      <Animated.View style={[st.hero, { opacity: fadeIn }]}>
        <Image
          source={{ uri: displayUri }}
          style={[st.heroImg, st.heroBlur]}
          resizeMode="cover"
          blurRadius={Platform.OS === "ios" ? 28 : 12}
        />
        <View style={st.heroDim} />
        <View style={[st.photoStage, { paddingTop: topPad + 52, paddingBottom: 280 + bottomPad }]}>
          <View style={[st.photoFrame, { aspectRatio: photoAspect }]}>
            <Image
              source={{ uri: displayUri }}
              style={st.photoFill}
              resizeMode="cover"
              onLoad={(e) => {
                const src = e.nativeEvent.source as { width?: number; height?: number };
                const w = src?.width ?? 0;
                const h = src?.height ?? 0;
                if (w > 0 && h > 0) {
                  setPhotoAspect(Math.min(1.35, Math.max(0.55, w / h)));
                }
              }}
            />
            {/* Soft dissolve — edges melt into the dark stage */}
            <LinearGradient
              colors={["rgba(8,8,8,0.88)", "transparent"]}
              style={st.dissolveTop}
              pointerEvents="none"
            />
            <LinearGradient
              colors={["transparent", "rgba(8,8,8,0.92)"]}
              style={st.dissolveBottom}
              pointerEvents="none"
            />
            <LinearGradient
              colors={["rgba(8,8,8,0.75)", "transparent"]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={st.dissolveLeft}
              pointerEvents="none"
            />
            <LinearGradient
              colors={["transparent", "rgba(8,8,8,0.75)"]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={st.dissolveRight}
              pointerEvents="none"
            />
          </View>
        </View>
        <LinearGradient
          colors={["rgba(8,8,8,0.45)", "transparent", "transparent", "rgba(8,8,8,0.88)"]}
          locations={[0, 0.18, 0.5, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      </Animated.View>

      {/* Floating close */}
      <View style={[st.topChrome, { paddingTop: topPad }]} pointerEvents="box-none">
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [st.closeBtn, pressed && { opacity: 0.75 }]}
          hitSlop={10}
          accessibilityLabel="Close"
        >
          {Platform.OS === "ios" ? (
            <BlurView intensity={28} tint="dark" style={st.closeBlur}>
              <X size={18} color={colors.white} strokeWidth={2.4} />
            </BlurView>
          ) : (
            <View style={[st.closeBlur, st.closeFallback]}>
              <X size={18} color={colors.white} strokeWidth={2.4} />
            </View>
          )}
        </Pressable>

        {score ? (
          <View style={st.scorePill}>
            <Star size={12} color={colors.primary} strokeWidth={2.4} fill={colors.primary} />
            <Text style={st.scoreTxt}>{score}</Text>
          </View>
        ) : (
          <View style={{ width: 72 }} />
        )}
      </View>

      {/* Bottom sheet */}
      <Animated.View
        style={[
          st.sheet,
          { paddingBottom: bottomPad + 8, transform: [{ translateY: sheetY }] },
        ]}
      >
        <LinearGradient
          colors={["transparent", "rgba(8,8,8,0.82)", "rgba(8,8,8,0.94)", colors.bg]}
          locations={[0, 0.28, 0.58, 0.88]}
          style={st.sheetFade}
          pointerEvents="none"
        />

        <View style={st.sheetInfo}>
          <Text style={st.kicker}>SAVED ANALYSIS</Text>
          <Text style={st.title} numberOfLines={1} ellipsizeMode="tail">
            {category}
          </Text>
          <Text style={st.meta}>{dateLabel} · No credits used to reopen</Text>
        </View>

        <Pressable
          onPress={() => onViewResults(item)}
          style={({ pressed }) => [
            st.primaryWrap,
            pressed && { transform: [{ scale: 0.985 }], opacity: 0.92 },
          ]}
        >
          <LinearGradient
            colors={[colors.primaryLight, colors.primary, colors.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={st.primaryBtn}
          >
            <View style={st.primaryIcon}>
              <FileText size={16} color={colors.onPrimary} strokeWidth={2.4} />
            </View>
            <Text style={st.primaryBtnTxt}>Open full report</Text>
            <View style={st.primaryChevron}>
              <Text style={st.primaryChevronTxt}>→</Text>
            </View>
          </LinearGradient>
        </Pressable>

        <View style={st.toolRow}>
          <Pressable
            onPress={handleDownload}
            disabled={saving}
            style={({ pressed }) => [
              st.glassBtn,
              pressed && !saving && { opacity: 0.82, transform: [{ scale: 0.97 }] },
            ]}
          >
            {Platform.OS === "ios" ? (
              <BlurView intensity={36} tint="dark" style={st.glassInner}>
                {saving ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Download size={18} color={colors.primary} strokeWidth={2.2} />
                )}
                <Text style={st.glassLabel}>Save to photos</Text>
              </BlurView>
            ) : (
              <View style={[st.glassInner, st.glassFallback]}>
                {saving ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Download size={18} color={colors.primary} strokeWidth={2.2} />
                )}
                <Text style={st.glassLabel}>Save to photos</Text>
              </View>
            )}
          </Pressable>

          <Pressable
            onPress={handleDelete}
            disabled={deleting}
            style={({ pressed }) => [
              st.glassBtn,
              pressed && !deleting && { opacity: 0.82, transform: [{ scale: 0.97 }] },
            ]}
          >
            {Platform.OS === "ios" ? (
              <BlurView intensity={36} tint="dark" style={[st.glassInner, st.glassDanger]}>
                {deleting ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Trash2 size={18} color={colors.accent} strokeWidth={2.2} />
                )}
                <Text style={[st.glassLabel, st.glassDangerTxt]}>Delete</Text>
              </BlurView>
            ) : (
              <View style={[st.glassInner, st.glassFallback, st.glassDanger]}>
                {deleting ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Trash2 size={18} color={colors.accent} strokeWidth={2.2} />
                )}
                <Text style={[st.glassLabel, st.glassDangerTxt]}>Delete</Text>
              </View>
            )}
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

export default function SavedAnalysisViewerModal({
  item,
  onClose,
  onViewResults,
  onDeleted,
}: Props) {
  const st = useThemedStyles(createstStyles);
  const { colors } = useTheme();
  if (!item) return null;

  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaProvider>
        <SavedAnalysisViewerBody
          item={item}
          onClose={onClose}
          onViewResults={onViewResults}
          onDeleted={onDeleted}
        />
      </SafeAreaProvider>
    </Modal>
  );
}

function createstStyles(colors: AppColors) {
  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  hero: {
    ...StyleSheet.absoluteFillObject,
  },
  heroImg: {
    width: SW,
    height: SH,
  },
  heroBlur: {
    transform: [{ scale: 1.12 }],
  },
  heroDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(8,8,8,0.45)",
  },
  photoStage: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  photoFrame: {
    width: "100%",
    maxHeight: "100%",
    borderRadius: 32,
    overflow: "hidden",
  },
  photoFill: {
    width: "100%",
    height: "100%",
  },
  dissolveTop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 56,
  },
  dissolveBottom: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 64,
  },
  dissolveLeft: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: 40,
  },
  dissolveRight: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    width: 40,
  },
  topChrome: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  closeBtn: {
    borderRadius: 22,
    overflow: "hidden",
  },
  closeBlur: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.18)",
  },
  closeFallback: {
    backgroundColor: "rgba(24,24,24,0.72)",
  },
  scorePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(8,8,8,0.55)",
    borderWidth: 1,
    borderColor: colors.primary + "55",
  },
  scoreTxt: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 0.3,
  },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    paddingHorizontal: 22,
    paddingTop: 72,
    gap: 8,
  },
  sheetFade: {
    ...StyleSheet.absoluteFillObject,
  },
  sheetInfo: {
    gap: 4,
    marginBottom: 2,
  },
  kicker: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.primaryLight,
    letterSpacing: 1.6,
  },
  title: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.white,
    letterSpacing: -0.4,
    lineHeight: 30,
  },
  meta: {
    fontSize: 13,
    color: "rgba(255,255,255,0.78)",
    marginBottom: 10,
  },
  primaryWrap: {
    marginTop: 6,
    borderRadius: 18,
    overflow: "hidden",
    ...Platform.select({
      ios: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.35,
        shadowRadius: 16,
      },
      android: { elevation: 6 },
      default: {},
    }),
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 15,
    paddingHorizontal: 16,
    gap: 12,
  },
  primaryIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "rgba(8,8,8,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnTxt: {
    flex: 1,
    fontSize: 16,
    fontWeight: "800",
    color: colors.onPrimary,
    letterSpacing: -0.2,
  },
  primaryChevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(8,8,8,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryChevronTxt: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.onPrimary,
    marginTop: -1,
  },
  toolRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  glassBtn: {
    flex: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  glassInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.14)",
  },
  glassFallback: {
    backgroundColor: "rgba(24,24,24,0.82)",
  },
  glassDanger: {
    borderColor: colors.accent + "44",
  },
  glassLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primaryLight,
  },
  glassDangerTxt: {
    color: colors.accent,
  },
});
}