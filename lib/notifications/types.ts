export type NotificationCategory =
  | "daily_stylist"
  | "weather"
  | "calendar"
  | "wardrobe"
  | "closet_insights"
  | "price_drop"
  | "shopping"
  | "travel"
  | "laundry"
  | "weekly_report"
  | "monthly_wrapped"
  | "style_challenge"
  | "celebrity"
  | "confidence"
  | "premium"
  | "trend"
  | "muse"
  | "milestone"
  | "re_engagement"
  | "festival"
  | "general"
  // legacy
  | "system"
  | "style_tip"
  | "promo"
  | "ai_update"
  | "feature";

export type NotificationPriority = "low" | "normal" | "high" | "urgent";

export type NotificationFrequency = "minimal" | "normal" | "engaged";

export type NotificationEventType =
  | "delivered"
  | "opened"
  | "dismissed"
  | "ignored"
  | "cta_clicked"
  | "converted";

export interface NotificationCTA {
  label: string;
  route: string;
  params?: Record<string, string>;
  action?: "navigate" | "open_muse" | "external";
}

export interface NotificationDeepLink {
  route: string;
  params?: Record<string, string>;
  action?: "navigate" | "open_muse" | "external";
}

export interface HeroGradient {
  colors: [string, string];
  start?: { x: number; y: number };
  end?: { x: number; y: number };
}

export interface SmartNotification {
  id: string;
  user_id: string | null;
  category: NotificationCategory;
  priority: NotificationPriority;
  title: string;
  subtitle: string | null;
  body: string;
  ai_explanation: string | null;
  image_url: string | null;
  hero_gradient: HeroGradient | null;
  cta_primary: NotificationCTA | null;
  cta_secondary: NotificationCTA | null;
  deep_link: NotificationDeepLink | null;
  metadata: Record<string, unknown> | null;
  fingerprint: string | null;
  is_read: boolean;
  is_dismissed: boolean;
  scheduled_for: string | null;
  delivered_at: string | null;
  expires_at: string | null;
  created_at: string;
  // legacy
  type?: string | null;
  data?: Record<string, unknown> | null;
}

export interface NotificationPreferences {
  user_id: string;
  master_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  timezone: string;
  frequency: NotificationFrequency;
  daily_outfit: boolean;
  shopping: boolean;
  weather: boolean;
  laundry: boolean;
  travel: boolean;
  celebrity: boolean;
  muse: boolean;
  reports: boolean;
  premium_notifs: boolean;
  festival: boolean;
  marketing: boolean;
  wardrobe: boolean;
  closet_insights: boolean;
  milestones: boolean;
  re_engagement: boolean;
  confidence: boolean;
  updated_at: string;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: Omit<NotificationPreferences, "user_id" | "updated_at"> = {
  master_enabled: true,
  quiet_hours_start: "22:00",
  quiet_hours_end: "08:00",
  timezone: "Asia/Kolkata",
  frequency: "normal",
  daily_outfit: true,
  shopping: true,
  weather: true,
  laundry: true,
  travel: true,
  celebrity: true,
  muse: true,
  reports: true,
  premium_notifs: true,
  festival: true,
  marketing: false,
  wardrobe: true,
  closet_insights: true,
  milestones: true,
  re_engagement: true,
  confidence: true,
};

/** Map legacy `type` column to new category */
export function normalizeCategory(row: Partial<SmartNotification>): NotificationCategory {
  if (row.category) return row.category;
  const legacy = row.type as NotificationCategory | undefined;
  if (legacy && ["system", "style_tip", "promo", "ai_update", "feature"].includes(legacy)) {
    return legacy;
  }
  return "system";
}
