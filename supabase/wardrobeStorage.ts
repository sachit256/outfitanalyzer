import { supabase } from "./client";

// ─── Constants ────────────────────────────────────────────────────────────────

const BUCKET  = "wardrobe-images";
/** One-year signed URL — refreshed on every app focus, so expiry is a safety net only. */
const EXPIRY  = 365 * 24 * 3600;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Convert a base64 data URL to a Blob suitable for Supabase Storage upload.
 * Falls back to JPEG if the MIME type cannot be parsed.
 */
function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(",");
  const mime   = header.match(/:(.*?);/)?.[1] ?? "image/jpeg";
  const binary = atob(b64);
  const bytes  = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Upload a wardrobe image to Supabase Storage.
 *
 * @param scanId   Unique identifier for this scan (shared by all items in the
 *                 same scan so the image is only stored once per photo).
 * @param dataUrl  Base64 data URL of the image.
 * @returns        `{ signedUrl, path }` on success, or `null` on failure.
 */
export async function uploadWardrobeImage(
  scanId: string,
  dataUrl: string,
): Promise<{ signedUrl: string; path: string } | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  try {
    const blob = dataUrlToBlob(dataUrl);
    const path = `${session.user.id}/${scanId}.jpg`;

    const { error: uploadErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, blob, { upsert: true, contentType: "image/jpeg" });

    if (uploadErr) throw uploadErr;

    const { data: signed, error: signErr } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, EXPIRY);

    if (signErr || !signed?.signedUrl) throw signErr ?? new Error("No signed URL");

    return { signedUrl: signed.signedUrl, path };
  } catch (e) {
    console.warn("[WardrobeStorage] Upload failed:", e);
    return null;
  }
}

/**
 * Delete a wardrobe image from Supabase Storage.
 * Call only when no other wardrobe item references the same path.
 */
export async function deleteWardrobeImage(path: string): Promise<void> {
  try {
    const { error } = await supabase.storage.from(BUCKET).remove([path]);
    if (error) console.warn("[WardrobeStorage] Delete failed:", error.message);
  } catch (e) {
    console.warn("[WardrobeStorage] Delete error:", e);
  }
}

/**
 * Generate a fresh 1-year signed URL for an existing storage path.
 * Returns `null` if the session is missing or the request fails.
 */
export async function refreshWardrobeSignedUrl(path: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, EXPIRY);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  } catch {
    return null;
  }
}
