import { supabase } from "./client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

// ─── Constants ───────────────────────────────────────────────────────────────
const BUCKET    = "profile-photos";
const LOCAL_KEY = "my_profile_photo";   // cached base64 / signed-URL
const PATH_META = "profile_photo_path"; // key inside Supabase user_metadata

// ─── Image conversion helpers ─────────────────────────────────────────────────

/** Convert a local URI → JPEG Blob (for upload). */
async function uriToJpegBlob(uri: string): Promise<Blob> {
  if (Platform.OS === "web") {
    return new Promise<Blob>((resolve, reject) => {
      const img = new (window as any).Image() as HTMLImageElement;
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX    = 1024;
        const scale  = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width  = Math.round(img.naturalWidth  * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) { reject(new Error("No canvas context")); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error("toBlob failed"));
        }, "image/jpeg", 0.85);
      };
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = uri;
    });
  }
  // Native — fetch() returns a blob-compatible Response
  const res = await fetch(uri);
  return res.blob();
}

/** Convert a local URI → base64 data-URI (for local cache). */
async function uriToBase64(uri: string): Promise<string> {
  if (uri.startsWith("data:")) return uri;
  if (Platform.OS === "web") {
    return new Promise<string>((resolve, reject) => {
      const img = new (window as any).Image() as HTMLImageElement;
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX    = 1024;
        const scale  = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width  = Math.round(img.naturalWidth  * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) { reject(new Error("No canvas context")); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = uri;
    });
  }
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.responseType = "blob";
    xhr.onload = () => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror  = reject;
      reader.readAsDataURL(xhr.response);
    };
    xhr.onerror = () => reject(new Error("XHR failed"));
    xhr.open("GET", uri);
    xhr.send();
  });
}

/** Convert a Blob → base64 data-URI. */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror  = reject;
    reader.readAsDataURL(blob);
  });
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Save a profile photo.
 *
 * Steps:
 * 1. Encode to base64 and write to AsyncStorage immediately (instant local cache).
 * 2. Upload the JPEG blob to Supabase Storage.
 * 3. Pin the storage path in Supabase user_metadata so it survives on every
 *    device/browser — no migration step needed for cross-device recovery.
 */
export async function saveProfilePhoto(uri: string): Promise<void> {
  // ── 1. Local cache ───────────────────────────────────────────────────────
  try {
    const base64 = await uriToBase64(uri);
    await AsyncStorage.setItem(LOCAL_KEY, base64);
  } catch (e) {
    console.warn("[PhotoStorage] Local cache write failed:", e);
  }

  // ── 2. Cloud upload ──────────────────────────────────────────────────────
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) return;

  try {
    const blob = await uriToJpegBlob(uri);
    const path = `${user.id}/profile.jpg`;

    const { error: uploadErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, blob, { upsert: true, contentType: "image/jpeg" });

    if (uploadErr) {
      console.warn("[PhotoStorage] Upload error:", uploadErr.message);
      return;
    }

    // ── 3. Pin path in user metadata ───────────────────────────────────────
    //    This lets any device retrieve the photo after a fresh login, even
    //    if AsyncStorage has been cleared.
    await supabase.auth.updateUser({ data: { [PATH_META]: path } });
  } catch (e) {
    console.warn("[PhotoStorage] Cloud save failed:", e);
  }
}

/**
 * Load the profile photo — always returns immediately with the local cache
 * and triggers a background cloud-sync that calls `onCloudUpdate` when done.
 *
 * Uses `getUser()` (not `getSession()`) so `user_metadata.profile_photo_path`
 * is read from the Auth server — the persisted JWT can omit or stale metadata.
 *
 * Usage:
 *   const local = await loadProfilePhoto(
 *     (uri) => setProfilePhoto(uri),
 *     () => setPhotoSyncing(false),
 *   );
 */
export async function loadProfilePhoto(
  onCloudUpdate?: (uri: string) => void,
  onSyncComplete?: () => void,
): Promise<string | null> {
  // ── Phase 1: instant local cache ──────────────────────────────────────────
  const local = await AsyncStorage.getItem(LOCAL_KEY);

  // ── Phase 2: background cloud sync ───────────────────────────────────────
  (async () => {
    try {
      const { data: { user }, error: userErr } = await supabase.auth.getUser();
      if (userErr || !user) return;

      const photoPath: string | undefined = user.user_metadata?.[PATH_META];
      if (!photoPath) return;

      const { data: fileData, error: dlErr } = await supabase.storage
        .from(BUCKET)
        .download(photoPath);

      if (dlErr || !fileData) {
        console.warn("[PhotoStorage] Download error:", dlErr?.message ?? "no data");
        return;
      }

      const base64 = await blobToBase64(fileData);
      if (!base64) return;

      await AsyncStorage.setItem(LOCAL_KEY, base64);

      if (base64 !== local) {
        onCloudUpdate?.(base64);
      }
    } catch (e) {
      console.warn("[PhotoStorage] Cloud sync failed:", e);
    } finally {
      onSyncComplete?.();
    }
  })();

  return local;
}

/**
 * Delete the profile photo from AsyncStorage, Supabase Storage, and
 * user_metadata.
 */
export async function deleteProfilePhoto(): Promise<void> {
  await AsyncStorage.removeItem(LOCAL_KEY);

  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) return;

  try {
    const photoPath: string | undefined = user.user_metadata?.[PATH_META];

    if (photoPath) {
      await supabase.storage.from(BUCKET).remove([photoPath]);
    }
    await supabase.auth.updateUser({ data: { [PATH_META]: null } });
  } catch (e) {
    console.warn("[PhotoStorage] Cloud delete failed:", e);
  }
}
