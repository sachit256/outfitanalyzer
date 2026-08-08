import { Image, Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";

/** Fraction of width occupied by the Rork toolkit watermark (bottom-right). */
export const RORK_WM_CROP_RIGHT = 0.1;

/** Fraction of height occupied by the Rork toolkit watermark (bottom-right). */
export const RORK_WM_CROP_BOTTOM = 0.085;

/** @deprecated Prefer stripRorkWatermark — kept for WatermarkSafeImage overlay sizing. */
export const RORK_WM_SCALE_X = 1 / (1 - RORK_WM_CROP_RIGHT);
/** @deprecated Prefer stripRorkWatermark — kept for WatermarkSafeImage overlay sizing. */
export const RORK_WM_SCALE_Y = 1 / (1 - RORK_WM_CROP_BOTTOM);

function getImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

async function fileUriToDataUrl(uri: string): Promise<string> {
  if (uri.startsWith("data:")) return uri;
  const b64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return `data:image/jpeg;base64,${b64}`;
}

/**
 * Web: clone neighboring pixels over the watermark (keeps every subject pixel).
 */
async function healWatermarkOnWeb(uri: string, width: number, height: number): Promise<string | null> {
  if (Platform.OS !== "web" || typeof document === "undefined") return null;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new (window as any).Image() as HTMLImageElement;
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image load failed"));
      el.src = uri;
    });

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, width, height);

    const wmW = Math.max(1, Math.round(width * RORK_WM_CROP_RIGHT));
    const wmH = Math.max(1, Math.round(height * RORK_WM_CROP_BOTTOM));
    const wmX = width - wmW;
    const wmY = height - wmH;

    const donorX = Math.max(0, wmX - wmW);
    const donorY = Math.max(0, wmY - wmH);
    const useLeft = donorX + wmW <= wmX;

    ctx.drawImage(
      canvas,
      useLeft ? donorX : wmX,
      useLeft ? wmY : donorY,
      wmW,
      wmH,
      wmX,
      wmY,
      wmW,
      wmH,
    );

    ctx.globalAlpha = 0.45;
    ctx.drawImage(
      canvas,
      useLeft ? Math.max(0, donorX - Math.round(wmW * 0.25)) : wmX,
      useLeft ? wmY : Math.max(0, donorY - Math.round(wmH * 0.25)),
      wmW,
      wmH,
      wmX,
      wmY,
      wmW,
      wmH,
    );
    ctx.globalAlpha = 1;

    return canvas.toDataURL("image/jpeg", 0.92);
  } catch {
    return null;
  }
}

/**
 * Removes the Rork bottom-right watermark while keeping original width × height.
 * Web → data URI. Native → cache file:// (better for <Image>; do not send
 * file:// to the Rork toolkit — that expects data URLs).
 */
export async function stripRorkWatermark(uri: string): Promise<string> {
  try {
    const { width, height } = await getImageSize(uri);
    if (width < 10 || height < 10) return uri;

    const healed = await healWatermarkOnWeb(uri, width, height);
    if (healed) return healed;

    const cropWidth = Math.max(1, Math.round(width * (1 - RORK_WM_CROP_RIGHT)));
    const cropHeight = Math.max(1, Math.round(height * (1 - RORK_WM_CROP_BOTTOM)));

    const trimmed = await ImageManipulator.manipulateAsync(
      uri,
      [{ crop: { originX: 0, originY: 0, width: cropWidth, height: cropHeight } }],
      { compress: 1, format: ImageManipulator.SaveFormat.JPEG },
    );

    const restored = await ImageManipulator.manipulateAsync(
      trimmed.uri,
      [{ resize: { width, height } }],
      { compress: 0.92, format: ImageManipulator.SaveFormat.JPEG },
    );

    // Prefer file:// on native for display. Convert only when caller needs a data URL.
    return restored.uri;
  } catch (e) {
    if (__DEV__) console.warn("[stripRorkWatermark]", e);
    return uri;
  }
}

/** Convert a local file:// (or pass-through data:) URI for toolkit / upload use. */
export async function ensureDataUrl(uri: string): Promise<string> {
  return fileUriToDataUrl(uri);
}
