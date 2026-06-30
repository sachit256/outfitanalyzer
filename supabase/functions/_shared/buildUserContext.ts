import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import type { UserContext } from "./notificationTypes.ts";

export async function buildUserContext(
  admin: SupabaseClient,
  userId: string,
): Promise<UserContext> {
  const [profileRes, wardrobeRes, analysesRes, premiumRes, prefsRes] = await Promise.all([
    admin.from("profiles").select("full_name, style_preferences, last_active_at, timezone").eq("id", userId).maybeSingle(),
    admin.from("wardrobe_items").select("name, category, color, added_at").eq("user_id", userId),
    admin.from("saved_analyses").select("overall_rating, style_category, analysis_json, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
    admin.from("premium_orders").select("id").eq("user_id", userId).eq("status", "paid").limit(1),
    admin.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle(),
  ]);

  const items = wardrobeRes.data ?? [];
  const byCategory: Record<string, number> = {};
  const colors: string[] = [];
  let oldestItem: UserContext["wardrobe"]["oldestItem"];

  for (const item of items) {
    byCategory[item.category] = (byCategory[item.category] ?? 0) + 1;
    if (item.color) colors.push(item.color);
    const days = Math.floor((Date.now() - new Date(item.added_at).getTime()) / 86400000);
    if (!oldestItem || days > oldestItem.daysSinceAdded) {
      oldestItem = { name: item.name, daysSinceAdded: days };
    }
  }

  const analyses = analysesRes.data ?? [];
  const ratings = analyses.map(a => Number(a.overall_rating)).filter(n => !Number.isNaN(n));
  const avgRating = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;

  const catCounts: Record<string, number> = {};
  for (const a of analyses) {
    if (a.style_category) catCounts[a.style_category] = (catCounts[a.style_category] ?? 0) + 1;
  }
  const topCategories = Object.entries(catCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c);

  const lastActive = profileRes.data?.last_active_at ?? null;
  const daysInactive = lastActive
    ? Math.floor((Date.now() - new Date(lastActive).getTime()) / 86400000)
    : 999;

  return {
    userId,
    name: profileRes.data?.full_name ?? "Stylist",
    isPremium: (premiumRes.data?.length ?? 0) > 0,
    timezone: prefsRes.data?.timezone ?? profileRes.data?.timezone ?? "Asia/Kolkata",
    stylePrefs: (profileRes.data?.style_preferences as Record<string, unknown>) ?? {},
    wardrobe: { totalItems: items.length, byCategory, colors: [...new Set(colors)].slice(0, 8), oldestItem },
    analyses: {
      count: analyses.length,
      avgRating,
      bestRating: ratings.length ? Math.max(...ratings) : 0,
      topCategories,
      topColors: [],
    },
    lastActiveAt: lastActive,
    daysInactive,
  };
}

export async function refreshAiContext(admin: SupabaseClient, userId: string): Promise<void> {
  const ctx = await buildUserContext(admin, userId);
  await admin.from("notification_ai_context").upsert({
    user_id: userId,
    context_json: ctx,
    refreshed_at: new Date().toISOString(),
  });
}

export async function refreshAllAiContexts(admin: SupabaseClient): Promise<number> {
  const { data: users } = await admin.from("profiles").select("id").limit(500);
  let count = 0;
  for (const u of users ?? []) {
    await refreshAiContext(admin, u.id);
    count++;
  }
  return count;
}
