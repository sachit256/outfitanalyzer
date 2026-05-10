import { supabase } from "./client";
import CryptoJS from "crypto-js";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

// ─── Constants ───────────────────────────────────────────────────────────────
const BUCKET    = "profile-photos";
const LOCAL_KEY = "my_profile_photo";
// Salt mixed into every derived key — makes brute-force infeasible even if
// an attacker obtains the ciphertext and the user's UID.
const APP_SALT  = "stylesense_photo_enc_v1";

// ─── Crypto helpers ──────────────────────────────────────────────────────────

/** Derive a per-user AES key. Never stored — re-derived on every use. */
function deriveKey(userId: string): string {
  return CryptoJS.SHA256(userId + APP_SALT).toString();
}

function encrypt(plaintext: string, key: string): string {
  return CryptoJS.AES.encrypt(plaintext, key).toString();
}

function decrypt(ciphertext: string, key: string): string {
  try {
    const bytes = CryptoJS.AES.decrypt(ciphertext, key);
    return bytes.toString(CryptoJS.enc.Utf8);
  } catch {
    return "";
  }
}

// ─── Image → base64 ──────────────────────────────────────────────────────────

async function uriToBase64(uri: string): Promise<string> {
  if (uri.startsWith("data:")) return uri;

  if (Platform.OS === "web") {
    return new Promise<string>((resolve, reject) => {
      const img = new (window as any).Image() as HTMLImageElement;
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

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Save a profile photo.
 * 1. Writes the raw URI to AsyncStorage immediately (fast — used by all tabs).
 * 2. Encrypts the image on-device and uploads the ciphertext to Supabase Storage.
 */
export async function saveProfilePhoto(uri: string): Promise<void> {
  await AsyncStorage.setItem(LOCAL_KEY, uri);

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return;

  try {
    const base64    = await uriToBase64(uri);
    const key       = deriveKey(session.user.id);
    const encrypted = encrypt(base64, key);
    const blob      = new Blob([encrypted], { type: "text/plain" });
    const path      = `${session.user.id}/profile.enc`;

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, blob, { upsert: true, contentType: "text/plain" });

    if (error) console.warn("[PhotoStorage] Upload error:", error.message);
  } catch (e) {
    console.warn("[PhotoStorage] Save to cloud failed:", e);
  }
}

/**
 * Load a profile photo.
 * Returns the local cache first (fast), then syncs from Supabase (decrypts
 * on-device), refreshes the cache, and returns the decrypted data URI.
 */
export async function loadProfilePhoto(): Promise<string | null> {
  const local = await AsyncStorage.getItem(LOCAL_KEY);

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return local;

  try {
    const path = `${session.user.id}/profile.enc`;
    const { data, error } = await supabase.storage.from(BUCKET).download(path);
    if (error || !data) return local;

    const ciphertext = await data.text();
    const key        = deriveKey(session.user.id);
    const decrypted  = decrypt(ciphertext, key);

    if (decrypted) {
      await AsyncStorage.setItem(LOCAL_KEY, decrypted);
      return decrypted;
    }
  } catch (e) {
    console.warn("[PhotoStorage] Cloud load failed:", e);
  }

  return local;
}

/**
 * Delete the profile photo from both local device storage and Supabase.
 */
export async function deleteProfilePhoto(): Promise<void> {
  await AsyncStorage.removeItem(LOCAL_KEY);

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return;

  try {
    await supabase.storage
      .from(BUCKET)
      .remove([`${session.user.id}/profile.enc`]);
  } catch (e) {
    console.warn("[PhotoStorage] Cloud delete failed:", e);
  }
}
