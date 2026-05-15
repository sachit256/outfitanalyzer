import React from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Image,
  TouchableOpacity,
  Platform,
  Alert,
  ActivityIndicator,
  Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { X, Download, Trash2, Sparkles } from "lucide-react-native";
import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system";
import colors from "@/constants/colors";
import { deleteSavedAnalysis, type SavedAnalysisRecord } from "@/supabase";
import { ensureSaveToGalleryPermission } from "@/lib/mediaPermissions";

const { width: SW, height: SH } = Dimensions.get("window");

type Props = {
  item: SavedAnalysisRecord | null;
  onClose: () => void;
  onViewResults: (item: SavedAnalysisRecord) => void;
  onDeleted: (id: string) => void;
};

export default function SavedAnalysisViewerModal({
  item,
  onClose,
  onViewResults,
  onDeleted,
}: Props) {
  const [deleting, setDeleting] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  if (!item) return null;

  const dateLabel = new Date(item.created_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const handleDownload = async () => {
    if (!item.image_url) return;
    setSaving(true);
    try {
      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.href = item.image_url;
        link.download = `outfit_${item.id.slice(0, 8)}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        Alert.alert("Saved", "Download started.");
        return;
      }
      if (!(await ensureSaveToGalleryPermission())) return;
      const dest = `${FileSystem.cacheDirectory}outfit_${item.id}.jpg`;
      const { uri } = await FileSystem.downloadAsync(item.image_url, dest);
      await MediaLibrary.saveToLibraryAsync(uri);
      Alert.alert("Saved", "Photo saved to your gallery.");
    } catch {
      Alert.alert("Error", "Could not save the image.");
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
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={st.root} edges={["top", "bottom"]}>
        <View style={st.topBar}>
          <TouchableOpacity style={st.iconBtn} onPress={onClose} hitSlop={12}>
            <X size={20} color={colors.textPrimary} strokeWidth={2} />
          </TouchableOpacity>
          <View style={st.topCenter}>
            <Text style={st.topTitle}>{item.style_category ?? "Outfit"}</Text>
            <Text style={st.topSub}>{dateLabel} · {item.overall_rating ?? "—"}/10</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>

        <View style={st.imageWrap}>
          <Image source={{ uri: item.image_url }} style={st.image} resizeMode="contain" />
        </View>

        <View style={st.actions}>
          <TouchableOpacity
            style={st.primaryBtn}
            onPress={() => onViewResults(item)}
            activeOpacity={0.88}
          >
            <Sparkles size={18} color={colors.bg} strokeWidth={2} />
            <Text style={st.primaryBtnTxt}>View full report</Text>
          </TouchableOpacity>

          <View style={st.row}>
            <TouchableOpacity
              style={st.secondaryBtn}
              onPress={handleDownload}
              disabled={saving}
              activeOpacity={0.85}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <>
                  <Download size={16} color={colors.primary} strokeWidth={2} />
                  <Text style={st.secondaryBtnTxt}>Download</Text>
                </>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[st.secondaryBtn, st.dangerBtn]}
              onPress={handleDelete}
              disabled={deleting}
              activeOpacity={0.85}
            >
              {deleting ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <>
                  <Trash2 size={16} color={colors.accent} strokeWidth={2} />
                  <Text style={[st.secondaryBtnTxt, { color: colors.accent }]}>Delete</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  topCenter: { flex: 1, alignItems: "center" },
  topTitle: { fontSize: 16, fontWeight: "800", color: colors.textPrimary },
  topSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  imageWrap: {
    flex: 1,
    marginHorizontal: 12,
    marginVertical: 12,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#0a0a0a",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    minHeight: SH * 0.5,
  },
  image: { width: "100%", height: "100%" },
  actions: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 16,
  },
  primaryBtnTxt: { fontSize: 16, fontWeight: "800", color: colors.bg },
  row: { flexDirection: "row", gap: 10 },
  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  dangerBtn: { borderColor: colors.accent + "44", backgroundColor: colors.accent + "0C" },
  secondaryBtnTxt: { fontSize: 14, fontWeight: "700", color: colors.primary },
});
