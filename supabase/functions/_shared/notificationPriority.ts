import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import type { GeneratedNotification, NotificationPriority } from "./notificationTypes.ts";

const PRIORITY_WEIGHT: Record<NotificationPriority, number> = {
  low: 1, normal: 2, high: 3, urgent: 5,
};

export function scoreNotification(
  notif: GeneratedNotification,
  stats?: { dismissedRate: number; ctr: number },
): number {
  const base = PRIORITY_WEIGHT[notif.priority];
  const fatigue = (stats?.dismissedRate ?? 0) * 2;
  const ctrBoost = (stats?.ctr ?? 0) > 0.4 ? 1 : 0;
  return base + ctrBoost - fatigue;
}

export async function countSentToday(
  admin: SupabaseClient,
  userId: string,
  timezone: string,
): Promise<number> {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" });
  const todayStr = formatter.format(now);

  const { data } = await admin
    .from("notifications")
    .select("id, created_at, priority")
    .eq("user_id", userId)
    .gte("created_at", new Date(now.getTime() - 48 * 3600000).toISOString());

  return (data ?? []).filter((n) => {
    const d = formatter.format(new Date(n.created_at));
    return d === todayStr && n.priority !== "urgent";
  }).length;
}

export function getDailyCap(frequency: string): number {
  if (frequency === "minimal") return 1;
  if (frequency === "engaged") return 3;
  return 2;
}

export function isCategoryEnabled(
  prefs: Record<string, unknown>,
  category: string,
): boolean {
  if (prefs.master_enabled === false) return false;
  const map: Record<string, string> = {
    daily_stylist: "daily_outfit",
    wardrobe: "wardrobe",
    closet_insights: "closet_insights",
    muse: "muse",
    weekly_report: "reports",
    confidence: "confidence",
    milestone: "milestones",
    re_engagement: "re_engagement",
  };
  const key = map[category];
  if (!key) return true;
  return prefs[key] !== false;
}

export function isInQuietHours(
  timezone: string,
  quietStart: string,
  quietEnd: string,
): boolean {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const hour = Number(parts.find(p => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find(p => p.type === "minute")?.value ?? 0);
  const current = hour * 60 + minute;
  const [sh, sm] = quietStart.split(":").map(Number);
  const [eh, em] = quietEnd.split(":").map(Number);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (start <= end) return current >= start && current < end;
  return current >= start || current < end;
}

export async function insertNotification(
  admin: SupabaseClient,
  userId: string,
  notif: GeneratedNotification,
): Promise<boolean> {
  const { error } = await admin.from("notifications").insert({
    user_id: userId,
    category: notif.category,
    priority: notif.priority,
    title: notif.title,
    subtitle: notif.subtitle,
    body: notif.body,
    ai_explanation: notif.ai_explanation,
    hero_gradient: notif.hero_gradient,
    cta_primary: notif.cta_primary,
    cta_secondary: notif.cta_secondary ?? null,
    deep_link: notif.deep_link,
    metadata: notif.metadata ?? {},
    fingerprint: notif.fingerprint,
    delivered_at: new Date().toISOString(),
  });

  if (error?.code === "23505") return false; // duplicate fingerprint

  if (!error) {
    await admin.from("notification_statistics").upsert({
      user_id: userId,
      category: notif.category,
      sent_count: 1,
      last_sent_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,category", ignoreDuplicates: false });
  }

  return !error;
}

export async function shouldDeliver(
  admin: SupabaseClient,
  userId: string,
  notif: GeneratedNotification,
  prefs: Record<string, unknown>,
): Promise<{ ok: boolean; reason?: string }> {
  if (!isCategoryEnabled(prefs, notif.category)) {
    return { ok: false, reason: "category_disabled" };
  }

  const timezone = (prefs.timezone as string) ?? "Asia/Kolkata";
  const quietStart = (prefs.quiet_hours_start as string) ?? "22:00";
  const quietEnd = (prefs.quiet_hours_end as string) ?? "08:00";

  if (isInQuietHours(timezone, quietStart, quietEnd) && notif.priority !== "urgent") {
    return { ok: false, reason: "quiet_hours" };
  }

  const sentToday = await countSentToday(admin, userId, timezone);
  const cap = getDailyCap((prefs.frequency as string) ?? "normal");
  if (notif.priority !== "urgent" && sentToday >= cap) {
    return { ok: false, reason: "daily_cap" };
  }

  const { data: existing } = await admin
    .from("notifications")
    .select("id")
    .eq("user_id", userId)
    .eq("fingerprint", notif.fingerprint)
    .eq("is_dismissed", false)
    .maybeSingle();

  if (existing) return { ok: false, reason: "duplicate" };

  return { ok: true };
}
