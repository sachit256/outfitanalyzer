import { Image } from "react-native";
import * as ImageManipulator from "expo-image-manipulator";

export type ImageSize = { width: number; height: number };

export type CropTransform = {
  imageWidth: number;
  imageHeight: number;
  scale: number;
  panX: number;
  panY: number;
  cropSize: number;
};

export function getImageSize(uri: string): Promise<ImageSize> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      reject,
    );
  });
}

export function minCoverScale(imageW: number, imageH: number, cropSize: number): number {
  return Math.max(cropSize / imageW, cropSize / imageH);
}

export function centerPan(
  imageW: number,
  imageH: number,
  scale: number,
  cropSize: number,
): { panX: number; panY: number } {
  return {
    panX: (cropSize - imageW * scale) / 2,
    panY: (cropSize - imageH * scale) / 2,
  };
}

/** Default crop position — portrait photos bias toward the face (upper area). */
export function defaultProfilePan(
  imageW: number,
  imageH: number,
  scale: number,
  cropSize: number,
): { panX: number; panY: number } {
  const w = imageW * scale;
  const h = imageH * scale;
  const panX = (cropSize - w) / 2;

  let panY: number;
  if (h <= cropSize) {
    panY = (cropSize - h) / 2;
  } else if (imageH > imageW * 1.05) {
    // Tall portrait: start near the top (face) — only a slight nudge from panY = 0
    const excess = h - cropSize;
    panY = -excess * 0.06;
  } else {
    panY = (cropSize - h) / 2;
  }

  return clampPan(panX, panY, imageW, imageH, scale, cropSize);
}

export function clampPan(
  panX: number,
  panY: number,
  imageW: number,
  imageH: number,
  scale: number,
  cropSize: number,
): { panX: number; panY: number } {
  const w = imageW * scale;
  const h = imageH * scale;
  return {
    panX: Math.min(0, Math.max(cropSize - w, panX)),
    panY: Math.min(0, Math.max(cropSize - h, panY)),
  };
}

export function computeSquareCropRect(t: CropTransform) {
  const side = Math.round(t.cropSize / t.scale);
  const originX = Math.round(Math.max(0, -t.panX / t.scale));
  const originY = Math.round(Math.max(0, -t.panY / t.scale));
  const maxSide = Math.min(
    side,
    t.imageWidth - originX,
    t.imageHeight - originY,
  );
  return {
    originX,
    originY,
    width: maxSide,
    height: maxSide,
  };
}

export async function cropProfilePhoto(
  uri: string,
  transform: CropTransform,
): Promise<string> {
  const crop = computeSquareCropRect(transform);
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ crop }],
    { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG },
  );
  return result.uri;
}
