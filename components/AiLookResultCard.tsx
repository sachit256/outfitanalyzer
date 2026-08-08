import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Alert,
  Animated,
  Pressable,
  Dimensions,
} from "react-native";
import { Download, RotateCcw, Layers, Camera } from "lucide-react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";
import { ensureSaveToGalleryPermission } from "@/lib/mediaPermissions";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

type Props = {
  beforeUri: string;
  afterUri: string;
  onRegenerate?: () => void;
  onOpen3d?: () => void;
  regenerating?: boolean;
  hint3d?: string;
};

const ND = Platform.OS !== "web";

// Cap the hero so the Save / Regenerate row stays visible above the bottom
// safe-area without scroll on every phone.
//
// Layout above hero on Studio screens: header (~90) + family toggle (~62) +
// swatch row (~64) + before/after toggle in this card (~62) = ~280, plus
// safe-area top (~47) and 16 of scroll padding ⇒ ~340 of overhead.
// Layout below hero: actions row (~50) + bottom padding (~24) + safe-area
// bottom (~34) ⇒ ~108. Total non-hero ~450 — so hero must be ≤ SCREEN_H − 450
// to avoid scrolling.
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");
const SCREEN_HPAD = 32; // matches studio screens' 16px horizontal padding
const HERO_AVAILABLE_W = SCREEN_W - SCREEN_HPAD;
const HERO_FIT_H = SCREEN_H - 450;
const HERO_MAX_H = Math.max(220, Math.min(400, HERO_FIT_H));
const HERO_H = Math.min((HERO_AVAILABLE_W * 4) / 3, HERO_MAX_H);
const HERO_W = (HERO_H * 3) / 4;

/**
 * Single-hero result card with a Before/After segmented toggle.
 *
 * The previous design rendered the generated result twice (large hero + an
 * "After" thumbnail in a Before/After row) — that duplication is gone. Users
 * still compare the original to the result by tapping the segmented control,
 * which crossfades the hero image.
 */
