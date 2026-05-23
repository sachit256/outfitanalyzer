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

async function cacheLocally(kind: PhotoKind, uri: string): Promise<string> {
  const fileName = FILE_NAMES[kind];
  if (Platform.OS === "web") {
    const dataUrl = uri.startsWith("data:")
      ? uri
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
          img.src = uri;
        });
    await AsyncStorage.setItem(LOCAL_KEYS[kind], dataUrl);
    return dataUrl;
  }

  const dest = `${FileSystem.cacheDirectory}${fileName}`;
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
  await AsyncStorage.setItem(LOCAL_KEYS[kind], dest);
  return dest;
}

async function clearLocalCache(kind: PhotoKind): Promise<void> {
  await AsyncStorage.multiRemove([LOCAL_KEYS[kind], VERSION_KEYS[kind]]);
  if (Platform.OS !== "web") {
    try {
      await FileSystem.deleteAsync(`${FileSystem.cacheDirectory}${FILE_NAMES[kind]}`, {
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
  if (error || !signed?.signedUrl) return null;
  return signed.signedUrl;
}

async function downloadToLocal(path: string, kind: PhotoKind): Promise<string | null> {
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

  const finalDest = `${FileSystem.cacheDirectory}${FILE_NAMES[kind]}`;
  const tmpDest = `${FileSystem.cacheDirectory}${FILE_NAMES[kind]}.tmp`;

  try {
    const { uri } = await FileSystem.downloadAsync(signedUrl, tmpDest);
    await FileSystem.copyAsync({ from: uri, to: finalDest });
    await FileSystem.deleteAsync(tmpDest, { idempotent: true });
    return finalDest;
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
  const patch: Record<string, unknown> = {
    id: userId,
    updated_at: new Date().toISOString(),
  };

  if (kind === "avatar") {
    patch.avatar_path = path;
    patch.avatar_url = url;
    patch.avatar_updated_at = updatedAt;
  } else {
    patch.reference_photo_path = path;
    patch.reference_photo_url = url;
    patch.reference_photo_updated_at = updatedAt;
    patch.profile_photo_path = path;
    patch.profile_photo_url = url;
    patch.profile_photo_updated_at = updatedAt;
  }

  const { id: _id, ...updateFields } = patch;
  const { error } = await supabase.from("profiles").update(updateFields).eq("id", userId);
  if (error) console.warn("[ProfilePhotos] update:", error.message);
}

/** Saves locally first, then uploads. Returns the stable local URI for UI. */
export async function saveUserPhoto(kind: PhotoKind, uri: string): Promise<string> {
  const localUri = await cacheLocally(kind, uri);
  await AsyncStorage.setItem(LOCAL_KEYS[kind], localUri);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return localUri;

  const path = storagePathForUser(user.id, kind);
  const updatedAt = new Date().toISOString();

  try {
    const body = await uriToUploadBody(uri);
    const { error: uploadErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, body, { upsert: true, contentType: "image/jpeg" });
    if (uploadErr) {
      console.warn("[ProfilePhotos] upload:", uploadErr.message);
      return localUri;
    }

    const signedUrl = await signedUrlForPath(path);
    await upsertPhotoFields(user.id, kind, path, signedUrl, updatedAt);
    await AsyncStorage.setItem(VERSION_KEYS[kind], updatedAt);

    if (kind === "reference") {
      await AsyncStorage.setItem(LEGACY_LOCAL_KEY, localUri);
      await AsyncStorage.setItem(LEGACY_VERSION_KEY, updatedAt);
    }
  } catch (e) {
    console.warn("[ProfilePhotos] save failed:", e);
  }

  return localUri;
}

export async function loadUserPhoto(
  kind: PhotoKind,
  onCloudUpdate?: (uri: string) => void,
): Promise<string | null> {
  let local = await AsyncStorage.getItem(LOCAL_KEYS[kind]);
  if (!local && kind === "reference") {
    local = await AsyncStorage.getItem(LEGACY_LOCAL_KEY);
  }

  void (async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const row = await fetchProfileRow(user.id);
      if (!row) return;

      const cloudPath = pathForKind(row, kind);
      if (!cloudPath) return;

      const remoteVersion = versionForKind(row, kind) ?? "";
      const cachedVersion = await AsyncStorage.getItem(VERSION_KEYS[kind]);
      const versionChanged = !!remoteVersion && cachedVersion !== remoteVersion;

      let resolved = await AsyncStorage.getItem(LOCAL_KEYS[kind]);
      if (!resolved || versionChanged) {
        const downloaded = await downloadToLocal(cloudPath, kind);
        if (!downloaded) return;
        resolved = downloaded;
        await AsyncStorage.setItem(LOCAL_KEYS[kind], resolved);
        if (remoteVersion) await AsyncStorage.setItem(VERSION_KEYS[kind], remoteVersion);
        if (kind === "reference") {
          await AsyncStorage.setItem(LEGACY_LOCAL_KEY, resolved);
          await AsyncStorage.setItem(LEGACY_VERSION_KEY, remoteVersion);
        }
        onCloudUpdate?.(resolved);
      }
    } catch (e) {
      console.warn("[ProfilePhotos] sync:", e);
    }
  })();

  return local;
}

export async function deleteUserPhoto(kind: PhotoKind): Promise<void> {
  await clearLocalCache(kind);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const path = storagePathForUser(user.id, kind);
  try {
    await supabase.storage.from(BUCKET).remove([path]);
    await upsertPhotoFields(user.id, kind, null, null, new Date().toISOString());
    if (kind === "reference") {
      const legacy = `${user.id}/${LEGACY_FILE}`;
      await supabase.storage.from(BUCKET).remove([legacy]);
      await AsyncStorage.multiRemove([LEGACY_LOCAL_KEY, LEGACY_VERSION_KEY]);
    }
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
    await clearLocalCache(kind);
    return null;
  }

  const uri = await downloadToLocal(path, kind);
  if (!uri) return null;

  await AsyncStorage.setItem(LOCAL_KEYS[kind], uri);
  const version = versionForKind(row, kind);
  if (version) await AsyncStorage.setItem(VERSION_KEYS[kind], version);
  if (kind === "reference") {
    await AsyncStorage.setItem(LEGACY_LOCAL_KEY, uri);
    if (version) await AsyncStorage.setItem(LEGACY_VERSION_KEY, version);
  }
  return uri;
}

/** @deprecated Use saveUserPhoto('reference', uri) */
export async function saveProfilePhoto(uri: string): Promise<void> {
  return saveUserPhoto("reference", uri);
}

/** @deprecated Use loadUserPhoto('reference') */
export async function loadProfilePhoto(
  onCloudUpdate?: (uri: string) => void,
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
