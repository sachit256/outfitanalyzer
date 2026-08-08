import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, Switch, TouchableOpacity, ActivityIndicator, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Bell, BellOff, ChevronRight, Inbox } from "lucide-react-native";
import { useRouter } from "expo-router";
import ScreenHeader from "@/components/ScreenHeader";
import NotificationBadge from "@/components/notifications/NotificationBadge";
import BannerAdSlot from "@/components/ads/BannerAdSlot";
import { useNotificationPreferences } from "@/hooks/useNotificationPreferences";
import { useNotifications } from "@/context/NotificationsContext";
import {
  requestNotificationPermissions,
  getPermissionStatus,
} from "@/lib/notifications/scheduler";
import {
  ANDROID_DEV_BUILD_HINT,
  requiresDevelopmentBuildForNotifications,
} from "@/lib/notifications/runtime";
import type { NotificationFrequency } from "@/lib/notifications/types";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const CATEGORY_TOGGLES: { key: keyof import("@/lib/notifications/types").NotificationPreferences; label: string; hint: string }[] = [
  { key: "daily_outfit", label: "Daily Outfit", hint: "Morning outfit picks from Muse" },
  { key: "wardrobe", label: "Wardrobe", hint: "Closet gaps and unworn items" },
  { key: "closet_insights", label: "Closet Insights", hint: "Colors, combos, utilization" },
  { key: "weather", label: "Weather", hint: "Rain, heat, and layer alerts" },
  { key: "muse", label: "Muse", hint: "Proactive styling conversations" },
  { key: "reports", label: "Reports", hint: "Weekly style summaries" },
  { key: "confidence", label: "Confidence", hint: "Score boosts and color tips" },
  { key: "milestones", label: "Milestones", hint: "Achievements and streaks" },
  { key: "re_engagement", label: "Comeback Nudges", hint: "Personalized when you're away" },
  { key: "shopping", label: "Shopping", hint: "Deals and wardrobe unlocks" },
  { key: "laundry", label: "Laundry", hint: "Care reminders" },
  { key: "travel", label: "Travel", hint: "Packing and trip outfits" },
  { key: "celebrity", label: "Celebrity", hint: "Recreate star looks" },
  { key: "premium_notifs", label: "Premium", hint: "Skin, hair, and exclusive tips" },
  { key: "festival", label: "Festivals", hint: "Diwali, weddings, holidays" },
  { key: "marketing", label: "Marketing", hint: "Promos and new features" },
];

const FREQUENCY_OPTIONS: { value: NotificationFrequency; label: string; desc: string }[] = [
  { value: "minimal", label: "Minimal", desc: "Up to 1 per day" },
  { value: "normal", label: "Normal", desc: "Up to 2 per day" },
  { value: "engaged", label: "Engaged", desc: "Up to 3 per day" },
];

