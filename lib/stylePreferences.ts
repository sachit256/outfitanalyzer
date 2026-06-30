import AsyncStorage from "@react-native-async-storage/async-storage";

export const STYLE_PREFS_KEY = "style_preferences_v1";

export type StylePreferences = {
  styleVibes:      string[];
  favouriteColors: string[];
  occasions:       string[];
  budget:          string;
  fitPreference:   string;
};

export const DEFAULT_PREFS: StylePreferences = {
  styleVibes:      [],
  favouriteColors: [],
  occasions:       [],
  budget:          "",
  fitPreference:   "",
};

export const STYLE_VIBES = [
  "Casual", "Streetwear", "Formal", "Bohemian", "Minimalist",
  "Classic Elegance", "Dark Academia", "Sporty", "Y2K / Retro", "Maximalist",
];

export const COLOUR_OPTIONS: { label: string; hex: string }[] = [
  { label: "Black",  hex: "#1a1a1a" },
  { label: "White",  hex: "#e8e8e0" },
  { label: "Navy",   hex: "#1b2a4a" },
  { label: "Beige",  hex: "#d4b896" },
  { label: "Grey",   hex: "#888888" },
  { label: "Brown",  hex: "#7b5230" },
  { label: "Red",    hex: "#cc3333" },
  { label: "Pink",   hex: "#e8799a" },
  { label: "Green",  hex: "#3a7d4a" },
  { label: "Blue",   hex: "#3a6ea5" },
  { label: "Purple", hex: "#7b4fa6" },
  { label: "Gold",   hex: "#c9a84c" },
];

export const OCCASION_OPTIONS = [
  "Everyday", "Work / Office", "Date Night", "Weekend", "Formal Events", "Gym / Active",
];

export const BUDGET_OPTIONS = [
  "Budget-Friendly", "Mid-Range", "High-End", "Luxury",
];

export const FIT_OPTIONS = [
  "Fitted", "Relaxed / Oversized", "Tailored", "Flowy", "Streetwear / Baggy",
];

export async function loadStylePreferences(): Promise<StylePreferences> {
  try {
    const raw = await AsyncStorage.getItem(STYLE_PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export async function saveStylePreferences(prefs: StylePreferences): Promise<void> {
  await AsyncStorage.setItem(STYLE_PREFS_KEY, JSON.stringify(prefs));
  await syncStylePreferencesToSupabase(prefs);
}

export async function syncStylePreferencesToSupabase(prefs: StylePreferences): Promise<void> {
  try {
    const { supabase } = await import("@/supabase");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
      .from("profiles")
      .update({ style_preferences: prefs })
      .eq("id", user.id);
  } catch {
    // non-blocking
  }
}

export function hasPreferences(prefs: StylePreferences): boolean {
  return (
    prefs.styleVibes.length > 0 ||
    prefs.favouriteColors.length > 0 ||
    prefs.occasions.length > 0 ||
    !!prefs.budget ||
    !!prefs.fitPreference
  );
}

export function buildPrefsPromptSnippet(prefs: StylePreferences): string {
  const parts: string[] = [];
  if (prefs.styleVibes.length)      parts.push(`Preferred style vibes: ${prefs.styleVibes.join(", ")}`);
  if (prefs.favouriteColors.length) parts.push(`Favourite colours: ${prefs.favouriteColors.join(", ")}`);
  if (prefs.occasions.length)       parts.push(`Usual occasions: ${prefs.occasions.join(", ")}`);
  if (prefs.budget)                 parts.push(`Budget range: ${prefs.budget}`);
  if (prefs.fitPreference)          parts.push(`Fit preference: ${prefs.fitPreference}`);
  if (!parts.length) return "";
  return `\n\nPersonal style profile (use this to personalise all feedback and suggestions):\n${parts.map(p => `- ${p}`).join("\n")}`;
}
