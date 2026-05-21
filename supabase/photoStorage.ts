import { supabase } from "./client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";

// ─── Constants ───────────────────────────────────────────────────────────────
const BUCKET         = "profile-photos";
const LOCAL_KEY      = "my_profile_photo";
const PHOTO_VERSION_KEY = "my_profile_photo_version";
const PATH_META      = "profile_photo_path";
const PROFILE_FILE   = "profile.jpg";
const SIGNED_URL_TTL = 60 * 60;

let profilePhotoLoadGeneration = 0;

export type ProfileRow = {
  id: string;
  profile_photo_url: string | null;
  profile_photo_path: string | null;
  profile_photo_updated_at: string | null;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function storagePathForUser(userId: string): string {
  return `${userId}/${PROFILE_FILE}`;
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

async function cacheProfilePhotoLocally(uri: string): Promise<string> {
  if (Platform.OS === "web") {
    const dataUrl = await uriToDataUrlWeb(uri);
    await AsyncStorage.setItem(LOCAL_KEY, dataUrl);
    return dataUrl;
  }

  const dest = `${FileSystem.cacheDirectory}${PROFILE_FILE}`;
  if (uri.startsWith("file://")) {
    await FileSystem.copyAsync({ from: uri, to: dest });
  } else if (uri.startsWith("data:")) {
    const b64 = uri.split(",")[1] ?? "";
    await FileSystem.writeAsStringAsync(dest, b64, {
      encoding: FileSystem.EncodingType.Base64,
    });
  } else {
    const b64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    await FileSystem.writeAsStringAsync(dest, b64, {
      encoding: FileSystem.EncodingType.Base64,
    });
  }
  await AsyncStorage.setItem(LOCAL_KEY, dest);
  return dest;
}

async function uriToDataUrlWeb(uri: string): Promise<string> {
  if (uri.startsWith("data:")) return uri;
  return new Promise<string>((resolve, reject) => {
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
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = uri;
  });
}

async function clearLocalPhotoCache(): Promise<void> {
  await AsyncStorage.multiRemove([LOCAL_KEY, PHOTO_VERSION_KEY]);
  if (Platform.OS !== "web") {
    try {
      await FileSystem.deleteAsync(`${FileSystem.cacheDirectory}${PROFILE_FILE}`, {
        idempotent: true,
      });
    } catch {
      /* ignore */
    }
  }
}

async function signedUrlForPath(path: string): Promise<string | null> {
  const { data: signed, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL);
  if (error || !signed?.signedUrl) {
    console.warn("[PhotoStorage] Signed URL error:", error?.message);
    return null;
  }
  return signed.signedUrl;
}

/** Download cloud photo → displayable URI (file on native, data URL on web). */
async function downloadProfilePhoto(path: string): Promise<string | null> {
  const signedUrl = await signedUrlForPath(path);
  if (!signedUrl) return null;

  if (Platform.OS === "web") {
    try {
      const res = await fetch(signedUrl);
      if (!res.ok) return null;
      const blob = await res.blob();
      return await blobToDataUrl(blob);
    } catch (e) {
      console.warn("[PhotoStorage] Web fetch failed:", e);
      return null;
    }
  }

  try {
    const dest = `${FileSystem.cacheDirectory}${PROFILE_FILE}`;
    const { uri } = await FileSystem.downloadAsync(signedUrl, dest);
    return uri;
  } catch (e) {
    console.warn("[PhotoStorage] Native download failed:", e);
    return null;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function fetchProfileRow(userId: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, profile_photo_url, profile_photo_path, profile_photo_updated_at")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.warn("[PhotoStorage] Profile row fetch:", error.message);
    return null;
  }
  return data as ProfileRow | null;
}

async function upsertProfilePhotoFields(
  userId: string,
  fields: {
    profile_photo_path: string | null;
    profile_photo_url: string | null;
    profile_photo_updated_at: string | null;
  },
): Promise<void> {
  const updatedAt = new Date().toISOString();
  const { error } = await supabase.from("profiles").upsert({
    id: userId,
    profile_photo_path: fields.profile_photo_path,
    profile_photo_url: fields.profile_photo_url,
    profile_photo_updated_at: fields.profile_photo_updated_at,
    updated_at: updatedAt,
  });
  if (error) console.warn("[PhotoStorage] Profile upsert:", error.message);
}

async function resolvePhotoPath(userId: string): Promise<string | null> {
  const row = await fetchProfileRow(userId);
  if (row?.profile_photo_path) return row.profile_photo_path;

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const metaPath = user.user_metadata?.[PATH_META] as string | undefined;
  if (metaPath) return metaPath;

  const defaultPath = storagePathForUser(userId);
  const { data: listed } = await supabase.storage.from(BUCKET).list(userId, { limit: 10 });
  if (listed?.some((f) => f.name === PROFILE_FILE)) {
    return defaultPath;
  }
  return null;
}

async function syncFromProfileRow(
  userId: string,
  onCloudUpdate?: (uri: string) => void,
): Promise<string | null> {
  const row = await fetchProfileRow(userId);
  if (!row?.profile_photo_path) return null;

  const cachedVersion = await AsyncStorage.getItem(PHOTO_VERSION_KEY);
  const remoteVersion = row.profile_photo_updated_at ?? "";
  const versionChanged = !!remoteVersion && cachedVersion !== remoteVersion;

  if (versionChanged) {
    await clearLocalPhotoCache();
  }

  let local = await AsyncStorage.getItem(LOCAL_KEY);
  if (!local || versionChanged) {
    const downloaded = await downloadProfilePhoto(row.profile_photo_path);
    if (!downloaded) return local;
    local = downloaded;
    await AsyncStorage.setItem(LOCAL_KEY, local);
    if (remoteVersion) await AsyncStorage.setItem(PHOTO_VERSION_KEY, remoteVersion);
    onCloudUpdate?.(local);
    return local;
  }

  if (remoteVersion && cachedVersion !== remoteVersion) {
    await AsyncStorage.setItem(PHOTO_VERSION_KEY, remoteVersion);
  }

  return local;
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function saveProfilePhoto(uri: string): Promise<void> {
  let localUri: string;
  try {
    localUri = await cacheProfilePhotoLocally(uri);
  } catch (e) {
    console.warn("[PhotoStorage] Local cache write failed:", e);
    localUri = uri;
  }

  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) return;

  const path = storagePathForUser(user.id);
  const photoUpdatedAt = new Date().toISOString();

  try {
    const body = await uriToUploadBody(uri);
    const { error: uploadErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, body, { upsert: true, contentType: "image/jpeg" });

    if (uploadErr) {
      console.warn("[PhotoStorage] Upload error:", uploadErr.message);
      return;
    }

    const signedUrl = await signedUrlForPath(path);

    await upsertProfilePhotoFields(user.id, {
      profile_photo_path: path,
      profile_photo_url: signedUrl,
      profile_photo_updated_at: photoUpdatedAt,
    });

    const { error: metaErr } = await supabase.auth.updateUser({
      data: { [PATH_META]: path },
    });
    if (metaErr) {
      console.warn("[PhotoStorage] Metadata update error:", metaErr.message);
    } else {
      await supabase.auth.refreshSession();
    }

    await AsyncStorage.setItem(LOCAL_KEY, localUri);
    await AsyncStorage.setItem(PHOTO_VERSION_KEY, photoUpdatedAt);
  } catch (e) {
    console.warn("[PhotoStorage] Cloud save failed:", e);
  }
}

export async function loadProfilePhoto(
  onCloudUpdate?: (uri: string) => void,
  onSyncComplete?: () => void,
): Promise<string | null> {
  const local = await AsyncStorage.getItem(LOCAL_KEY);
  const generation = ++profilePhotoLoadGeneration;

  (async () => {
    try {
      const { data: { user }, error: userErr } = await supabase.auth.getUser();
      if (userErr || !user) return;
      if (generation !== profilePhotoLoadGeneration) return;

      const synced = await syncFromProfileRow(user.id, onCloudUpdate);
      if (synced && synced !== local) {
        onCloudUpdate?.(synced);
        return;
      }

      const photoPath = await resolvePhotoPath(user.id);
      if (!photoPath) return;
      if (generation !== profilePhotoLoadGeneration) return;

      const cloudUri = await downloadProfilePhoto(photoPath);
      if (!cloudUri) return;
      if (generation !== profilePhotoLoadGeneration) return;

      const version = new Date().toISOString();
      await AsyncStorage.setItem(LOCAL_KEY, cloudUri);
      await AsyncStorage.setItem(PHOTO_VERSION_KEY, version);
      await upsertProfilePhotoFields(user.id, {
        profile_photo_path: photoPath,
        profile_photo_url: await signedUrlForPath(photoPath),
        profile_photo_updated_at: version,
      });

      if (cloudUri !== local) {
        onCloudUpdate?.(cloudUri);
      }
    } catch (e) {
      console.warn("[PhotoStorage] Cloud sync failed:", e);
    } finally {
      if (generation === profilePhotoLoadGeneration) {
        onSyncComplete?.();
      }
    }
  })();

  return local;
}

export async function deleteProfilePhoto(): Promise<void> {
  await clearLocalPhotoCache();

  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) return;

  try {
    const photoPath =
      (user.user_metadata?.[PATH_META] as string | undefined) ??
      storagePathForUser(user.id);

    await supabase.storage.from(BUCKET).remove([photoPath]);
    await supabase.auth.updateUser({ data: { [PATH_META]: null } });
    await supabase.auth.refreshSession();

    await upsertProfilePhotoFields(user.id, {
      profile_photo_path: null,
      profile_photo_url: null,
      profile_photo_updated_at: new Date().toISOString(),
    });
  } catch (e) {
    console.warn("[PhotoStorage] Cloud delete failed:", e);
  }
}

/** Subscribe to profile photo changes from other devices (requires profiles migration + realtime). */
export function subscribeProfilePhotoChanges(
  userId: string,
  onChange: (row: ProfileRow) => void,
): () => void {
  const channel = supabase
    .channel(`profile-photo-${userId}`)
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

export async function applyRemoteProfilePhotoUpdate(row: ProfileRow): Promise<string | null> {
  if (!row.profile_photo_path) {
    await clearLocalPhotoCache();
    return null;
  }

  await clearLocalPhotoCache();
  const uri = await downloadProfilePhoto(row.profile_photo_path);
  if (!uri) return null;

  await AsyncStorage.setItem(LOCAL_KEY, uri);
  if (row.profile_photo_updated_at) {
    await AsyncStorage.setItem(PHOTO_VERSION_KEY, row.profile_photo_updated_at);
  }
  return uri;
}
