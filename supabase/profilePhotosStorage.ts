import { supabase } from "./client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";

const BUCKET = "profile-photos";
const SIGNED_URL_TTL = 60 * 60;

export type PhotoKind = "avatar" | "reference";

const LOCAL_KEYS: Record<PhotoKind, string> = {
  avatar: "profile_avatar_local",
  reference: "profile_reference_local",
};

const VERSION_KEYS: Record<PhotoKind, string> = {
  avatar: "profile_avatar_version",
  reference: "profile_reference_version",
};

const FILE_NAMES: Record<PhotoKind, string> = {
  avatar: "avatar.jpg",
  reference: "reference.jpg",
};

const LEGACY_FILE = "profile.jpg";
const LEGACY_LOCAL_KEY = "my_profile_photo";
const LEGACY_VERSION_KEY = "my_profile_photo_version";

/** Binds local photo cache to the signed-in Supabase user id. */
export const PROFILE_PHOTOS_OWNER_KEY = "profile_photos_owner";

function cacheFilePath(userId: string, kind: PhotoKind, version = "current"): string {
  return `${FileSystem.cacheDirectory}profile_${userId}_${kind}_${version}.jpg`;
}

function stripUriQuery(uri: string): string {
  const q = uri.indexOf("?");
  return q >= 0 ? uri.slice(0, q) : uri;
}

function withCacheBust(uri: string, version: string): string {
  if (uri.startsWith("data:")) return uri;
  const base = stripUriQuery(uri);
  return `${base}?v=${encodeURIComponent(version)}`;
}

function legacyCacheFilePath(userId: string): string {
  return `${FileSystem.cacheDirectory}profile_${userId}_${LEGACY_FILE}`;
}

export type ProfileRow = {
  id: string;
  profile_photo_url: string | null;
  profile_photo_path: string | null;
  profile_photo_updated_at: string | null;
  avatar_url: string | null;
  avatar_path: string | null;
  avatar_updated_at: string | null;
  reference_photo_url: string | null;
  reference_photo_path: string | null;
  reference_photo_updated_at: string | null;
};

function storagePathForUser(userId: string, kind: PhotoKind): string {
  return `${userId}/${FILE_NAMES[kind]}`;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function uriToUploadBody(uri: string): Promise<Blob | Uint8Array> {
  if (Platform.OS === "web") {
    return new Promise<Blob>((resolve, reject) => {
      const img = new (window as any).Image() as HTMLImageElement;
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX = 1024;
        const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("No canvas context"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))),
          "image/jpeg",
          0.85,
        );
      };
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = uri;
    });
  }

  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return base64ToUint8Array(base64);
}

async function cacheLocally(userId: string, kind: PhotoKind, uri: string): Promise<string> {
  const version = `${Date.now()}`;
  const sourceUri = stripUriQuery(uri);

  if (Platform.OS === "web") {
    const dataUrl = sourceUri.startsWith("data:")
      ? sourceUri
      : await new Promise<string>((resolve, reject) => {
          const img = new (window as any).Image() as HTMLImageElement;
          img.crossOrigin = "anonymous";
          img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              reject(new Error("No canvas"));
              return;
            }
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL("image/jpeg", 0.85));
          };
          img.onerror = () => reject(new Error("Image load failed"));
          img.src = sourceUri;
        });
    await AsyncStorage.setItem(LOCAL_KEYS[kind], dataUrl);
    return dataUrl;
  }

  const dest = cacheFilePath(userId, kind, version);
  const prev = await AsyncStorage.getItem(LOCAL_KEYS[kind]);

  if (sourceUri.startsWith("file://") || sourceUri.startsWith(FileSystem.cacheDirectory ?? "file://")) {
    await FileSystem.copyAsync({ from: sourceUri, to: dest });
  } else if (sourceUri.startsWith("data:")) {
    const b64 = sourceUri.split(",")[1] ?? "";
    await FileSystem.writeAsStringAsync(dest, b64, {
      encoding: FileSystem.EncodingType.Base64,
    });
  } else {
    const b64 = await FileSystem.readAsStringAsync(sourceUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    await FileSystem.writeAsStringAsync(dest, b64, {
      encoding: FileSystem.EncodingType.Base64,
    });
  }

  // Unique path every save so Image caches refresh. Clean up previous file.
  if (prev) {
    const prevPath = stripUriQuery(prev);
    if (prevPath !== dest && prevPath.startsWith(FileSystem.cacheDirectory ?? "")) {
      await FileSystem.deleteAsync(prevPath, { idempotent: true }).catch(() => {});
    }
  }

  const displayUri = withCacheBust(dest, version);
  await AsyncStorage.setItem(LOCAL_KEYS[kind], displayUri);
  return displayUri;
}

