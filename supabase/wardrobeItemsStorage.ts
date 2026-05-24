import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "./client";
import {
  isWardrobeCacheForCurrentUser,
  stampWardrobeCacheOwner,
  WARDROBE_KEY,
  WARDROBE_OWNER_KEY,
} from "@/lib/userSession";
import { refreshWardrobeSignedUrl } from "./wardrobeStorage";

/** DB row — snake_case matches Postgres columns. */
type WardrobeItemRow = {
  id: string;
  user_id: string;
  name: string;
  category: string;
  color: string;
  style: string;
  description: string;
  storage_path: string | null;
  scan_group_id: string | null;
  added_at: string;
};

export type CloudWardrobeItem = {
  id: string;
  name: string;
  category: string;
  color: string;
  style: string;
  description: string;
  imageUri: string;
  storagePath?: string;
  scanGroupId?: string;
  addedAt: string;
};

function rowToItem(row: WardrobeItemRow, imageUri: string): CloudWardrobeItem {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    color: row.color,
    style: row.style,
    description: row.description ?? "",
    imageUri,
    storagePath: row.storage_path ?? undefined,
    scanGroupId: row.scan_group_id ?? undefined,
    addedAt: row.added_at,
  };
}

function itemToRow(item: CloudWardrobeItem, userId: string): WardrobeItemRow {
  return {
    id: item.id,
    user_id: userId,
    name: item.name,
    category: item.category,
    color: item.color,
    style: item.style,
    description: item.description ?? "",
    storage_path: item.storagePath ?? null,
    scan_group_id: item.scanGroupId ?? null,
    added_at: item.addedAt,
  };
}

/** Fetch all wardrobe items for the signed-in user with fresh signed image URLs. */
export async function listWardrobeItemsFromCloud(): Promise<CloudWardrobeItem[]> {
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) return [];

  const { data: rows, error } = await supabase
    .from("wardrobe_items")
    .select("id, user_id, name, category, color, style, description, storage_path, scan_group_id, added_at")
    .eq("user_id", user.id)
    .order("added_at", { ascending: false });

  if (error) {
    console.warn("[WardrobeItems] List failed:", error.message);
    return [];
  }
  if (!rows?.length) return [];

  const uniquePaths = [
    ...new Set(rows.map((r) => r.storage_path).filter(Boolean) as string[]),
  ];
  const urlMap: Record<string, string> = {};
  await Promise.all(
    uniquePaths.map(async (path) => {
      const url = await refreshWardrobeSignedUrl(path);
      if (url) urlMap[path] = url;
    }),
  );

  return rows.map((row) => {
    const path = row.storage_path;
    const imageUri = path && urlMap[path] ? urlMap[path] : "";
    return rowToItem(row as WardrobeItemRow, imageUri);
  });
}

/** Upsert wardrobe rows (metadata only — image bytes stay in storage). */
export async function upsertWardrobeItemsToCloud(items: CloudWardrobeItem[]): Promise<void> {
  if (!items.length) return;
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) return;

  const rows = items.map((item) => itemToRow(item, user.id));
  const { error } = await supabase.from("wardrobe_items").upsert(rows, { onConflict: "id" });
  if (error) console.warn("[WardrobeItems] Upsert failed:", error.message);
}

/** After a scan image uploads, attach storage_path to every item in that batch. */
export async function updateWardrobeItemsStoragePath(
  itemIds: string[],
  storagePath: string,
): Promise<void> {
  if (!itemIds.length) return;
  const { error } = await supabase
    .from("wardrobe_items")
    .update({ storage_path: storagePath, updated_at: new Date().toISOString() })
    .in("id", itemIds);
  if (error) console.warn("[WardrobeItems] Storage path update failed:", error.message);
}

export async function deleteWardrobeItemsFromCloud(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const { error } = await supabase.from("wardrobe_items").delete().in("id", ids);
  if (error) console.warn("[WardrobeItems] Delete failed:", error.message);
}

/**
 * Merge local AsyncStorage wardrobe with Supabase for the signed-in user only.
 * - Never reuses another account's local cache (prevents cross-user leakage on shared devices).
 * - Pushes local-only items to the cloud only when the cache owner matches auth.uid().
 * - Returns cloud rows when present; otherwise returns an empty owned local cache.
 */
export async function mergeWardrobeWithCloud(
  localItems: CloudWardrobeItem[],
): Promise<CloudWardrobeItem[]> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return [];

  const userId = session.user.id;
  const cacheOwned = await isWardrobeCacheForCurrentUser();
  const safeLocal = cacheOwned ? localItems : [];

  let cloudItems = await listWardrobeItemsFromCloud();
  const cloudIds = new Set(cloudItems.map((i) => i.id));
  const toPush = safeLocal.filter((i) => !cloudIds.has(i.id));

  if (toPush.length > 0) {
    await upsertWardrobeItemsToCloud(toPush);
    cloudItems = await listWardrobeItemsFromCloud();
  }

  await stampWardrobeCacheOwner(userId);

  if (cloudItems.length > 0) return cloudItems;
  return safeLocal;
}

/** Drop wardrobe cache that belongs to a different user (e.g. after account switch). */
export async function discardStaleWardrobeCache(): Promise<void> {
  if (await isWardrobeCacheForCurrentUser()) return;
  await AsyncStorage.multiRemove([WARDROBE_KEY, WARDROBE_OWNER_KEY]);
}
