export type NotificationCategory =
  | "daily_stylist" | "weather" | "calendar" | "wardrobe"
  | "closet_insights" | "price_drop" | "shopping" | "travel"
  | "laundry" | "weekly_report" | "monthly_wrapped" | "style_challenge"
  | "celebrity" | "confidence" | "premium" | "trend"
  | "muse" | "milestone" | "re_engagement" | "festival"
  | "general";

export type NotificationPriority = "low" | "normal" | "high" | "urgent";

export interface NotificationCTA {
  label: string;
  route: string;
  params?: Record<string, string>;
  action?: "navigate" | "open_muse" | "external";
}

export interface GeneratedNotification {
  category: NotificationCategory;
  priority: NotificationPriority;
  title: string;
  subtitle: string;
  body: string;
  ai_explanation: string;
  cta_primary: NotificationCTA;
  cta_secondary?: NotificationCTA;
  deep_link: NotificationCTA;
  fingerprint: string;
  hero_gradient?: { colors: [string, string] };
  metadata?: Record<string, unknown>;
}

export interface UserContext {
  userId: string;
  name: string;
  isPremium: boolean;
  timezone: string;
  stylePrefs: Record<string, unknown>;
  wardrobe: {
    totalItems: number;
    byCategory: Record<string, number>;
    colors: string[];
    oldestItem?: { name: string; daysSinceAdded: number };
  };
  analyses: {
    count: number;
    avgRating: number;
    bestRating: number;
    topCategories: string[];
    topColors: string[];
  };
  lastActiveAt: string | null;
  daysInactive: number;
}
