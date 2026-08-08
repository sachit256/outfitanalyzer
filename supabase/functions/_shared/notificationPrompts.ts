import type { NotificationCategory, NotificationPriority, UserContext, GeneratedNotification } from "./notificationTypes.ts";

const CATEGORY_ROUTES: Record<string, { route: string; label: string; action?: string }> = {
  daily_stylist: { route: "/(tabs)/wardrobe", label: "View Outfit" },
  wardrobe: { route: "/(tabs)/wardrobe", label: "Open Wardrobe" },
  closet_insights: { route: "/(tabs)/dna", label: "View Insights" },
  weekly_report: { route: "/(tabs)/dna", label: "View Report" },
  muse: { route: "/(tabs)/", label: "Open Muse", action: "open_muse" },
  milestone: { route: "/(tabs)/dna", label: "View Progress" },
  re_engagement: { route: "/(tabs)/wardrobe", label: "Explore Looks" },
  confidence: { route: "/(tabs)/", label: "Analyze Outfit" },
  general: { route: "/notifications", label: "Open" },
};

function cta(category: string, label?: string) {
  const r = CATEGORY_ROUTES[category] ?? { route: "/notifications", label: "Open" };
  return { label: label ?? r.label, route: r.route, action: r.action as "navigate" | "open_muse" | undefined };
}

function prefsSnippet(ctx: UserContext): string {
  const p = ctx.stylePrefs as { favouriteColors?: string[]; styleVibes?: string[] };
  const parts: string[] = [];
  if (p.favouriteColors?.length) parts.push(`favourite colours: ${p.favouriteColors.join(", ")}`);
  if (p.styleVibes?.length) parts.push(`style vibes: ${p.styleVibes.join(", ")}`);
  return parts.join("; ");
}

export function generateDailyStylist(ctx: UserContext, dateKey: string): GeneratedNotification | null {
  if (ctx.wardrobe.totalItems < 2) return null;
  const tops = ctx.wardrobe.byCategory["Tops"] ?? 0;
  const bottoms = ctx.wardrobe.byCategory["Bottoms"] ?? 0;
  const favColor = (ctx.stylePrefs as { favouriteColors?: string[] }).favouriteColors?.[0] ?? ctx.wardrobe.colors[0] ?? "neutral";

  return {
    category: "daily_stylist",
    priority: "normal",
    title: "Muse picked today's outfit",
    subtitle: `Based on your wardrobe and ${favColor} tones`,
    body: `With ${tops} tops and ${bottoms} bottoms in your closet, a ${favColor} layered look is your strongest match today.`,
    ai_explanation: `I matched today's pick to your wardrobe balance and ${prefsSnippet(ctx) || "your recent style patterns"}.`,
    cta_primary: cta("daily_stylist"),
    deep_link: cta("daily_stylist"),
    fingerprint: `${ctx.userId}:daily_stylist:${dateKey}`,
    hero_gradient: { colors: ["#C9A84C44", "#080808"] },
  };
}

export function generateWardrobeInsight(ctx: UserContext, weekKey: string): GeneratedNotification | null {
  if (ctx.wardrobe.totalItems === 0) return null;
  const { oldestItem, byCategory, totalItems } = ctx.wardrobe;
  const shirts = byCategory["Tops"] ?? 0;
  const trousers = (byCategory["Bottoms"] ?? 0) + (byCategory["Dresses"] ?? 0);

  let title = "Wardrobe check-in";
  let body = `You own ${totalItems} pieces across your closet.`;
  if (oldestItem && oldestItem.daysSinceAdded > 30) {
    title = `You haven't worn ${oldestItem.name} lately`;
    body = `It's been ${oldestItem.daysSinceAdded} days since you added ${oldestItem.name}. Muse can style it fresh today.`;
  } else if (shirts > trousers * 3 && trousers < 3) {
    title = "Your wardrobe needs more bottoms";
    body = `You own ${shirts} tops but only ${trousers} bottoms. Adding versatile trousers unlocks dozens of combos.`;
  }

  return {
    category: "wardrobe",
    priority: "normal",
    title,
    body,
    subtitle: "Closet intelligence",
    ai_explanation: "I analysed category balance and item age in your wardrobe to surface this insight.",
    cta_primary: cta("wardrobe"),
    deep_link: cta("wardrobe"),
    fingerprint: `${ctx.userId}:wardrobe:${weekKey}`,
    hero_gradient: { colors: ["#34D39933", "#080808"] },
  };
}

