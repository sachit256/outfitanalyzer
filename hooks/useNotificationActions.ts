import { useCallback } from "react";
import { Linking } from "react-native";
import { useRouter } from "expo-router";
import { useNotifications } from "@/context/NotificationsContext";
import { useMuse } from "@/context/MuseContext";
import {
  parseDeepLinkFromNotification,
  trackCtaClicked,
  trackConverted,
  trackNotificationDismissed,
  trackNotificationOpened,
  type NotificationCTA,
  type SmartNotification,
} from "@/lib/notifications";
import { openStoreListing } from "@/lib/rateApp";

export function useNotificationActions() {
  const router = useRouter();
  const { markRead, dismiss } = useNotifications();
  const { openMuse } = useMuse();

  const handleOpen = useCallback(async (notif: SmartNotification) => {
    await markRead(notif.id, notif.user_id);
    await trackNotificationOpened(notif.id);
  }, [markRead]);

  const handleDismiss = useCallback(async (notif: SmartNotification) => {
    await dismiss(notif.id);
    await trackNotificationDismissed(notif.id);
  }, [dismiss]);

  const openExternal = useCallback(async (target: string) => {
    const t = target.trim();
    if (!t || t === "store" || t === "play_store" || t === "app_store") {
      await openStoreListing();
      return;
    }
    try {
      await Linking.openURL(t);
    } catch {
      await openStoreListing();
    }
  }, []);

  const executeCTA = useCallback(async (
    notif: SmartNotification,
    cta: NotificationCTA,
  ) => {
    await markRead(notif.id, notif.user_id);
    await trackCtaClicked(notif.id, cta.label, cta.route);

    if (cta.action === "open_muse" || notif.category === "muse") {
      openMuse(notif.body);
      await trackConverted(notif.id, "muse");
      return;
    }

    if (cta.action === "external") {
      await openExternal(cta.route);
      await trackConverted(notif.id, cta.route || "store");
      return;
    }

    router.push({
      pathname: cta.route as any,
      params: cta.params as any,
    });
    await trackConverted(notif.id, cta.route);
  }, [markRead, openMuse, openExternal, router]);

  const handleCardPress = useCallback(async (notif: SmartNotification) => {
    await handleOpen(notif);
    const link = parseDeepLinkFromNotification(
      notif.deep_link,
      notif.cta_primary,
      notif.category,
    );
    if (link.action === "open_muse") {
      openMuse(notif.body);
      return;
    }
    if (link.action === "external") {
      await openExternal(link.route);
      return;
    }
    router.push({ pathname: link.route as any, params: link.params as any });
  }, [handleOpen, openMuse, openExternal, router]);

  const handleNotificationTap = useCallback((notif: SmartNotification) => {
    void handleCardPress(notif);
  }, [handleCardPress]);

  return {
    handleOpen,
    handleDismiss,
    executeCTA,
    handleCardPress,
    handleNotificationTap,
  };
}
