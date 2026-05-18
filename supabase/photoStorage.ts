import { supabase } from "./client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";

// ─── Constants ───────────────────────────────────────────────────────────────
const BUCKET         = "profile-photos";
const LOCAL_KEY      = "my_profile_photo"; // file:// path (native) or data: URI (web)
const PATH_META      = "profile_photo_path";
const PROFILE_FILE   = "profile.jpg";
const SIGNED_URL_TTL = 60 * 60; // 1 hour

/** Bumps on each load — stale background syncs skip UI updates (avoids repeat Supabase work). */
let profilePhotoLoadGeneration = 0;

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

/** Web: URI → JPEG Blob. Native: URI → Uint8Array (RN-safe upload). */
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

/** Cache locally — file URI on native (iOS-friendly), data URL on web. */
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
    // content:// and ph:// (Android/iOS) — copyAsync fails; read as base64 instead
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

/** Download cloud photo → displayable URI (signed URL + file on native). */
async function downloadProfilePhoto(path: string): Promise<string | null> {
  const { data: signed, error: signErr } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL);

  if (signErr || !signed?.signedUrl) {
    console.warn("[PhotoStorage] Signed URL error:", signErr?.message);
    return null;
  }

  if (Platform.OS === "web") {
    try {
      const res = await fetch(signed.signedUrl);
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
    const { uri } = await FileSystem.downloadAsync(signed.signedUrl, dest);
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

async function resolvePhotoPath(userId: string): Promise<string | null> {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const metaPath = user.user_metadata?.[PATH_META] as string | undefined;
  if (metaPath) return metaPath;

  // Fallback: standard path if metadata was not refreshed after upload
  const defaultPath = storagePathForUser(userId);
  const { data: listed } = await supabase.storage.from(BUCKET).list(userId, { limit: 10 });
  if (listed?.some((f) => f.name === PROFILE_FILE)) {
    if (!metaPath) {
      await supabase.auth.updateUser({ data: { [PATH_META]: defaultPath } });
      await supabase.auth.refreshSession();
    }
    return defaultPath;
  }
  return null;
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

  try {
    const body = await uriToUploadBody(uri);
    const { error: uploadErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, body, { upsert: true, contentType: "image/jpeg" });

    if (uploadErr) {
      console.warn("[PhotoStorage] Upload error:", uploadErr.message);
      return;
    }

    const { error: metaErr } = await supabase.auth.updateUser({
      data: { [PATH_META]: path },
    });
    if (metaErr) {
      console.warn("[PhotoStorage] Metadata update error:", metaErr.message);
    } else {
      await supabase.auth.refreshSession();
    }

    await AsyncStorage.setItem(LOCAL_KEY, localUri);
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

      const photoPath = await resolvePhotoPath(user.id);
      if (!photoPath) return;
      if (generation !== profilePhotoLoadGeneration) return;

      const cloudUri = await downloadProfilePhoto(photoPath);
      if (!cloudUri) return;
      if (generation !== profilePhotoLoadGeneration) return;

      await AsyncStorage.setItem(LOCAL_KEY, cloudUri);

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
  await AsyncStorage.removeItem(LOCAL_KEY);

  if (Platform.OS !== "web") {
    try {
      await FileSystem.deleteAsync(`${FileSystem.cacheDirectory}${PROFILE_FILE}`, {
        idempotent: true,
      });
    } catch {
      /* ignore */
    }
  }

  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) return;

  try {
    const photoPath =
      (user.user_metadata?.[PATH_META] as string | undefined) ??
      storagePathForUser(user.id);

    await supabase.storage.from(BUCKET).remove([photoPath]);
    await supabase.auth.updateUser({ data: { [PATH_META]: null } });
    await supabase.auth.refreshSession();
  } catch (e) {
    console.warn("[PhotoStorage] Cloud delete failed:", e);
  }
}
