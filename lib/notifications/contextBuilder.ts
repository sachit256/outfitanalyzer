import AsyncStorage from "@react-native-async-storage/async-storage";
import { loadStylePreferences, buildPrefsPromptSnippet } from "@/lib/stylePreferences";
import { supabase } from "@/supabase";

const DNA_KEY = "style_dna_history";
const WARDROBE_KEY = "wardrobe_items";

export interface WardrobeSummary {
  totalItems: number;
  byCategory: Record<string, number>;
  colors: string[];
  oldestItem?: { name: string; daysSinceAdded: number };
}

export interface DnaSummary {
  totalAnalyses: number;
  avgRating: number;
  bestRating: number;
  worstRating: number;
  topColors: string[];
  streak: number;
  recentCategories: string[];
}

export interface NotificationUserContext {
  userId: string;
  name: string;
  isPremium: boolean;
  stylePrefsSnippet: string;
  wardrobe: WardrobeSummary;
  dna: DnaSummary;
  lastActiveAt: string | null;
  timezone: string;
}

export async function buildClientUserContext(userId: string): Promise<NotificationUserContext> {
  const [prefs, wardrobeRaw, dnaRaw, profileRes, premiumRes] = await Promise.all([
    loadStylePreferences(),
    AsyncStorage.getItem(WARDROBE_KEY),
    AsyncStorage.getItem(DNA_KEY),
    supabase.from("profiles").select("full_name, last_active_at, timezone").eq("id", userId).maybeSingle(),
    supabase.from("premium_orders").select("id").eq("user_id", userId).eq("status", "paid").limit(1),
  ]);

  const wardrobeItems: Array<{ name: string; category: string; color: string; addedAt: string }> =
    wardrobeRaw ? JSON.parse(wardrobeRaw) : [];

  const dnaHistory: Array<{ date: string; rating: number; category: string; color_analysis?: string }> =
    dnaRaw ? JSON.parse(dnaRaw) : [];

  const byCategory: Record<string, number> = {};
  const colors: string[] = [];
  let oldestItem: WardrobeSummary["oldestItem"];

  for (const item of wardrobeItems) {
    byCategory[item.category] = (byCategory[item.category] ?? 0) + 1;
    if (item.color) colors.push(item.color);
    const days = Math.floor((Date.now() - new Date(item.addedAt).getTime()) / 86400000);
    if (!oldestItem || days > oldestItem.daysSinceAdded) {
      oldestItem = { name: item.name, daysSinceAdded: days };
    }
  }

  const ratings = dnaHistory.map(h => h.rating).filter(Boolean);
  const avgRating = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;

  const colorCounts: Record<string, number> = {};
  for (const h of dnaHistory) {
    if (h.color_analysis) {
      const key = h.color_analysis.slice(0, 30);
      colorCounts[key] = (colorCounts[key] ?? 0) + 1;
    }
  }
  const topColors = Object.entries(colorCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([c]) => c);

  let streak = 0;
  const sorted = [...dnaHistory].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  let prev: Date | null = null;
  for (const entry of sorted) {
    const d = new Date(entry.date);
    if (!prev) { streak = 1; prev = d; continue; }
    const diffDays = Math.floor((prev.getTime() - d.getTime()) / 86400000);
    if (diffDays <= 1) { streak++; prev = d; }
    else break;
  }

  return {
    userId,
    name: profileRes.data?.full_name ?? "Stylist",
    isPremium: (premiumRes.data?.length ?? 0) > 0,
    stylePrefsSnippet: buildPrefsPromptSnippet(prefs),
    wardrobe: {
      totalItems: wardrobeItems.length,
      byCategory,
      colors: [...new Set(colors)].slice(0, 8),
      oldestItem,
    },
    dna: {
      totalAnalyses: dnaHistory.length,
      avgRating,
      bestRating: ratings.length ? Math.max(...ratings) : 0,
      worstRating: ratings.length ? Math.min(...ratings) : 0,
      topColors,
      streak,
      recentCategories: sorted.slice(0, 5).map(h => h.category),
    },
    lastActiveAt: profileRes.data?.last_active_at ?? null,
    timezone: profileRes.data?.timezone ?? "Asia/Kolkata",
  };
}

export async function touchLastActive(): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("profiles").update({ last_active_at: new Date().toISOString() }).eq("id", user.id);
  } catch {
    // non-blocking
  }
}
