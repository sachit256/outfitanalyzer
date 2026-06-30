import { useCallback } from "react";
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
      return;
    }

    router.push({
      pathname: cta.route as any,
      params: cta.params as any,
    });
    await trackConverted(notif.id, cta.route);
  }, [markRead, openMuse, router]);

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
    router.push({ pathname: link.route as any, params: link.params as any });
  }, [handleOpen, openMuse, router]);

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
