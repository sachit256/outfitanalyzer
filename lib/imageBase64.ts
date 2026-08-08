import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";

const MAX_EDGE = 1024;

function dataUrlFromBase64(b64: string, mime = "image/jpeg"): string {
  return `data:${mime};base64,${b64}`;
}

async function readNativeUriAsDataUrl(uri: string): Promise<string> {
  const b64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return dataUrlFromBase64(b64);
}

async function downloadHttpUriAsDataUrl(uri: string): Promise<string> {
  const dest = `${FileSystem.cacheDirectory}b64_${Date.now()}.jpg`;
  try {
    let host = "";
    try {
      host = new URL(uri).hostname;
    } catch {
      /* ignore */
    }
    const headers: Record<string, string> = {
      Accept: "image/avif,image/webp,image/*,*/*;q=0.8",
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 " +
        "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    };
    if (/(^|\.)(myntassets|myntra)\.com$/i.test(host)) {
      headers.Referer = "https://www.myntra.com/";
    }

    const { uri: localUri, status, headers: resHeaders } = await FileSystem.downloadAsync(
      uri,
      dest,
      { headers },
    );
    if (status < 200 || status >= 300) {
      throw new Error(`Couldn't download outfit photo (${status}).`);
    }
    const contentType = String(
      resHeaders?.["Content-Type"] ?? resHeaders?.["content-type"] ?? "",
    );
    if (contentType && !contentType.startsWith("image/") && !contentType.includes("octet-stream")) {
      throw new Error("That link didn't return an outfit photo.");
    }
    const info = await FileSystem.getInfoAsync(localUri);
    if (!info.exists || (typeof info.size === "number" && info.size < 1024)) {
      throw new Error("Couldn't download a usable outfit photo from that link.");
    }
    return await readNativeUriAsDataUrl(localUri);
  } finally {
    await FileSystem.deleteAsync(dest, { idempotent: true }).catch(() => {});
  }
}

async function webUriToDataUrl(uri: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const img = new (window as any).Image() as HTMLImageElement;
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("No canvas context"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.75));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = uri;
  });
}

/**
 * Convert a local file, content, or remote image URI to a JPEG data URL for AI image APIs.
 * Uses expo-file-system on native (XHR/file:// is unreliable on Android).
 */
export async function uriToDataUrl(uri: string): Promise<string> {
  if (uri.startsWith("data:")) return uri;

  if (Platform.OS === "web") {
    return webUriToDataUrl(uri);
  }

  if (uri.startsWith("http://") || uri.startsWith("https://")) {
    return downloadHttpUriAsDataUrl(uri);
  }

  return readNativeUriAsDataUrl(uri);
}
