import React, { useCallback } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CheckCheck } from "lucide-react-native";
import { useFocusEffect } from "expo-router";
import { useNotifications } from "@/context/NotificationsContext";
import { useNotificationActions } from "@/hooks/useNotificationActions";
import type { SmartNotification } from "@/lib/notifications/types";
import ScreenHeader from "@/components/ScreenHeader";
import NotificationCard from "@/components/notifications/NotificationCard";
import NotificationEmpty from "@/components/notifications/NotificationEmpty";
import BannerAdSlot from "@/components/ads/BannerAdSlot";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

function SectionHeader({ label }: { label: string }) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  return (
    <View style={s.sectionHeader}>
      <View style={s.sectionLine} />
      <Text style={s.sectionLabel}>{label}</Text>
      <View style={s.sectionLine} />
    </View>
  );
}

type ListItem =
  | { _type: "header"; label: string; id: string }
  | { _type: "notif"; data: SmartNotification };

export default function NotificationsScreen() {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const { notifications, unreadCount, loading, lastSeenAt, refresh, markAllSeen } =
    useNotifications();
  const { handleCardPress, handleDismiss, executeCTA } = useNotificationActions();

  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(markAllSeen, 1500);
      return () => clearTimeout(t);
    }, [markAllSeen]),
  );

  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

  const now = Date.now();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const weekStart = new Date(now - 7 * 86400000);

  const todayItems = notifications.filter(n => new Date(n.created_at) >= todayStart);
  const weekItems = notifications.filter(n => {
    const d = new Date(n.created_at);
    return d < todayStart && d >= weekStart;
  });
  const earlierItems = notifications.filter(n => new Date(n.created_at) < weekStart);

  const listData: ListItem[] = [
    ...(todayItems.length ? [{ _type: "header" as const, label: "Today", id: "h-today" }] : []),
    ...todayItems.map(n => ({ _type: "notif" as const, data: n })),
    ...(weekItems.length ? [{ _type: "header" as const, label: "This Week", id: "h-week" }] : []),
    ...weekItems.map(n => ({ _type: "notif" as const, data: n })),
    ...(earlierItems.length ? [{ _type: "header" as const, label: "Earlier", id: "h-earlier" }] : []),
    ...earlierItems.map(n => ({ _type: "notif" as const, data: n })),
  ];

  const isNew = (n: SmartNotification) => !n.is_read && new Date(n.created_at) > lastSeenAt;

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      <ScreenHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} new` : "You're all caught up"}
        rightContent={
          unreadCount > 0 ? (
            <TouchableOpacity style={s.markAllBtn} onPress={markAllSeen}>
              <CheckCheck size={14} color={colors.primary} strokeWidth={2} />
              <Text style={s.markAllTxt}>Mark all read</Text>
            </TouchableOpacity>
          ) : null
        }
      />

      {loading && notifications.length === 0 ? (
        <View style={s.center}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={s.loadingTxt}>Fetching notifications…</Text>
        </View>
      ) : notifications.length === 0 ? (
        <NotificationEmpty />
      ) : (
        <FlatList
          data={listData}
          keyExtractor={item => item._type === "header" ? item.id : item.data.id}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.primary} />
          }
          renderItem={({ item }) => {
            if (item._type === "header") return <SectionHeader label={item.label} />;
            const notif = item.data;
            return (
              <NotificationCard
                item={notif}
                isNew={isNew(notif)}
                onPress={() => handleCardPress(notif)}
                onDismiss={() => handleDismiss(notif)}
                onCtaPress={(which) => {
                  const cta = which === "primary" ? notif.cta_primary : notif.cta_secondary;
                  if (cta) void executeCTA(notif, cta);
                }}
              />
            );
          }}
        />
      )}
      <BannerAdSlot placement="notifications" />
    </SafeAreaView>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  markAllBtn: {
    flexDirection: "row", alignItems: "center", gap: 5,
    backgroundColor: colors.primary + "18", borderRadius: 10,
    paddingHorizontal: 11, paddingVertical: 7,
    borderWidth: 1, borderColor: colors.primary + "33",
  },
  markAllTxt: { fontSize: 11, fontWeight: "700", color: colors.primary },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 40, gap: 14 },
  loadingTxt: { fontSize: 13, color: colors.textMuted, marginTop: 10 },
  list: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 12 },
  sectionLine: { flex: 1, height: 1, backgroundColor: colors.separator },
  sectionLabel: { fontSize: 10, fontWeight: "700", color: colors.textMuted, letterSpacing: 2 },
});
}