import React, { useEffect, useCallback } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Bell, Sparkles, Tag, Star, Wand2, CheckCheck, ArrowLeft, Zap,
} from "lucide-react-native";
import { router, useFocusEffect } from "expo-router";
import { useNotifications, AppNotification, NotifType } from "@/context/NotificationsContext";
import colors from "@/constants/colors";

// ── Type metadata ─────────────────────────────────────────────────────────────

const TYPE_META: Record<NotifType, { Icon: any; color: string; label: string }> = {
  system:    { Icon: Bell,     color: colors.primary,  label: "System"     },
  style_tip: { Icon: Sparkles, color: "#A78BFA",       label: "Style Tip"  },
  promo:     { Icon: Tag,      color: "#34D399",       label: "Promo"      },
  ai_update: { Icon: Wand2,    color: colors.accent,   label: "AI Update"  },
  feature:   { Icon: Star,     color: "#FBBF24",       label: "Feature"    },
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(diff / 3600000);
  const d = Math.floor(diff / 86400000);
  if (m < 1)  return "just now";
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  if (d < 7)  return `${d}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

// ── Notification card ─────────────────────────────────────────────────────────

function NotifCard({
  item, isNew, onPress,
}: {
  item: AppNotification; isNew: boolean; onPress: () => void;
}) {
  const meta  = TYPE_META[item.type] ?? TYPE_META.system;
  const { Icon, color, label } = meta;

  return (
    <TouchableOpacity
      style={[s.card, isNew && s.cardNew]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      {isNew && <View style={[s.newBar, { backgroundColor: color }]} />}
      <View style={[s.iconWrap, { backgroundColor: color + "18", borderColor: color + "33" }]}>
        <Icon size={20} color={color} strokeWidth={1.8} />
      </View>

      <View style={s.cardContent}>
        <View style={s.cardTop}>
          <View style={[s.typePill, { backgroundColor: color + "14" }]}>
            <Text style={[s.typeTxt, { color }]}>{label}</Text>
          </View>
          <Text style={s.timeAgo}>{timeAgo(item.created_at)}</Text>
          {isNew && <View style={s.unreadDot} />}
        </View>
        <Text style={s.cardTitle}>{item.title}</Text>
        <Text style={s.cardBody}>{item.body}</Text>
      </View>
    </TouchableOpacity>
  );
}

// ── Section header ────────────────────────────────────────────────────────────

function SectionHeader({ label }: { label: string }) {
  return (
    <View style={s.sectionHeader}>
      <View style={s.sectionLine} />
      <Text style={s.sectionLabel}>{label}</Text>
      <View style={s.sectionLine} />
    </View>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

type ListItem =
  | { _type: "header"; label: string; id: string }
  | { _type: "notif"; data: AppNotification };

export default function NotificationsScreen() {
  const { notifications, unreadCount, loading, lastSeenAt, refresh, markAllSeen, markRead } =
    useNotifications();

  // Mark all seen when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      // Snapshot which are "new" before marking seen
      // markAllSeen is called after a short delay so user sees the highlights first
      const t = setTimeout(markAllSeen, 1500);
      return () => clearTimeout(t);
    }, [markAllSeen])
  );

  // Refresh on focus
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

  // Build grouped list: Today / Earlier
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const todayItems    = notifications.filter(n => new Date(n.created_at) >= todayStart);
  const earlierItems  = notifications.filter(n => new Date(n.created_at) <  todayStart);

  const listData: ListItem[] = [
    ...(todayItems.length   ? [{ _type: "header" as const, label: "Today",   id: "h-today"   }] : []),
    ...todayItems.map(n  => ({ _type: "notif"  as const, data: n })),
    ...(earlierItems.length ? [{ _type: "header" as const, label: "Earlier", id: "h-earlier" }] : []),
    ...earlierItems.map(n => ({ _type: "notif"  as const, data: n })),
  ];

  const isNew = (n: AppNotification) => new Date(n.created_at) > lastSeenAt;

  return (
    <SafeAreaView style={s.container} edges={["top", "bottom"]}>
      {/* ── Header ── */}
      <View style={s.header}>
        <View style={s.headerAccent} />
        <View style={s.headerRow}>
          <TouchableOpacity style={s.backBtn} onPress={() => router.back()}>
            <ArrowLeft size={18} color={colors.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
          <View style={s.headerText}>
            <Text style={s.appLabel}>STYLESENSE AI</Text>
            <Text style={s.headerTitle}>Notifications</Text>
            <Text style={s.headerSub}>
              {unreadCount > 0 ? `${unreadCount} new` : "You're all caught up"}
            </Text>
          </View>
          {unreadCount > 0 && (
            <TouchableOpacity style={s.markAllBtn} onPress={markAllSeen}>
              <CheckCheck size={14} color={colors.primary} strokeWidth={2} />
              <Text style={s.markAllTxt}>Mark all read</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ── Content ── */}
      {loading && notifications.length === 0 ? (
        <View style={s.center}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={s.loadingTxt}>Fetching notifications…</Text>
        </View>
      ) : notifications.length === 0 ? (
        <View style={s.center}>
          <View style={s.emptyIconWrap}>
            <View style={s.emptyGlow} />
            <Bell size={36} color={colors.primary} strokeWidth={1.5} />
          </View>
          <Text style={s.emptyTitle}>No notifications yet</Text>
          <Text style={s.emptySub}>
            We'll notify you about style tips, AI updates, promotions, and more.
          </Text>
        </View>
      ) : (
        <FlatList
          data={listData}
          keyExtractor={item => item._type === "header" ? item.id : item.data.id}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={refresh}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => {
            if (item._type === "header") {
              return <SectionHeader label={item.label} />;
            }
            return (
              <NotifCard
                item={item.data}
                isNew={isNew(item.data)}
                onPress={() => markRead(item.data.id, item.data.user_id)}
              />
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  // Header (mirrors ActionBar style)
  header:      { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.separator, paddingBottom: 10 },
  headerAccent:{ height: 2, width: 40, backgroundColor: colors.primary, marginLeft: 20, marginBottom: 10, borderRadius: 2, opacity: 0.7 },
  headerRow:   { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 12 },
  backBtn:     { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  headerText:  { flex: 1, gap: 1 },
  appLabel:    { fontSize: 10, fontWeight: "700" as const, color: colors.primary, letterSpacing: 1.2 },
  headerTitle: { fontSize: 18, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.4 },
  headerSub:   { fontSize: 11, color: colors.textMuted, marginTop: 1 },
  markAllBtn:  { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primary + "18", borderRadius: 10, paddingHorizontal: 11, paddingVertical: 7, borderWidth: 1, borderColor: colors.primary + "33" },
  markAllTxt:  { fontSize: 11, fontWeight: "700" as const, color: colors.primary },

  // Loading / empty
  center:       { flex: 1, alignItems: "center", justifyContent: "center", padding: 40, gap: 14 },
  loadingTxt:   { fontSize: 13, color: colors.textMuted, marginTop: 10 },
  emptyIconWrap:{ width: 90, height: 90, borderRadius: 28, backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.primary + "33", alignItems: "center", justifyContent: "center" },
  emptyGlow:    { ...StyleSheet.absoluteFillObject, borderRadius: 28, backgroundColor: colors.primary, opacity: 0.07 },
  emptyTitle:   { fontSize: 20, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.3 },
  emptySub:     { fontSize: 14, color: colors.textMuted, textAlign: "center", lineHeight: 22 },

  // List
  list: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },

  // Section header
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 12 },
  sectionLine:   { flex: 1, height: 1, backgroundColor: colors.separator },
  sectionLabel:  { fontSize: 10, fontWeight: "700" as const, color: colors.textMuted, letterSpacing: 2 },

  // Card
  card: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: "hidden",
  },
  cardNew: {
    borderColor: colors.primary + "44",
    backgroundColor: colors.primary + "08",
  },
  newBar:     { position: "absolute", left: 0, top: 0, bottom: 0, width: 3, borderRadius: 2 },
  iconWrap:   { width: 44, height: 44, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  cardContent:{ flex: 1, gap: 4 },
  cardTop:    { flexDirection: "row", alignItems: "center", gap: 7 },
  typePill:   { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  typeTxt:    { fontSize: 9, fontWeight: "700" as const, letterSpacing: 0.5 },
  timeAgo:    { fontSize: 11, color: colors.textMuted, marginLeft: "auto" as any },
  unreadDot:  { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  cardTitle:  { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary, lineHeight: 20 },
  cardBody:   { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
});
