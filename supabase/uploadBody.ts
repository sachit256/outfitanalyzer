import { Platform } from "react-native";

/** Decode base64 (no Blob) — works on React Native Hermes. */
function dataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.includes(",") ? dataUrl.split(",")[1]! : dataUrl;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Body for `supabase.storage.upload`.
 * RN does not support `new Blob([Uint8Array])`; upload raw bytes instead.
 */
export function dataUrlToUploadBody(
  dataUrl: string,
  mime = "image/jpeg",
): Blob | Uint8Array {
  const bytes = dataUrlToBytes(dataUrl);
  if (Platform.OS === "web") {
    return new Blob([bytes], { type: mime });
  }
  return bytes;
}
