import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, router } from "expo-router";
import { ImageOff, Sparkles } from "lucide-react-native";
import ScreenHeader from "@/components/ScreenHeader";
import SavedAnalysisViewerModal from "@/components/SavedAnalysisViewerModal";
import { SavedAnalysisThumb } from "@/components/SavedAnalysesPreview";
import { listSavedAnalyses, type SavedAnalysisRecord } from "@/supabase";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const { width: SW } = Dimensions.get("window");
const H_PAD = 16;
const GAP = 10;
const COL_W = (SW - H_PAD * 2 - GAP) / 2;
const COL_H = Math.round(COL_W * (136 / 108));

export default function SavedAnalysesScreen() {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const [items, setItems] = useState<SavedAnalysisRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<SavedAnalysisRecord | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await listSavedAnalyses();
      setItems(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const openResults = (item: SavedAnalysisRecord) => {
    setSelected(null);
    router.push({
      pathname: "/results" as any,
      params: {
        imageUri: item.image_url,
        imageBase64: item.image_url,
        analysis: JSON.stringify(item.analysis_json),
      },
    } as any);
  };

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      <ScreenHeader
        kicker="LIBRARY"
        title="Saved Analyses"
        subtitle={
          loading && items.length === 0
            ? "Loading…"
            : `${items.length} outfit report${items.length === 1 ? "" : "s"} saved`
        }
        dense
      />

      {loading && items.length === 0 ? (
        <View style={s.center}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={s.loadingTxt}>Loading your library…</Text>
        </View>
      ) : items.length === 0 ? (
        <View style={s.center}>
          <ImageOff size={28} color={colors.primary} strokeWidth={1.5} />
          <Text style={s.emptyTitle}>No saved analyses yet</Text>
          <Text style={s.emptySub}>
            Analyze an outfit on the home tab — it will appear here automatically.
          </Text>
          <TouchableOpacity
            style={s.ctaBtn}
            onPress={() => router.push("/(tabs)" as never)}
            activeOpacity={0.85}
          >
            <Sparkles size={16} color={colors.bg} strokeWidth={2} />
            <Text style={s.ctaTxt}>Analyze an Outfit</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={s.row}
          contentContainerStyle={s.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => (
            <View style={s.cell}>
              <SavedAnalysisThumb
                item={item}
                width={COL_W}
                height={COL_H}
                onPress={() => setSelected(item)}
              />
            </View>
          )}
        />
      )}

      <SavedAnalysisViewerModal
        item={selected}
        onClose={() => setSelected(null)}
        onViewResults={openResults}
        onDeleted={(id) => {
          setItems((prev) => prev.filter((x) => x.id !== id));
          setSelected(null);
        }}
      />
    </SafeAreaView>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  listContent: {
    paddingHorizontal: H_PAD,
    paddingTop: 8,
    paddingBottom: 40,
  },
  row: { gap: GAP, marginBottom: GAP },
  cell: { width: COL_W },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 10,
  },
  loadingTxt: { fontSize: 13, color: colors.textMuted, marginTop: 8 },
  emptyTitle: { fontSize: 17, fontWeight: "800" as const, color: colors.textPrimary },
  emptySub: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
  ctaBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  ctaTxt: { fontSize: 14, fontWeight: "800" as const, color: colors.bg },
});
}