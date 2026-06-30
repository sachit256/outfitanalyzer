import { Image } from "react-native";
import * as ImageManipulator from "expo-image-manipulator";

/** Fraction of width hidden from the bottom-right (Rork toolkit watermark). */
export const RORK_WM_CROP_RIGHT = 0.1;

/** Fraction of height hidden from the bottom-right (Rork toolkit watermark). */
export const RORK_WM_CROP_BOTTOM = 0.085;

export const RORK_WM_SCALE_X = 1 / (1 - RORK_WM_CROP_RIGHT);
export const RORK_WM_SCALE_Y = 1 / (1 - RORK_WM_CROP_BOTTOM);

function getImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

/** Permanently crops the Rork watermark from an image URI (for save/share). */
export async function stripRorkWatermark(uri: string): Promise<string> {
  try {
    const { width, height } = await getImageSize(uri);
    if (width < 10 || height < 10) return uri;

    const cropWidth = Math.max(1, Math.round(width * (1 - RORK_WM_CROP_RIGHT)));
    const cropHeight = Math.max(1, Math.round(height * (1 - RORK_WM_CROP_BOTTOM)));

    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ crop: { originX: 0, originY: 0, width: cropWidth, height: cropHeight } }],
      { compress: 0.92, format: ImageManipulator.SaveFormat.JPEG },
    );
    return result.uri;
  } catch {
    return uri;
  }
}