async function clearLocalCache(userId: string, kind: PhotoKind): Promise<void> {
  const prev = await AsyncStorage.getItem(LOCAL_KEYS[kind]);
  await AsyncStorage.multiRemove([LOCAL_KEYS[kind], VERSION_KEYS[kind]]);
  if (Platform.OS !== "web") {
    try {
      if (prev) {
        await FileSystem.deleteAsync(stripUriQuery(prev), { idempotent: true });
      }
      // Also clear any legacy fixed-name cache file.
      await FileSystem.deleteAsync(cacheFilePath(userId, kind), {
        idempotent: true,
      });
      await FileSystem.deleteAsync(
        `${FileSystem.cacheDirectory}profile_${userId}_${FILE_NAMES[kind]}`,
        { idempotent: true },
      );
    } catch {
      /* ignore */
    }
  }
}

/** Remove all profile photo AsyncStorage keys and cached files for the current session. */
export async function clearProfilePhotoSessionCache(): Promise<void> {
  const owner = await AsyncStorage.getItem(PROFILE_PHOTOS_OWNER_KEY);
  await AsyncStorage.multiRemove([
    LOCAL_KEYS.avatar,
    LOCAL_KEYS.reference,
    VERSION_KEYS.avatar,
    VERSION_KEYS.reference,
    LEGACY_LOCAL_KEY,
    LEGACY_VERSION_KEY,
    PROFILE_PHOTOS_OWNER_KEY,
  ]);

  if (Platform.OS === "web") return;

  const base = FileSystem.cacheDirectory;
  if (!base) return;

  const paths = [
  ...(["avatar", "reference"] as PhotoKind[]).map((k) =>
    owner ? cacheFilePath(owner, k) : null,
  ),
    owner ? legacyCacheFilePath(owner) : null,
    `${base}avatar.jpg`,
    `${base}reference.jpg`,
    `${base}profile.jpg`,
  ].filter(Boolean) as string[];

  // Also wipe any versioned profile_* cache files for this owner.
  if (owner) {
    try {
      const entries = await FileSystem.readDirectoryAsync(base);
      for (const name of entries) {
        if (name.startsWith(`profile_${owner}_`)) {
          paths.push(`${base}${name}`);
        }
      }
    } catch {
      /* ignore */
    }
  }

  await Promise.all(
    paths.map((p) => FileSystem.deleteAsync(p, { idempotent: true }).catch(() => {})),
  );
}

let ownerLock: Promise<void> | null = null;

async function ensurePhotoCacheOwner(userId: string): Promise<void> {
  const owner = await AsyncStorage.getItem(PROFILE_PHOTOS_OWNER_KEY);
  if (owner === userId) return;

  // Serialize owner switches — parallel avatar+reference loads used to clear each other.
  if (!ownerLock) {
    ownerLock = (async () => {
      try {
        const current = await AsyncStorage.getItem(PROFILE_PHOTOS_OWNER_KEY);
        if (current === userId) return;
        await clearProfilePhotoSessionCache();
        await AsyncStorage.setItem(PROFILE_PHOTOS_OWNER_KEY, userId);
      } finally {
        ownerLock = null;
      }
    })();
  }
  await ownerLock;

  const after = await AsyncStorage.getItem(PROFILE_PHOTOS_OWNER_KEY);
  if (after !== userId) {
    await clearProfilePhotoSessionCache();
    await AsyncStorage.setItem(PROFILE_PHOTOS_OWNER_KEY, userId);
  }
}

async function signedUrlForPath(path: string): Promise<string | null> {
  const { data: signed, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL);
  if (error || !signed?.signedUrl) {
    if (__DEV__ && error) console.warn("[ProfilePhotos] signedUrl:", path, error.message);
    return null;
  }
  return signed.signedUrl;
}

