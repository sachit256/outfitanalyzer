import { supabase } from "@/supabase";
import type { NotificationEventType } from "./types";

export async function trackNotificationEvent(
  notificationId: string | null,
  eventType: NotificationEventType,
  metadata?: Record<string, unknown>,
): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    await supabase.from("notification_events").insert({
      user_id: user.id,
      notification_id: notificationId,
      event_type: eventType,
      metadata: metadata ?? {},
    });
  } catch {
    // non-blocking
  }
}

export async function trackNotificationOpened(notificationId: string): Promise<void> {
  await trackNotificationEvent(notificationId, "opened");
}

export async function trackNotificationDismissed(notificationId: string): Promise<void> {
  await trackNotificationEvent(notificationId, "dismissed");
}

export async function trackCtaClicked(
  notificationId: string,
  ctaLabel: string,
  route: string,
): Promise<void> {
  await trackNotificationEvent(notificationId, "cta_clicked", { ctaLabel, route });
}

export async function trackConverted(notificationId: string, screen: string): Promise<void> {
  await trackNotificationEvent(notificationId, "converted", { screen });
}
