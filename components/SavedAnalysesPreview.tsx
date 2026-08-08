import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { History, ImageOff } from "lucide-react-native";
import type { SavedAnalysisRecord } from "@/supabase";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const PREVIEW_LIMIT = 6;
export const THUMB_W = 108;
export const THUMB_H = 136;

type Props = {
  items: SavedAnalysisRecord[];
  loading: boolean;
  onSelect: (item: SavedAnalysisRecord) => void;
  onViewAll?: () => void;
};

export function SavedAnalysisThumb({
  item,
  onPress,
  width = THUMB_W,
  height = THUMB_H,
}: {
  item: SavedAnalysisRecord;
  onPress: () => void;
  width?: number;
  height?: number;
}) {
  const s = useThemedStyles(createsStyles);
  return (
    <TouchableOpacity
      style={[s.thumb, { width, height }]}
      onPress={onPress}
      activeOpacity={0.88}
    >
      <Image source={{ uri: item.image_url }} style={s.thumbImg} resizeMode="cover" />
      <LinearGradient
        colors={["transparent", "rgba(8,8,8,0.55)", "rgba(8,8,8,0.92)"]}
        style={s.thumbOverlay}
      >
        <Text style={s.thumbScore}>{item.overall_rating ?? "—"}/10</Text>
        <Text style={s.thumbCat} numberOfLines={1}>
          {item.style_category ?? "Outfit"}
        </Text>
      </LinearGradient>
    </TouchableOpacity>
  );
}

export default function SavedAnalysesPreview({
  items,
  loading,
  onSelect,
  onViewAll,
}: Props) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const preview = items.slice(0, PREVIEW_LIMIT);
  const hasMore = items.length > PREVIEW_LIMIT;

  return (
    <View style={s.wrap}>
      <View style={s.headerRow}>
        <Text style={s.sectionLabel}>SAVED ANALYSES</Text>
        {items.length > 0 ? (
          <View style={s.headerRight}>
            <View style={s.countPill}>
              <History size={11} color={colors.primary} strokeWidth={2} />
              <Text style={s.countTxt}>{items.length}</Text>
            </View>
            {onViewAll ? (
              <TouchableOpacity onPress={onViewAll} hitSlop={8} activeOpacity={0.7}>
                <Text style={s.viewAllTxt}>
                  View all{hasMore ? ` (${items.length})` : ""} →
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </View>

      {loading ? (
        <View style={s.stateBox}>
          <ActivityIndicator color={colors.primary} />
          <Text style={s.stateSub}>Loading your library…</Text>
        </View>
      ) : items.length === 0 ? (
        <View style={s.stateBox}>
          <ImageOff size={22} color={colors.primary} strokeWidth={1.5} />
          <Text style={s.stateTitle}>No saved analyses yet</Text>
          <Text style={s.stateSub}>
            Analyze an outfit on the home tab — it will appear here automatically.
          </Text>
        </View>
      ) : (
        <>
          <Text style={s.hint} numberOfLines={1}>
            Tap to reopen past reports without using AI credits again.
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.carousel}
            style={s.carouselScroll}
          >
            {preview.map((item) => (
              <SavedAnalysisThumb key={item.id} item={item} onPress={() => onSelect(item)} />
            ))}
          </ScrollView>
        </>
      )}
    </View>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  wrap: { gap: 0 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 8,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 1,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "800" as const,
    color: colors.textMuted,
    letterSpacing: 2,
    flex: 1,
  },
  countPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.primary + "16",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primary + "35",
  },
  countTxt: { fontSize: 11, fontWeight: "800" as const, color: colors.primary },
  viewAllTxt: {
    fontSize: 12,
    fontWeight: "700" as const,
    color: colors.primary,
  },
  hint: {
    fontSize: 12,
    color: colors.textMuted,
    marginBottom: 10,
  },
  carouselScroll: {
    height: THUMB_H,
    flexGrow: 0,
  },
  carousel: {
    gap: 10,
    paddingRight: 4,
  },
  stateBox: {
    alignItems: "center",
    paddingVertical: 24,
    paddingHorizontal: 20,
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    minHeight: 120,
    justifyContent: "center",
  },
  stateTitle: { fontSize: 15, fontWeight: "700" as const, color: colors.textPrimary },
  stateSub: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 18,
  },
  thumb: {
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: colors.tabBar,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  thumbImg: { width: "100%", height: "100%" },
  thumbOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 8,
    paddingTop: 18,
    paddingBottom: 6,
  },
  thumbScore: { fontSize: 12, fontWeight: "800" as const, color: colors.primaryLight },
  thumbCat: {
    fontSize: 9,
    fontWeight: "700" as const,
    color: colors.onImageOverlay,
    marginTop: 1,
  },
});
}