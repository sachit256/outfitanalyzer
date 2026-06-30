import type { NotificationCategory } from "./types";

export function buildFingerprint(
  userId: string,
  category: NotificationCategory,
  key: string,
): string {
  return `${userId}:${category}:${key}`;
}

export function milestoneFingerprint(userId: string, threshold: number): string {
  return buildFingerprint(userId, "milestone", `threshold_${threshold}`);
}

export function reEngagementFingerprint(userId: string, daysInactive: number): string {
  return buildFingerprint(userId, "re_engagement", `inactive_${daysInactive}d`);
}

export function dailyStylistFingerprint(userId: string, dateKey: string): string {
  return buildFingerprint(userId, "daily_stylist", dateKey);
}

export function weeklyReportFingerprint(userId: string, weekKey: string): string {
  return buildFingerprint(userId, "weekly_report", weekKey);
}

export function wardrobeScanFingerprint(userId: string, weekKey: string): string {
  return buildFingerprint(userId, "wardrobe", weekKey);
}

export const DEDUPE_COOLDOWN_DAYS = 7;

export function isWithinCooldown(lastSentAt: string | null, cooldownDays = DEDUPE_COOLDOWN_DAYS): boolean {
  if (!lastSentAt) return false;
  const diff = Date.now() - new Date(lastSentAt).getTime();
  return diff < cooldownDays * 24 * 60 * 60 * 1000;
}
