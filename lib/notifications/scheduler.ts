import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { SmartNotification } from "./types";
import { CATEGORY_META } from "./categories";
import { trackNotificationOpened } from "./analytics";
import { canScheduleDeviceNotifications } from "./runtime";

let initialized = false;
let responseHandler: ((notif: SmartNotification) => void) | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function initNotificationScheduler(
  onNotificationTap?: (notif: SmartNotification) => void,
): Promise<boolean> {
  if (initialized) return true;
  responseHandler = onNotificationTap ?? null;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("stylist", {
      name: "Daily Stylist",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
    await Notifications.setNotificationChannelAsync("insights", {
      name: "Wardrobe Insights",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    await Notifications.setNotificationChannelAsync("reports", {
      name: "Style Reports",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    await Notifications.setNotificationChannelAsync("system", {
      name: "System",
      importance: Notifications.AndroidImportance.LOW,
    });
  }

  Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as Record<string, unknown>;
    const notifId = data?.notificationId as string | undefined;
    if (notifId) void trackNotificationOpened(notifId);
    if (responseHandler && data?.payload) {
      responseHandler(data.payload as SmartNotification);
    }
  });

  initialized = true;
  return true;
}

type PermissionResult = {
  granted?: boolean;
  status?: string;
};

function isGranted(result: PermissionResult): boolean {
  return result.granted === true || result.status === "granted";
}

export async function requestNotificationPermissions(): Promise<{
  granted: boolean;
  status: string;
}> {
  const existing = await Notifications.getPermissionsAsync();
  if (isGranted(existing)) {
    return { granted: true, status: existing.status ?? "granted" };
  }

  const requested = await Notifications.requestPermissionsAsync();
  const granted = isGranted(requested);
  return {
    granted,
    status: requested.status ?? (granted ? "granted" : "denied"),
  };
}

export async function getPermissionStatus(): Promise<string> {
  const result = await Notifications.getPermissionsAsync();
  return result.status ?? (isGranted(result) ? "granted" : "undetermined");
}

export async function setBadgeCount(count: number): Promise<void> {
  try {
    await Notifications.setBadgeCountAsync(count);
  } catch {
    // web / unsupported
  }
}

export async function scheduleLocalNotification(notif: SmartNotification): Promise<string | null> {
  if (!canScheduleDeviceNotifications()) return null;

  const { granted } = await requestNotificationPermissions();
  if (!granted) return null;

  const meta = CATEGORY_META[notif.category];
  const channelId = meta?.channel ?? "system";

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: notif.title,
      subtitle: notif.subtitle ?? undefined,
      body: notif.body,
      data: {
        notificationId: notif.id,
        payload: notif,
        deepLink: notif.deep_link,
      },
      ...(Platform.OS === "android" ? { channelId } : {}),
    },
    trigger: notif.scheduled_for
      ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(notif.scheduled_for) }
      : null,
  });

  return id;
}

export async function cancelAllScheduledNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export async function syncPendingNotifications(
  notifications: SmartNotification[],
): Promise<void> {
  if (!canScheduleDeviceNotifications()) return;

  const { granted } = await requestNotificationPermissions();
  if (!granted) return;

  const pending = notifications.filter(
    n => !n.is_dismissed && !n.delivered_at && n.scheduled_for && new Date(n.scheduled_for) > new Date(),
  );

  for (const notif of pending.slice(0, 10)) {
    await scheduleLocalNotification(notif);
  }
}

export async function dismissLocalNotification(notificationId: string): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of scheduled) {
    const data = item.content.data as Record<string, unknown>;
    if (data?.notificationId === notificationId) {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }
}
