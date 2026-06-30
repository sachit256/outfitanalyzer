import { useEffect } from "react";
import { useNotificationActions } from "@/hooks/useNotificationActions";
import { initNotificationScheduler } from "@/lib/notifications/scheduler";

/**
 * Wires local notification taps to deep-link navigation.
 * Mount once inside MuseProvider + NotificationsProvider.
 */
export default function NotificationTapHandler() {
  const { handleNotificationTap } = useNotificationActions();

  useEffect(() => {
    void initNotificationScheduler(handleNotificationTap);
  }, [handleNotificationTap]);

  return null;
}