export default function NotificationSettingsScreen() {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const { preferences, loading, updatePreferences, setFrequency, setCategoryEnabled } =
    useNotificationPreferences();
  const { unreadCount, refresh: refreshNotifications } = useNotifications();
  const [permGranted, setPermGranted] = useState(false);

  const checkPerm = useCallback(async () => {
    const status = await getPermissionStatus();
    setPermGranted(status === "granted");
  }, []);

  useEffect(() => {
    void checkPerm();
    void refreshNotifications();
  }, [checkPerm, refreshNotifications]);

  const requestPerm = async () => {
    const { granted } = await requestNotificationPermissions();
    setPermGranted(granted);
  };

  if (loading || !preferences) {
    return (
      <SafeAreaView style={s.container} edges={["bottom"]}>
        <ScreenHeader title="Notification Settings" onBack={() => router.back()} />
        <View style={s.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
        <BannerAdSlot placement="notification_settings" />
      </SafeAreaView>
    );
  }

  const inboxSubtitle = unreadCount > 0
    ? `${unreadCount} new message${unreadCount === 1 ? "" : "s"} from Muse`
    : "You're all caught up";

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      <ScreenHeader title="Notification Settings" subtitle="Your personal stylist alerts" onBack={() => router.back()} />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {/* Inbox CTA — prominent */}
        <TouchableOpacity
          style={s.inboxCard}
          activeOpacity={0.88}
          onPress={() => router.push("/notifications")}
        >
          <LinearGradient
            colors={unreadCount > 0
              ? [colors.primary + "33", colors.primary + "12", colors.card]
              : [colors.card, colors.card]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={s.inboxGradient}
          >
            <View style={s.inboxIconWrap}>
              <Inbox size={22} color={colors.primary} strokeWidth={2} />
              {unreadCount > 0 ? (
                <View style={s.inboxIconBadge}>
                  <Text style={s.inboxIconBadgeTxt}>
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={s.inboxText}>
              <Text style={s.inboxTitle}>Notification Inbox</Text>
              <Text style={[s.inboxSub, unreadCount > 0 && s.inboxSubNew]}>{inboxSubtitle}</Text>
            </View>
            <View style={s.inboxRight}>
              {unreadCount > 0 ? <NotificationBadge count={unreadCount} size="lg" /> : null}
              <View style={s.inboxChevron}>
                <ChevronRight size={18} color={colors.primary} strokeWidth={2.5} />
              </View>
            </View>
          </LinearGradient>
        </TouchableOpacity>

        {requiresDevelopmentBuildForNotifications() ? (
          <View style={s.devBuildBanner}>
            <Text style={s.devBuildTitle}>Development build required</Text>
            <Text style={s.devBuildBody}>{ANDROID_DEV_BUILD_HINT}</Text>
            <Text style={s.devBuildCmd}>Build: bun run build:dev:android</Text>
          </View>
        ) : null}

        {/* Permission */}
        <View style={s.card}>
          <View style={s.row}>
            {permGranted ? <Bell size={20} color={colors.primary} /> : <BellOff size={20} color={colors.textMuted} />}
            <View style={s.rowText}>
              <Text style={s.rowLabel}>Device notifications</Text>
              <Text style={s.rowHint}>{permGranted ? "Enabled on this device" : "Tap to enable alerts"}</Text>
            </View>
            {!permGranted && (
              <TouchableOpacity style={s.enableBtn} onPress={requestPerm}>
                <Text style={s.enableBtnTxt}>Enable</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Master toggle */}
        <View style={s.card}>
          <View style={s.row}>
            <Text style={s.rowLabel}>All notifications</Text>
            <Switch
              value={preferences.master_enabled}
              onValueChange={v => updatePreferences({ master_enabled: v })}
              trackColor={{ false: colors.separator, true: colors.primary + "88" }}
              thumbColor={preferences.master_enabled ? colors.primary : colors.textMuted}
            />
          </View>
        </View>

        {/* Frequency */}
        <Text style={s.sectionTitle}>FREQUENCY</Text>
        <View style={s.card}>
          {FREQUENCY_OPTIONS.map((opt, i) => (
            <TouchableOpacity
              key={opt.value}
              style={[s.row, i < FREQUENCY_OPTIONS.length - 1 && s.rowBorder]}
              onPress={() => setFrequency(opt.value)}
            >
              <View style={s.rowText}>
                <Text style={s.rowLabel}>{opt.label}</Text>
                <Text style={s.rowHint}>{opt.desc}</Text>
              </View>
              <View style={[s.radio, preferences.frequency === opt.value && s.radioOn]} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Quiet hours info */}
        <Text style={s.sectionTitle}>QUIET HOURS</Text>
        <View style={s.card}>
          <View style={s.row}>
            <View style={s.rowText}>
              <Text style={s.rowLabel}>{preferences.quiet_hours_start} – {preferences.quiet_hours_end}</Text>
              <Text style={s.rowHint}>Timezone: {preferences.timezone}</Text>
            </View>
            <ChevronRight size={16} color={colors.textMuted} />
          </View>
        </View>

        {/* Categories */}
        <Text style={s.sectionTitle}>CATEGORIES</Text>
        <View style={s.card}>
          {CATEGORY_TOGGLES.map((cat, i) => (
            <View key={cat.key} style={[s.row, i < CATEGORY_TOGGLES.length - 1 && s.rowBorder]}>
              <View style={s.rowText}>
                <Text style={s.rowLabel}>{cat.label}</Text>
                <Text style={s.rowHint}>{cat.hint}</Text>
              </View>
              <Switch
                value={Boolean(preferences[cat.key])}
                onValueChange={v => setCategoryEnabled(cat.key, v)}
                trackColor={{ false: colors.separator, true: colors.primary + "88" }}
                thumbColor={Boolean(preferences[cat.key]) ? colors.primary : colors.textMuted}
              />
            </View>
          ))}
        </View>
      </ScrollView>
      <BannerAdSlot placement="notification_settings" />
    </SafeAreaView>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: 16, paddingBottom: 40, gap: 8 },

  inboxCard: {
    borderRadius: 18,
    overflow: "hidden",
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: colors.primary + "55",
  },
  inboxGradient: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 14,
  },
  inboxIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary + "22",
    borderWidth: 1,
    borderColor: colors.primary + "44",
    alignItems: "center",
    justifyContent: "center",
  },
  inboxIconBadge: {
    position: "absolute",
    top: -4,
    right: -6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: colors.bg,
  },
  inboxIconBadgeTxt: { fontSize: 10, fontWeight: "800", color: "#fff" },
  inboxText: { flex: 1, gap: 3 },
  inboxTitle: { fontSize: 17, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.3 },
  inboxSub: { fontSize: 13, color: colors.textMuted },
  inboxSubNew: { color: colors.primary, fontWeight: "600" },
  inboxRight: { alignItems: "flex-end", gap: 6 },
  inboxChevron: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.primary + "18",
    alignItems: "center",
    justifyContent: "center",
  },

  devBuildBanner: {
    backgroundColor: colors.accent + "18",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.accent + "55",
    padding: 14,
    gap: 6,
    marginBottom: 4,
  },
  devBuildTitle: { fontSize: 14, fontWeight: "800", color: colors.textPrimary },
  devBuildBody: { fontSize: 12, lineHeight: 18, color: colors.textSecondary },
  devBuildCmd: {
    fontSize: 11,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    color: colors.primary,
    marginTop: 2,
  },

  sectionTitle: {
    fontSize: 10, fontWeight: "700", color: colors.textMuted,
    letterSpacing: 2, marginTop: 12, marginBottom: 4, marginLeft: 4,
  },
  card: {
    backgroundColor: colors.card, borderRadius: 16,
    borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden",
  },
  row: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.separator },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontSize: 14, fontWeight: "600", color: colors.textPrimary },
  rowHint: { fontSize: 12, color: colors.textMuted },
  enableBtn: {
    backgroundColor: colors.primary + "22", paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: 8, borderWidth: 1, borderColor: colors.primary + "44",
  },
  enableBtnTxt: { fontSize: 12, fontWeight: "700", color: colors.primary },
  radio: {
    width: 18, height: 18, borderRadius: 9,
    borderWidth: 2, borderColor: colors.separator,
  },
  radioOn: { borderColor: colors.primary, backgroundColor: colors.primary },
});
}