async function downloadToLocal(
  userId: string,
  path: string,
  kind: PhotoKind,
): Promise<string | null> {
  const signedUrl = await signedUrlForPath(path);
  if (!signedUrl) return null;

  if (Platform.OS === "web") {
    try {
      const res = await fetch(signedUrl);
      if (!res.ok) return null;
      const blob = await res.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  const version = `${Date.now()}`;
  const finalDest = cacheFilePath(userId, kind, version);
  const tmpDest = `${finalDest}.tmp`;
  const prev = await AsyncStorage.getItem(LOCAL_KEYS[kind]);

  try {
    const { uri } = await FileSystem.downloadAsync(signedUrl, tmpDest);
    await FileSystem.copyAsync({ from: uri, to: finalDest });
    await FileSystem.deleteAsync(tmpDest, { idempotent: true });
    if (prev) {
      const prevPath = stripUriQuery(prev);
      if (prevPath !== finalDest) {
        await FileSystem.deleteAsync(prevPath, { idempotent: true }).catch(() => {});
      }
    }
    return withCacheBust(finalDest, version);
  } catch {
    await FileSystem.deleteAsync(tmpDest, { idempotent: true }).catch(() => {});
    return null;
  }
}

async function fetchProfileRow(userId: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, profile_photo_url, profile_photo_path, profile_photo_updated_at, " +
      "avatar_url, avatar_path, avatar_updated_at, " +
      "reference_photo_url, reference_photo_path, reference_photo_updated_at",
    )
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as ProfileRow;
}

/** Public wrapper — used by ProfileContext to rehydrate after sign-in. */
export async function fetchProfileRowForUser(userId: string): Promise<ProfileRow | null> {
  return fetchProfileRow(userId);
}

function pathForKind(row: ProfileRow, kind: PhotoKind): string | null {
  if (kind === "avatar") return row.avatar_path;
  return row.reference_photo_path ?? row.profile_photo_path;
}

function versionForKind(row: ProfileRow, kind: PhotoKind): string | null {
  if (kind === "avatar") return row.avatar_updated_at;
  return row.reference_photo_updated_at ?? row.profile_photo_updated_at;
}

async function upsertPhotoFields(
  userId: string,
  kind: PhotoKind,
  path: string | null,
  url: string | null,
  updatedAt: string | null,
): Promise<void> {
  // Single Profile photo: always write all column sets to the same path so
  // older app builds that still read reference_photo_* / profile_photo_* work.
  await upsertCanonicalPhotoFields(userId, path, url, updatedAt);
  void kind;
}

/** Canonical Profile photo columns — avatar is source of truth; others mirror it. */
async function upsertCanonicalPhotoFields(
  userId: string,
  path: string | null,
  url: string | null,
  updatedAt: string | null,
): Promise<void> {
  const patch: Record<string, unknown> = {
    id: userId,
    updated_at: new Date().toISOString(),
    avatar_path: path,
    avatar_url: url,
    avatar_updated_at: updatedAt,
    reference_photo_path: path,
    reference_photo_url: url,
    reference_photo_updated_at: updatedAt,
    profile_photo_path: path,
    profile_photo_url: url,
    profile_photo_updated_at: updatedAt,
  };

  const { error } = await supabase.from("profiles").upsert(patch, { onConflict: "id" });
  if (error) console.warn("[ProfilePhotos] upsert:", error.message);
}

/** Probe storage for a known path; returns path if the object exists. */
async function storageObjectExists(path: string): Promise<boolean> {
  const signed = await signedUrlForPath(path);
  return !!signed;
}

/**
 * Rehydrate a photo after local cache wipe (sign-out).
 * Uses profile row paths, or falls back to conventional storage keys, then
 * repairs the profiles row so future launches restore correctly.
 */
export async function hydrateUserPhoto(
  kind: PhotoKind,
  row: ProfileRow | null,
  userId: string,
): Promise<string | null> {
  await ensurePhotoCacheOwner(userId);

  const local = await AsyncStorage.getItem(LOCAL_KEYS[kind]);
  if (local) {
    if (Platform.OS === "web" || local.startsWith("data:")) return local;
    const info = await FileSystem.getInfoAsync(stripUriQuery(local)).catch(() => null);
    if (info && "exists" in info && info.exists) return local;
  }

  let path = row ? pathForKind(row, kind) : null;
  let version = row ? versionForKind(row, kind) : null;

  if (!path) {
    const candidates =
      kind === "avatar"
        ? [storagePathForUser(userId, "avatar")]
        : [
            storagePathForUser(userId, "reference"),
            `${userId}/${LEGACY_FILE}`,
          ];
    for (const candidate of candidates) {
      if (await storageObjectExists(candidate)) {
        path = candidate;
        version = new Date().toISOString();
        const url = await signedUrlForPath(candidate);
        await upsertPhotoFields(userId, kind, candidate, url, version);
        break;
      }
    }
  }

  if (!path) return null;

  const downloaded = await downloadToLocal(userId, path, kind);
  if (downloaded) {
    await AsyncStorage.setItem(LOCAL_KEYS[kind], downloaded);
    if (version) await AsyncStorage.setItem(VERSION_KEYS[kind], version);
    if (kind === "reference") {
      await AsyncStorage.setItem(LEGACY_LOCAL_KEY, downloaded);
      if (version) await AsyncStorage.setItem(LEGACY_VERSION_KEY, version);
    }
    return downloaded;
  }

  // Last resort: show a fresh signed URL (works even if file cache write fails).
  const remoteUrl = await signedUrlForPath(path);
  if (remoteUrl) {
    if (__DEV__) console.warn("[ProfilePhotos] using remote signed URL for", kind);
    return remoteUrl;
  }
  return null;
}

/** Shown once after migrating off the old Avatar + AI Reference dual-photo setup. */
export const PROFILE_SINGLE_PHOTO_NOTICE_KEY = "profile_single_photo_notice_v1";

async function markSinglePhotoNoticePending(): Promise<void> {
  const current = await AsyncStorage.getItem(PROFILE_SINGLE_PHOTO_NOTICE_KEY);
  if (current === "shown") return;
  await AsyncStorage.setItem(PROFILE_SINGLE_PHOTO_NOTICE_KEY, "pending");
}

/**
 * Single Profile photo: one file at `{userId}/avatar.jpg`.
 * DB still mirrors path into reference_photo_* / profile_photo_* so older
 * clients that read those columns keep working until users update.
 */
export async function saveUserPhoto(_kind: PhotoKind, uri: string): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  await ensurePhotoCacheOwner(user.id);
  const localUri = await cacheLocally(user.id, "avatar", uri);
  await AsyncStorage.setItem(LOCAL_KEYS.avatar, localUri);
  // Keep reference local key in sync for any leftover readers in this build.
  await AsyncStorage.setItem(LOCAL_KEYS.reference, localUri);
  await AsyncStorage.setItem(LEGACY_LOCAL_KEY, localUri);

  const updatedAt = new Date().toISOString();
  const avatarPath = storagePathForUser(user.id, "avatar");
  const orphanPaths = [
    storagePathForUser(user.id, "reference"),
    `${user.id}/${LEGACY_FILE}`,
  ];

  try {
    const body = await uriToUploadBody(stripUriQuery(localUri));
    const { error: uploadErr } = await supabase.storage
      .from(BUCKET)
      .upload(avatarPath, body, { upsert: true, contentType: "image/jpeg" });

    if (uploadErr) {
      console.warn("[ProfilePhotos] upload:", uploadErr.message);
      await upsertCanonicalPhotoFields(user.id, avatarPath, null, updatedAt);
      return localUri;
    }

    const signedUrl = await signedUrlForPath(avatarPath);
    await upsertCanonicalPhotoFields(user.id, avatarPath, signedUrl, updatedAt);
    await AsyncStorage.setItem(VERSION_KEYS.avatar, updatedAt);
    await AsyncStorage.setItem(VERSION_KEYS.reference, updatedAt);
    await AsyncStorage.setItem(LEGACY_VERSION_KEY, updatedAt);

    // Drop orphan dual-era files (best-effort).
    await supabase.storage.from(BUCKET).remove(orphanPaths).catch(() => {});
  } catch (e) {
    console.warn("[ProfilePhotos] save failed:", e);
  }

  return localUri;
}