export function generateClosetInsights(ctx: UserContext, weekKey: string): GeneratedNotification | null {
  if (ctx.wardrobe.totalItems < 3 && ctx.analyses.count < 2) return null;
  const topColor = ctx.wardrobe.colors[0] ?? "neutral";
  const utilScore = Math.min(100, Math.round((ctx.analyses.count / Math.max(ctx.wardrobe.totalItems, 1)) * 40 + 20));

  return {
    category: "closet_insights",
    priority: "low",
    title: "Closet insights this week",
    subtitle: `Utilization score: ${utilScore}%`,
    body: `Your most represented colour is ${topColor}. You've analysed ${ctx.analyses.count} looks with an average score of ${ctx.analyses.avgRating.toFixed(1)}.`,
    ai_explanation: "Weekly wardrobe and analysis cross-check to show how you're actually wearing your closet.",
    cta_primary: cta("closet_insights"),
    deep_link: cta("closet_insights"),
    fingerprint: `${ctx.userId}:closet_insights:${weekKey}`,
    hero_gradient: { colors: ["#F472B633", "#080808"] },
  };
}

export function generateMuseMessage(ctx: UserContext, weekKey: string): GeneratedNotification | null {
  if (ctx.wardrobe.totalItems < 2) return null;
  const combos = Math.max(3, ctx.wardrobe.totalItems * 2);
  return {
    category: "muse",
    priority: "normal",
    title: "Muse has a suggestion",
    subtitle: `${combos} outfit combinations found`,
    body: ctx.wardrobe.oldestItem
      ? `I noticed you rarely reach for your ${ctx.wardrobe.oldestItem.name}. Want me to style it?`
      : "Need help planning tomorrow's outfit? I can build it from your wardrobe.",
    ai_explanation: "Muse proactively scans underused items and untapped wardrobe combinations.",
    cta_primary: cta("muse"),
    deep_link: cta("muse"),
    fingerprint: `${ctx.userId}:muse:${weekKey}`,
    hero_gradient: { colors: ["#C9A84C33", "#080808"] },
  };
}

export function generateConfidence(ctx: UserContext): GeneratedNotification | null {
  if (ctx.analyses.count < 5) return null;
  const topCat = ctx.analyses.topCategories[0] ?? "your go-to looks";
  return {
    category: "confidence",
    priority: "normal",
    title: "Confidence boost",
    subtitle: `${topCat} scores highest for you`,
    body: `Your analysed looks average ${ctx.analyses.avgRating.toFixed(1)}/10. Lean into ${topCat} today for your best scores.`,
    ai_explanation: "Based on your analysis history, these styles consistently earn your highest ratings.",
    cta_primary: cta("confidence"),
    deep_link: cta("confidence"),
    fingerprint: `${ctx.userId}:confidence:monthly`,
    hero_gradient: { colors: ["#4ADE8033", "#080808"] },
  };
}

export function generateWeeklyReport(ctx: UserContext, weekKey: string): GeneratedNotification | null {
  if (ctx.analyses.count < 1) return null;
  return {
    category: "weekly_report",
    priority: "normal",
    title: "Your weekly style report",
    subtitle: `Avg score: ${ctx.analyses.avgRating.toFixed(1)}`,
    body: `This week: ${ctx.analyses.count} looks analysed, best score ${ctx.analyses.bestRating.toFixed(1)}. Tap to see your full breakdown.`,
    ai_explanation: "Sunday summary of your style scores, categories, and wardrobe activity.",
    cta_primary: cta("weekly_report"),
    deep_link: cta("weekly_report"),
    fingerprint: `${ctx.userId}:weekly_report:${weekKey}`,
    hero_gradient: { colors: ["#C9A84C44", "#1a1a1a"] },
  };
}

