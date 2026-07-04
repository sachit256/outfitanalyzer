import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/supabase";
import { DNA_KEY, DNA_OWNER_KEY, getCurrentAuthUserId } from "@/lib/userSession";

export type StyleDnaEntry = {
  date: string;
  rating: number;
  category: string;
  strengths: string[];
  color_analysis: string;
};

async function readLocalDnaAsync(): Promise<StyleDnaEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(DNA_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StyleDnaEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function rowToEntry(row: {
  overall_rating: number | null;
  style_category: string | null;
  analysis_json: Record<string, unknown>;
  created_at: string;
}): StyleDnaEntry {
  const json = row.analysis_json ?? {};
  const strengths = Array.isArray(json.strengths)
    ? (json.strengths as unknown[]).filter((s): s is string => typeof s === "string")
    : [];
  return {
    date: row.created_at,
    rating: typeof row.overall_rating === "number" ? row.overall_rating : 0,
    category: typeof row.style_category === "string" ? row.style_category : "",
    strengths,
    color_analysis: typeof json.color_analysis === "string" ? json.color_analysis : "",
  };
}

/** True when local DNA cache belongs to the signed-in user. */
export async function isDnaCacheForCurrentUser(): Promise<boolean> {
  const userId = await getCurrentAuthUserId();
  if (!userId) return false;
  const owner = await AsyncStorage.getItem(DNA_OWNER_KEY);
  return owner === userId;
}

async function listDnaFromCloud(userId: string): Promise<StyleDnaEntry[]> {
  const { data: rows, error } = await supabase
    .from("saved_analyses")
    .select("overall_rating, style_category, analysis_json, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (error) {
    console.warn("[StyleDNA] Cloud load failed:", error.message);
    return [];
  }
  return (rows ?? []).map(rowToEntry);
}

async function persistDnaCache(entries: StyleDnaEntry[], userId: string): Promise<void> {
  await Promise.all([
    AsyncStorage.setItem(DNA_KEY, JSON.stringify(entries)),
    AsyncStorage.setItem(DNA_OWNER_KEY, userId),
  ]);
}

/**
 * Load style DNA history — cloud-backed when signed in (from saved_analyses),
 * otherwise device-local AsyncStorage.
 */
export async function loadStyleDnaHistory(): Promise<StyleDnaEntry[]> {
  const userId = await getCurrentAuthUserId();

  if (userId) {
    const cloud = await listDnaFromCloud(userId);
    if (cloud.length > 0) {
      await persistDnaCache(cloud, userId);
      return cloud;
    }
    if (await isDnaCacheForCurrentUser()) {
      return readLocalDnaAsync();
    }
    return [];
  }

  return readLocalDnaAsync();
}

/** Append one analysis snapshot to local DNA cache (cloud row saved separately). */
export async function appendStyleDnaEntry(entry: StyleDnaEntry): Promise<void> {
  const history = await readLocalDnaAsync();
  history.push(entry);
  await AsyncStorage.setItem(DNA_KEY, JSON.stringify(history));
  const userId = await getCurrentAuthUserId();
  if (userId) {
    await AsyncStorage.setItem(DNA_OWNER_KEY, userId);
  }
}

/** Drop DNA cache from another account after sign-in / account switch. */
export async function discardStaleDnaCache(): Promise<void> {
  if (await isDnaCacheForCurrentUser()) return;
  await AsyncStorage.multiRemove([DNA_KEY, DNA_OWNER_KEY]);
}
