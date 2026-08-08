import type { NotificationCategory, NotificationPriority } from "./types";

export interface CategoryMeta {
  label: string;
  color: string;
  channel: "stylist" | "insights" | "reports" | "system";
  defaultPriority: NotificationPriority;
  prefKey?: keyof import("./types").NotificationPreferences;
}

export const CATEGORY_META: Record<NotificationCategory, CategoryMeta> = {
  daily_stylist:   { label: "Daily Stylist",      color: "#C9A84C", channel: "stylist",   defaultPriority: "normal", prefKey: "daily_outfit" },
  weather:         { label: "Weather",            color: "#60A5FA", channel: "stylist",   defaultPriority: "high",   prefKey: "weather" },
  calendar:        { label: "Calendar",           color: "#A78BFA", channel: "stylist",   defaultPriority: "high",   prefKey: "daily_outfit" },
  wardrobe:        { label: "Wardrobe",           color: "#34D399", channel: "insights",  defaultPriority: "normal", prefKey: "wardrobe" },
  closet_insights: { label: "Closet Insights",    color: "#F472B6", channel: "insights",  defaultPriority: "low",    prefKey: "closet_insights" },
  price_drop:      { label: "Price Drop",         color: "#FBBF24", channel: "system",    defaultPriority: "high",   prefKey: "shopping" },
  shopping:        { label: "Shopping",           color: "#F59E0B", channel: "system",    defaultPriority: "normal", prefKey: "shopping" },
  travel:          { label: "Travel Stylist",     color: "#38BDF8", channel: "stylist",   defaultPriority: "high",   prefKey: "travel" },
  laundry:         { label: "Laundry",            color: "#94A3B8", channel: "insights",  defaultPriority: "normal", prefKey: "laundry" },
  weekly_report:   { label: "Weekly Report",      color: "#C9A84C", channel: "reports",   defaultPriority: "normal", prefKey: "reports" },
  monthly_wrapped: { label: "Style Wrapped",      color: "#E879F9", channel: "reports",   defaultPriority: "normal", prefKey: "reports" },
  style_challenge: { label: "Style Challenge",    color: "#FB923C", channel: "stylist",   defaultPriority: "normal", prefKey: "daily_outfit" },
  celebrity:       { label: "Celebrity",          color: "#F43F5E", channel: "stylist",   defaultPriority: "normal", prefKey: "celebrity" },
  confidence:      { label: "Confidence",         color: "#4ADE80", channel: "insights",  defaultPriority: "normal", prefKey: "confidence" },
  premium:         { label: "Premium",            color: "#C9A84C", channel: "system",    defaultPriority: "normal", prefKey: "premium_notifs" },
  trend:           { label: "Trend Alert",        color: "#818CF8", channel: "insights",  defaultPriority: "low",    prefKey: "marketing" },
  muse:            { label: "Muse",               color: "#C9A84C", channel: "stylist",   defaultPriority: "normal", prefKey: "muse" },
  milestone:       { label: "Milestone",          color: "#FBBF24", channel: "reports",   defaultPriority: "normal", prefKey: "milestones" },
  re_engagement:   { label: "StyleSense",         color: "#C9A84C", channel: "system",    defaultPriority: "normal", prefKey: "re_engagement" },
  festival:        { label: "Festival",           color: "#F472B6", channel: "stylist",   defaultPriority: "normal", prefKey: "festival" },
  /** App updates, announcements, and general engagement — not gated by a category toggle. */
  general:         { label: "General",            color: "#94A3B8", channel: "system",    defaultPriority: "normal" },
  system:          { label: "System",             color: "#C9A84C", channel: "system",    defaultPriority: "normal" },
  style_tip:       { label: "Style Tip",          color: "#A78BFA", channel: "insights",  defaultPriority: "normal" },
  promo:           { label: "Promo",              color: "#34D399", channel: "system",    defaultPriority: "low",    prefKey: "marketing" },
  ai_update:       { label: "AI Update",          color: "#C9A84C", channel: "system",    defaultPriority: "normal" },
  feature:         { label: "Feature",            color: "#FBBF24", channel: "system",    defaultPriority: "normal" },
};

export const PHASE1_CATEGORIES: NotificationCategory[] = [
  "daily_stylist",
  "wardrobe",
  "closet_insights",
  "muse",
  "milestone",
  "re_engagement",
  "confidence",
  "weekly_report",
  "general",
];
