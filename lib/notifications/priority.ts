import type { NotificationCategory, NotificationFrequency, NotificationPriority } from "./types";
import { CATEGORY_META } from "./categories";

const PRIORITY_WEIGHT: Record<NotificationPriority, number> = {
  low: 1,
  normal: 2,
  high: 3,
  urgent: 5,
};

const BASE_CATEGORY_WEIGHT: Partial<Record<NotificationCategory, number>> = {
  daily_stylist: 3,
  weather: 4,
  wardrobe: 2,
  closet_insights: 1.5,
  muse: 2.5,
  milestone: 3,
  re_engagement: 2,
  confidence: 2,
  weekly_report: 2.5,
  price_drop: 4,
  general: 3,
};

export interface PriorityInput {
  category: NotificationCategory;
  priority: NotificationPriority;
  personalizationConfidence?: number; // 0–1
  recentSameCategory?: boolean;
  dismissedRate?: number; // 0–1
  ctr?: number; // 0–1
}

export function computePriorityScore(input: PriorityInput): number {
  const base = BASE_CATEGORY_WEIGHT[input.category]
    ?? (CATEGORY_META[input.category]?.defaultPriority === "high" ? 2.5 : 2);
  const urgency = PRIORITY_WEIGHT[input.priority];
  const personalization = (input.personalizationConfidence ?? 0.5) * 1.5;
  const fatigue = (input.dismissedRate ?? 0) * 2;
  const repeat = input.recentSameCategory ? 1.5 : 0;
  const ctrBoost = (input.ctr ?? 0) > 0.4 ? 1 : 0;

  return base + urgency + personalization + ctrBoost - fatigue - repeat;
}

export function getDailyCap(frequency: NotificationFrequency): number {
  switch (frequency) {
    case "minimal": return 1;
    case "engaged": return 3;
    default: return 2;
  }
}

export function canDeliverToday(
  sentToday: number,
  priority: NotificationPriority,
  frequency: NotificationFrequency,
): boolean {
  if (priority === "urgent") return true;
  return sentToday < getDailyCap(frequency);
}

export function isInQuietHours(
  now: Date,
  quietStart: string,
  quietEnd: string,
  timezone: string,
): boolean {
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const hour = Number(parts.find(p => p.type === "hour")?.value ?? 0);
    const minute = Number(parts.find(p => p.type === "minute")?.value ?? 0);
    const currentMins = hour * 60 + minute;

    const [sh, sm] = quietStart.split(":").map(Number);
    const [eh, em] = quietEnd.split(":").map(Number);
    const startMins = sh * 60 + sm;
    const endMins = eh * 60 + em;

    if (startMins <= endMins) {
      return currentMins >= startMins && currentMins < endMins;
    }
    // spans midnight
    return currentMins >= startMins || currentMins < endMins;
  } catch {
    return false;
  }
}
