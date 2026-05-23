import React, { useState } from "react";
import {
  View, Text, StyleSheet, Image, TouchableOpacity, ActivityIndicator, Platform, Alert,
} from "react-native";
import { Download, RotateCcw, Sparkles } from "lucide-react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";
import colors from "@/constants/colors";
import { ensureSaveToGalleryPermission } from "@/lib/mediaPermissions";

type Props = {
  beforeUri: string;
  afterUri: string;
  onRegenerate?: () => void;
  onOpen3d?: () => void;
  regenerating?: boolean;
  hint3d?: string;
};

export default function AiLookResultCard({
  beforeUri,
  afterUri,
  onRegenerate,
  onOpen3d,
  regenerating = false,
  hint3d = "Tap for 3D view",
}: Props) {
  const [saving, setSaving] = useState(false);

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

  return (
    <View style={st.wrap}>
      <TouchableOpacity
        activeOpacity={onOpen3d ? 0.92 : 1}
        onPress={onOpen3d}
        disabled={!onOpen3d}
        style={st.heroWrap}
      >
        <Image source={{ uri: afterUri }} style={st.heroImg} resizeMode="cover" />
        {regenerating ? (
          <View style={st.heroPending}>
            <ActivityIndicator color={colors.primary} size="large" />
          </View>
        ) : null}
        {onOpen3d ? (
          <View style={st.heroHint} pointerEvents="none">
            <Sparkles size={11} color={colors.primary} strokeWidth={2} />
            <Text style={st.heroHintTxt}>{hint3d}</Text>
          </View>
        ) : null}
      </TouchableOpacity>

      <View style={st.thumbRow}>
        <View style={st.thumbCol}>
          <Text style={st.thumbLabel}>Before</Text>
          <Image source={{ uri: beforeUri }} style={st.thumb} resizeMode="cover" />
        </View>
        <View style={st.thumbCol}>
          <Text style={[st.thumbLabel, { color: colors.primary }]}>After</Text>
          <Image source={{ uri: afterUri }} style={st.thumb} resizeMode="cover" />
        </View>
      </View>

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

const st = StyleSheet.create({
  wrap: { gap: 12 },
  heroWrap: {
    width: "100%",
    aspectRatio: 4 / 5,
    maxHeight: 420,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#0a0a0a",
    borderWidth: 1,
    borderColor: colors.primary + "44",
  },
  heroImg: { width: "100%", height: "100%" },
  heroPending: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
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
    paddingVertical: 8,
    backgroundColor: "rgba(0,0,0,0.72)",
  },
  heroHintTxt: { fontSize: 11, fontWeight: "700" as const, color: colors.textPrimary },
  thumbRow: { flexDirection: "row", gap: 10 },
  thumbCol: { flex: 1, gap: 6 },
  thumbLabel: { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1.2 },
  thumb: { width: "100%", aspectRatio: 1, borderRadius: 10, backgroundColor: colors.surface },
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