export default function AiLookResultCard({
  beforeUri,
  afterUri,
  onRegenerate,
  onOpen3d,
  regenerating = false,
  hint3d = "Tap for 3D view",
}: Props) {
  const st = useThemedStyles(createstStyles);
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [showAfter, setShowAfter] = useState(true);
  const fade = useRef(new Animated.Value(1)).current;

  // Whenever a fresh result lands, jump back to the After view automatically.
  useEffect(() => {
    setShowAfter(true);
  }, [afterUri]);

  const switchTo = (nextShowAfter: boolean) => {
    if (nextShowAfter === showAfter) return;
    Animated.sequence([
      Animated.timing(fade, { toValue: 0.35, duration: 120, useNativeDriver: ND }),
      Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: ND }),
    ]).start();
    setShowAfter(nextShowAfter);
  };

  const saveToGallery = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (Platform.OS === "web") {
        const a = document.createElement("a");
        a.href = afterUri;
        a.download = `stylesense-look-${Date.now()}.jpg`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }
      if (!(await ensureSaveToGalleryPermission())) return;

      const match = afterUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.*)$/);
      let fileUri: string;
      let cleanup = false;
      if (match) {
        const ext = match[1].includes("png") ? "png" : "jpg";
        fileUri = `${FileSystem.cacheDirectory}look-${Date.now()}.${ext}`;
        await FileSystem.writeAsStringAsync(fileUri, match[2], {
          encoding: FileSystem.EncodingType.Base64,
        });
        cleanup = true;
      } else if (afterUri.startsWith("http")) {
        fileUri = `${FileSystem.cacheDirectory}look-${Date.now()}.jpg`;
        const { uri } = await FileSystem.downloadAsync(afterUri, fileUri);
        fileUri = uri;
        cleanup = true;
      } else {
        fileUri = afterUri;
      }

      await MediaLibrary.saveToLibraryAsync(fileUri);
      Alert.alert("Saved", "Image saved to your photo library.");
      if (cleanup) {
        FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
      }
    } catch (e) {
      Alert.alert("Save failed", e instanceof Error ? e.message : "Could not save image.");
    } finally {
      setSaving(false);
    }
  };

  const heroUri = showAfter ? afterUri : beforeUri;
  const heroTappable = showAfter && !!onOpen3d;

  return (
    <View style={st.wrap}>
      {/* Segmented Before / After toggle */}
      <View style={st.toggleRow}>
        <Pressable
          style={[st.toggleSeg, !showAfter && st.toggleSegActive]}
          onPress={() => switchTo(false)}
          accessibilityLabel="Show original reference photo"
          accessibilityRole="button"
        >
          <Camera
            size={12}
            color={!showAfter ? colors.bg : colors.textSecondary}
            strokeWidth={2.2}
          />
          <Text style={[st.toggleTxt, !showAfter && st.toggleTxtActive]}>
            Before
          </Text>
        </Pressable>
        <Pressable
          style={[st.toggleSeg, showAfter && st.toggleSegActive]}
          onPress={() => switchTo(true)}
          accessibilityLabel="Show generated AI look"
          accessibilityRole="button"
        >
          <Layers
            size={12}
            color={showAfter ? colors.bg : colors.primary}
            strokeWidth={2.2}
          />
          <Text style={[st.toggleTxt, showAfter && st.toggleTxtActive]}>
            After
          </Text>
        </Pressable>
      </View>

      {/* Hero — tappable for 3D only when showing the After */}
      <TouchableOpacity
        activeOpacity={heroTappable ? 0.92 : 1}
        onPress={heroTappable ? onOpen3d : undefined}
        disabled={!heroTappable}
        style={st.heroWrap}
      >
        <Animated.View style={[st.heroAnim, { opacity: fade }]}>
          <Image source={{ uri: heroUri }} style={st.heroImg} resizeMode="cover" />
        </Animated.View>

        {regenerating ? (
          <View style={st.heroPending}>
            <ActivityIndicator color={colors.primary} size="large" />
          </View>
        ) : null}

        <View style={st.heroBadge} pointerEvents="none">
          {showAfter ? (
            <Layers size={10} color={colors.primary} strokeWidth={2.4} />
          ) : (
            <Camera size={10} color={colors.textSecondary} strokeWidth={2.4} />
          )}
          <Text style={st.heroBadgeTxt}>
            {showAfter ? "AI RESULT" : "ORIGINAL"}
          </Text>
        </View>

        {heroTappable ? (
          <View style={st.heroHint} pointerEvents="none">
            <Layers size={11} color={colors.primary} strokeWidth={2} />
            <Text style={st.heroHintTxt}>{hint3d}</Text>
          </View>
        ) : null}
      </TouchableOpacity>

      {/* Actions */}
      <View style={st.actions}>
        <TouchableOpacity
          style={[st.saveBtn, saving && st.btnOff]}
          onPress={saveToGallery}
          disabled={saving}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.bg} />
          ) : (
            <>
              <Download size={14} color={colors.bg} strokeWidth={2.4} />
              <Text style={st.saveBtnTxt}>Save</Text>
            </>
          )}
        </TouchableOpacity>
        {onRegenerate ? (
          <TouchableOpacity style={st.secondaryBtn} onPress={onRegenerate} activeOpacity={0.85}>
            <RotateCcw size={14} color={colors.textSecondary} strokeWidth={2} />
            <Text style={st.secondaryBtnTxt}>Regenerate</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

function createstStyles(colors: AppColors) {
  return StyleSheet.create({
  wrap: { gap: 12 },

  // Segmented toggle
  toggleRow: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignSelf: "center",
  },
  toggleSeg: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 9,
    minWidth: 96,
    justifyContent: "center",
  },
  toggleSegActive: {
    backgroundColor: colors.primary,
  },
  toggleTxt: {
    fontSize: 12,
    fontWeight: "700" as const,
    color: colors.textSecondary,
    letterSpacing: 0.2,
  },
  toggleTxtActive: {
    color: colors.bg,
  },

  // Hero image — fixed 3:4 portrait (matches API output) sized so the action
  // row stays visible above the safe-area on every phone without scrolling.
  heroWrap: {
    width: HERO_W,
    height: HERO_H,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: colors.imagePlaceholder,
    borderWidth: 1,
    borderColor: colors.primary + "44",
    position: "relative",
    alignSelf: "center",
  },
  heroAnim: { width: "100%", height: "100%" },
  heroImg: { width: "100%", height: "100%" },
  heroPending: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  heroBadge: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: "rgba(0,0,0,0.62)",
  },
  heroBadgeTxt: {
    fontSize: 10,
    fontWeight: "800" as const,
    color: colors.textPrimary,
    letterSpacing: 1,
  },
  heroHint: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    backgroundColor: "rgba(0,0,0,0.72)",
  },
  heroHintTxt: { fontSize: 11, fontWeight: "700" as const, color: colors.textPrimary },

  // Actions
  actions: { flexDirection: "row", gap: 10, justifyContent: "center" },
  saveBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    maxWidth: 200,
  },
  saveBtnTxt: { fontSize: 14, fontWeight: "800" as const, color: colors.bg },
  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.bg,
    maxWidth: 200,
  },
  secondaryBtnTxt: { fontSize: 13, fontWeight: "700" as const, color: colors.textSecondary },
  btnOff: { opacity: 0.6 },
});
}