/** Prefer Avatar, fall back to Reference path — single Profile photo resolution. */
export function resolveUnifiedPhoto(
  avatarUri: string | null | undefined,
  referenceUri: string | null | undefined,
): string | null {
  return avatarUri || referenceUri || null;
}

/** Hydrate canonical avatar; migrate legacy reference/profile.jpg when needed. */
export async function hydrateUnifiedProfilePhoto(
  row: ProfileRow | null,
  userId: string,
): Promise<string | null> {
  const avatarPath = storagePathForUser(userId, "avatar");
  const referencePath = storagePathForUser(userId, "reference");
  const legacyPath = `${userId}/${LEGACY_FILE}`;

  const avatar = await hydrateUserPhoto("avatar", row, userId);
  if (avatar) {
    await AsyncStorage.setItem(LOCAL_KEYS.reference, avatar);
    await AsyncStorage.setItem(LEGACY_LOCAL_KEY, avatar);

    const refDbPath = row?.reference_photo_path ?? row?.profile_photo_path;
    if (refDbPath && refDbPath !== avatarPath) {
      await markSinglePhotoNoticePending();
      const signed = await signedUrlForPath(avatarPath);
      await upsertCanonicalPhotoFields(
        userId,
        avatarPath,
        signed,
        row?.avatar_updated_at ?? new Date().toISOString(),
      );
      await supabase.storage
        .from(BUCKET)
        .remove([refDbPath, referencePath, legacyPath].filter((p, i, arr) => arr.indexOf(p) === i))
        .catch(() => {});
    }
    return avatar;
  }

  // No avatar yet — try legacy reference / profile.jpg and promote.
  const reference = await hydrateUserPhoto("reference", row, userId);
  if (!reference) return null;

  await markSinglePhotoNoticePending();
  try {
    const promoted = await saveUserPhoto("avatar", reference);
    return promoted;
  } catch (e) {
    console.warn("[ProfilePhotos] migrate reference→avatar failed:", e);
    await AsyncStorage.setItem(LOCAL_KEYS.avatar, reference);
    return reference;
  }
}

