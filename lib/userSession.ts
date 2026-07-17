import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";
import { supabase } from "@/supabase";
import { HAIR_GENDER_KEY } from "@/lib/hairTryOn";
import { STYLE_PREFS_KEY } from "@/lib/stylePreferences";
import { clearCreditsCache } from "@/lib/aiCredits";

/** Cached wardrobe JSON — must match {@link WARDROBE_OWNER_KEY} for the signed-in user. */
export const WARDROBE_KEY = "wardrobe_items";
export const WARDROBE_OWNER_KEY = "wardrobe_cache_user_id";

export const AUTH_USER_KEY = "auth_user";
export const DNA_KEY = "style_dna_history";
export const DNA_OWNER_KEY = "style_dna_cache_user_id";

const NOTIF_LAST_SEEN_KEY = "notif_last_seen_v1";

const PROFILE_PHOTO_KEYS = [
  "profile_avatar_local",
  "profile_reference_local",
  "profile_avatar_version",
  "profile_reference_version",
  "my_profile_photo",
  "my_profile_photo_version",
] as const;

const PROFILE_PHOTO_FILES = ["avatar.jpg", "reference.jpg", "profile.jpg"] as const;

const USER_ASYNC_KEYS = [
  AUTH_USER_KEY,
  WARDROBE_KEY,
  WARDROBE_OWNER_KEY,
  DNA_KEY,
  DNA_OWNER_KEY,
  STYLE_PREFS_KEY,
  HAIR_GENDER_KEY,
  NOTIF_LAST_SEEN_KEY,
  ...PROFILE_PHOTO_KEYS,
] as const;

/** Current Supabase auth user id, if any. */
export async function getCurrentAuthUserId(): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.id ?? null;
}

/**
 * True when local wardrobe JSON belongs to the currently signed-in user.
 * Legacy caches without an owner are treated as stale.
 */
export async function isWardrobeCacheForCurrentUser(): Promise<boolean> {
  const userId = await getCurrentAuthUserId();
  if (!userId) return false;
  const owner = await AsyncStorage.getItem(WARDROBE_OWNER_KEY);
  return owner === userId;
}

/** Stamp wardrobe AsyncStorage with the active user (call whenever wardrobe JSON is written). */
export async function stampWardrobeCacheOwner(userId: string): Promise<void> {
  await AsyncStorage.setItem(WARDROBE_OWNER_KEY, userId);
}

/** Persist wardrobe JSON and bind it to the signed-in user. */
export async function persistWardrobeCache(
  items: unknown[],
  userId: string,
): Promise<void> {
  await Promise.all([
    AsyncStorage.setItem(WARDROBE_KEY, JSON.stringify(items)),
    stampWardrobeCacheOwner(userId),
  ]);
}

async function clearProfilePhotoFiles(): Promise<void> {
  if (Platform.OS === "web") return;
  const base = FileSystem.cacheDirectory;
  if (!base) return;
  await Promise.all(
    PROFILE_PHOTO_FILES.map((name) =>
      FileSystem.deleteAsync(`${base}${name}`, { idempotent: true }).catch(() => {}),
    ),
  );
}

/**
 * Remove all per-user local data. Call on sign-out and before a new account signs in.
 * Does not clear device-level keys (onboarding).
 */
export async function clearUserSessionData(): Promise<void> {
  await AsyncStorage.multiRemove([...USER_ASYNC_KEYS]);
  await clearCreditsCache();
  await clearProfilePhotoFiles();
}