export function generateReEngagement(ctx: UserContext): GeneratedNotification | null {
  const days = ctx.daysInactive;
  if (days < 3) return null;
  const tier = days >= 30 ? 30 : days >= 14 ? 14 : days >= 7 ? 7 : 3;
  const combos = Math.max(5, ctx.wardrobe.totalItems * 3);

  const copy: Record<number, { title: string; body: string }> = {
    3: { title: "Your wardrobe misses you", body: `I found ${combos} outfit combinations you haven't tried yet.` },
    7: { title: "12 new looks waiting", body: "Your closet has untapped potential. Let Muse help you style something fresh." },
    14: { title: "Style streak at risk", body: "You were building great momentum. One quick analysis can restart your streak." },
    30: { title: "Welcome back, stylist", body: "A lot has changed in your wardrobe. Let's rediscover your best looks together." },
  };

  const c = copy[tier];
  return {
    category: "re_engagement",
    priority: tier >= 14 ? "high" : "normal",
    title: c.title,
    body: c.body,
    subtitle: `${days} days since your last visit`,
    ai_explanation: `Personalised comeback message based on ${ctx.wardrobe.totalItems} wardrobe items and your style history.`,
    cta_primary: cta("re_engagement"),
    deep_link: cta("re_engagement"),
    fingerprint: `${ctx.userId}:re_engagement:inactive_${tier}d`,
    hero_gradient: { colors: ["#C9A84C33", "#080808"] },
  };
}

export function generateMilestone(ctx: UserContext, threshold: number, type: "analyses" | "wardrobe"): GeneratedNotification | null {
  const count = type === "analyses" ? ctx.analyses.count : ctx.wardrobe.totalItems;
  if (count < threshold) return null;

  const titles: Record<number, string> = {
    1: "First look analysed!",
    10: "10 analyses milestone",
    50: "50 outfit analyses",
    100: "100 wardrobe items",
  };

  return {
    category: "milestone",
    priority: "normal",
    title: titles[threshold] ?? "Milestone reached",
    body: type === "analyses"
      ? "You're building a real style profile. Your DNA is getting sharper."
      : "That's a serious collection. Muse can unlock even more combinations.",
    subtitle: "Achievement unlocked",
    ai_explanation: "Celebrating your style journey progress.",
    cta_primary: cta("milestone"),
    deep_link: cta("milestone"),
    fingerprint: `${ctx.userId}:milestone:threshold_${threshold}`,
    hero_gradient: { colors: ["#FBBF2433", "#080808"] },
    metadata: { threshold, type },
  };
}

/**
 * General / broadcast-style announcement (app update, tip, engagement).
 * Pass store URL (or "store") + action "external" to open Play Store / App Store.
 */
export function generateGeneralAnnouncement(opts: {
  userId: string;
  title: string;
  body: string;
  subtitle?: string;
  fingerprintKey: string;
  ctaLabel?: string;
  /** App route, absolute URL, or "store" for Play/App Store listing */
  ctaRoute?: string;
  external?: boolean;
  priority?: NotificationPriority;
}): GeneratedNotification {
  const route = opts.ctaRoute ?? "/notifications";
  const external = opts.external === true || route === "store" || /^https?:\/\//i.test(route);
  const primary = {
    label: opts.ctaLabel ?? (external ? "Update App" : "Open"),
    route,
    action: (external ? "external" : "navigate") as "external" | "navigate",
  };

  return {
    category: "general",
    priority: opts.priority ?? "normal",
    title: opts.title,
    subtitle: opts.subtitle ?? "StyleSense",
    body: opts.body,
    ai_explanation: "General announcement for all StyleSense users.",
    cta_primary: primary,
    deep_link: primary,
    fingerprint: `${opts.userId}:general:${opts.fingerprintKey}`,
    hero_gradient: { colors: ["#94A3B844", "#080808"] },
    metadata: { kind: "general" },
  };
}

export const PROMPT_TEMPLATES: Record<string, string> = {
  daily_stylist: "Generate a morning outfit notification using wardrobe counts, favourite colours, and weather context.",
  wardrobe: "Generate a wardrobe intelligence alert about unworn items or category imbalance.",
  closet_insights: "Summarise wardrobe utilization, top colours, and analysis scores.",
  weekly_report: "Create a Sunday weekly style report with avg score, best outfit, and improvement tip.",
  re_engagement: "Write a warm, personalised comeback message referencing untapped wardrobe combinations.",
  muse: "Write a proactive Muse message suggesting outfit help or underused items.",
  confidence: "Highlight the user's highest-scoring colours and styles with an encouraging tone.",
  general: "Write a short app announcement (update available, tip, or engagement nudge).",
};