const photoLoadGeneration: Record<PhotoKind, number> = {
  avatar: 0,
  reference: 0,
};

export async function loadUserPhoto(
  kind: PhotoKind,
  onCloudUpdate?: (uri: string | null) => void,
): Promise<string | null> {
  // Always resolve through the unified Profile photo.
  const generation = ++photoLoadGeneration.avatar;
  void kind;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  await ensurePhotoCacheOwner(user.id);

  const row = await fetchProfileRow(user.id);
  const local = await hydrateUnifiedProfilePhoto(row, user.id);
  if (local && generation === photoLoadGeneration.avatar) {
    onCloudUpdate?.(local);
  }
  return local;
}

/** Clears the single Profile photo (and any leftover dual-era files). */
export async function deleteUserPhoto(_kind?: PhotoKind): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  await clearLocalCache(user.id, "avatar");
  await clearLocalCache(user.id, "reference");
  await AsyncStorage.multiRemove([LEGACY_LOCAL_KEY, LEGACY_VERSION_KEY]);

  const avatarPath = storagePathForUser(user.id, "avatar");
  const referencePath = storagePathForUser(user.id, "reference");
  const legacy = `${user.id}/${LEGACY_FILE}`;
  const clearedAt = new Date().toISOString();

  try {
    await supabase.storage.from(BUCKET).remove([avatarPath, referencePath, legacy]);
    await upsertCanonicalPhotoFields(user.id, null, null, clearedAt);
  } catch (e) {
    console.warn("[ProfilePhotos] delete:", e);
  }
}

export function subscribeProfileRowChanges(
  userId: string,
  onChange: (row: ProfileRow) => void,
): () => void {
  const channel = supabase
    .channel(`profile-row-${userId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "profiles",
        filter: `id=eq.${userId}`,
      },
      (payload) => {
        if (payload.new) onChange(payload.new as ProfileRow);
      },
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function applyRemotePhotoUpdate(
  kind: PhotoKind,
  row: ProfileRow,
): Promise<string | null> {
  const path = pathForKind(row, kind);
  if (!path) {
    await clearLocalCache(row.id, kind);
    return null;
  }

  const version = versionForKind(row, kind);
  const cachedVersion = await AsyncStorage.getItem(VERSION_KEYS[kind]);
  const local = await AsyncStorage.getItem(LOCAL_KEYS[kind]);

  // Local save already wrote this version — don't re-download and clobber UI.
  if (local && version && cachedVersion === version) {
    return local;
  }

  const uri = await downloadToLocal(row.id, path, kind);
  if (!uri) return local;

  await AsyncStorage.setItem(LOCAL_KEYS[kind], uri);
  if (version) await AsyncStorage.setItem(VERSION_KEYS[kind], version);
  if (kind === "reference") {
    await AsyncStorage.setItem(LEGACY_LOCAL_KEY, uri);
    if (version) await AsyncStorage.setItem(LEGACY_VERSION_KEY, version);
  }
  return uri;
}

/** @deprecated Use saveUserPhoto — writes canonical avatar.jpg */
export async function saveProfilePhoto(uri: string): Promise<void> {
  await saveUserPhoto("avatar", uri);
}

/** @deprecated Use loadUserPhoto('reference') */
export async function loadProfilePhoto(
  onCloudUpdate?: (uri: string | null) => void,
  onSyncComplete?: () => void,
): Promise<string | null> {
  const local = await loadUserPhoto("reference", onCloudUpdate);
  onSyncComplete?.();
  return local;
}

/** @deprecated Use deleteUserPhoto('reference') */
export async function deleteProfilePhoto(): Promise<void> {
  return deleteUserPhoto("reference");
}

export async function applyRemoteProfilePhotoUpdate(row: ProfileRow): Promise<string | null> {
  return applyRemotePhotoUpdate("reference", row);
}

export function subscribeProfilePhotoChanges(
  userId: string,
  onChange: (row: ProfileRow) => void,
): () => void {
  return subscribeProfileRowChanges(userId, onChange);
}
