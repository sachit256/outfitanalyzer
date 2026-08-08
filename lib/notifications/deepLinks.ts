import type { NotificationCategory, NotificationCTA, NotificationDeepLink } from "./types";

const CATEGORY_ROUTES: Partial<Record<NotificationCategory, NotificationDeepLink>> = {
  daily_stylist: { route: "/(tabs)/wardrobe" },
  wardrobe:      { route: "/(tabs)/wardrobe" },
  laundry:       { route: "/(tabs)/wardrobe" },
  weather:       { route: "/(tabs)/wardrobe", params: { lookOnYou: "1" } },
  closet_insights: { route: "/(tabs)/dna" },
  weekly_report: { route: "/(tabs)/dna" },
  monthly_wrapped: { route: "/(tabs)/dna" },
  milestone:     { route: "/(tabs)/dna" },
  confidence:    { route: "/(tabs)/" },
  style_challenge: { route: "/(tabs)/" },
  muse:          { route: "/(tabs)/", action: "open_muse" },
  celebrity:     { route: "/celebrity" },
  premium:       { route: "/premium" },
  price_drop:    { route: "/(tabs)/studio" },
  shopping:      { route: "/(tabs)/studio" },
  travel:        { route: "/(tabs)/wardrobe" },
  calendar:      { route: "/(tabs)/wardrobe" },
  re_engagement: { route: "/(tabs)/wardrobe" },
  festival:      { route: "/(tabs)/wardrobe" },
  trend:         { route: "/(tabs)/dna" },
  general:       { route: "/notifications" },
};

const DEFAULT_CTA_LABELS: Partial<Record<NotificationCategory, string>> = {
  daily_stylist: "View Outfit",
  wardrobe: "Open Wardrobe",
  closet_insights: "View Insights",
  weekly_report: "View Report",
  muse: "Open Muse",
  milestone: "View Progress",
  confidence: "Analyze Outfit",
  re_engagement: "Explore Looks",
  celebrity: "Try Look",
  premium: "Go Premium",
  general: "Open",
};

export function getDeepLinkForCategory(category: NotificationCategory): NotificationDeepLink {
  return CATEGORY_ROUTES[category] ?? { route: "/notifications" };
}

export function buildPrimaryCTA(
  category: NotificationCategory,
  label?: string,
  params?: Record<string, string>,
): NotificationCTA {
  const link = getDeepLinkForCategory(category);
  return {
    label: label ?? DEFAULT_CTA_LABELS[category] ?? "Open",
    route: link.route,
    params: params ?? link.params,
    action: link.action ?? "navigate",
  };
}

export function parseDeepLinkFromNotification(
  deepLink: NotificationDeepLink | null,
  cta: NotificationCTA | null,
  category: NotificationCategory,
): NotificationDeepLink {
  if (deepLink?.route) return deepLink;
  if (cta?.route) {
    return { route: cta.route, params: cta.params, action: cta.action };
  }
  return getDeepLinkForCategory(category);
}
