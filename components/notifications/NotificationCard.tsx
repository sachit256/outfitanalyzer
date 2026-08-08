import React from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Pressable,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { X, MessageCircle } from "lucide-react-native";
import type { SmartNotification } from "@/lib/notifications/types";
import { CATEGORY_META } from "@/lib/notifications/categories";
import CategoryIcon from "./CategoryIcon";
import PriorityBadge from "./PriorityBadge";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(diff / 3600000);
  const d = Math.floor(diff / 86400000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  if (d < 7) return `${d}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

export default function NotificationCard({
  item,
  isNew,
  onPress,
  onDismiss,
  onCtaPress,
}: {
  item: SmartNotification;
  isNew: boolean;
  onPress: () => void;
  onDismiss: () => void;
  onCtaPress: (cta: "primary" | "secondary") => void;
}) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const meta = CATEGORY_META[item.category];
  const gradient = item.hero_gradient?.colors ?? [meta.color + "44", colors.card];

  return (
    <Pressable
      style={[s.card, isNew && s.cardNew]}
      onPress={onPress}
    >
      {isNew && <View style={[s.newBar, { backgroundColor: meta.color }]} />}

      {item.image_url ? (
        <Image source={{ uri: item.image_url }} style={s.heroImage} contentFit="cover" />
      ) : (
        <LinearGradient colors={gradient as [string, string]} style={s.heroGradient}>
          <CategoryIcon category={item.category} size={28} />
        </LinearGradient>
      )}

      <View style={s.body}>
        <View style={s.topRow}>
          <View style={[s.typePill, { backgroundColor: meta.color + "14" }]}>
            <Text style={[s.typeTxt, { color: meta.color }]}>{meta.label}</Text>
          </View>
          <PriorityBadge priority={item.priority} />
          <Text style={s.timeAgo}>{timeAgo(item.created_at)}</Text>
          {isNew && <View style={s.unreadDot} />}
          <TouchableOpacity onPress={onDismiss} hitSlop={12} style={s.dismissBtn}>
            <X size={14} color={colors.textMuted} strokeWidth={2} />
          </TouchableOpacity>
        </View>

        <Text style={s.title}>{item.title}</Text>
        {item.subtitle ? <Text style={s.subtitle}>{item.subtitle}</Text> : null}
        <Text style={s.bodyTxt} numberOfLines={3}>{item.body}</Text>

        {item.ai_explanation ? (
          <View style={s.aiBlock}>
            <MessageCircle size={12} color={colors.primary} strokeWidth={2} />
            <Text style={s.aiTxt}>{item.ai_explanation}</Text>
          </View>
        ) : null}

        <View style={s.ctaRow}>
          {item.cta_primary ? (
            <TouchableOpacity
              style={[s.ctaPrimary, { backgroundColor: meta.color + "22", borderColor: meta.color + "55" }]}
              onPress={() => onCtaPress("primary")}
              activeOpacity={0.8}
            >
              <Text style={[s.ctaPrimaryTxt, { color: meta.color }]}>{item.cta_primary.label}</Text>
            </TouchableOpacity>
          ) : null}
          {item.cta_secondary ? (
            <TouchableOpacity
              style={s.ctaSecondary}
              onPress={() => onCtaPress("secondary")}
              activeOpacity={0.8}
            >
              <Text style={s.ctaSecondaryTxt}>{item.cta_secondary.label}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: "hidden",
  },
  cardNew: {
    borderColor: colors.primary + "44",
  },
  newBar: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3, zIndex: 2 },
  heroImage: { width: "100%", height: 120 },
  heroGradient: {
    width: "100%", height: 80,
    alignItems: "center", justifyContent: "center",
  },
  body: { padding: 14, gap: 6 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  typePill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  typeTxt: { fontSize: 9, fontWeight: "700", letterSpacing: 0.5 },
  timeAgo: { fontSize: 11, color: colors.textMuted, marginLeft: "auto" },
  unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  dismissBtn: { padding: 2 },
  title: { fontSize: 16, fontWeight: "800", color: colors.textPrimary, lineHeight: 22 },
  subtitle: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  bodyTxt: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  aiBlock: {
    flexDirection: "row", gap: 6, alignItems: "flex-start",
    backgroundColor: colors.primary + "0D",
    borderRadius: 10, padding: 10,
    borderWidth: 1, borderColor: colors.primary + "22",
    marginTop: 4,
  },
  aiTxt: { flex: 1, fontSize: 12, color: colors.textMuted, lineHeight: 17, fontStyle: "italic" },
  ctaRow: { flexDirection: "row", gap: 8, marginTop: 8, flexWrap: "wrap" },
  ctaPrimary: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, borderWidth: 1,
  },
  ctaPrimaryTxt: { fontSize: 12, fontWeight: "700" },
  ctaSecondary: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10,
    borderWidth: 1, borderColor: colors.separator,
  },
  ctaSecondaryTxt: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
});
}