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

/**
 * Bake EXIF orientation into pixels and return consistent width/height.
 * Without this, crop math (based on Image.getSize) often disagrees with
 * ImageManipulator's pixel buffer → wrong/distorted crops.
 */
export async function normalizeImageOrientation(uri: string): Promise<{
  uri: string;
  width: number;
  height: number;
}> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [],
    { compress: 1, format: ImageManipulator.SaveFormat.JPEG },
  );
  return {
    uri: result.uri,
    width: result.width,
    height: result.height,
  };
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
  const rawSide = t.cropSize / t.scale;
  let originX = Math.max(0, -t.panX / t.scale);
  let originY = Math.max(0, -t.panY / t.scale);

  // Keep the crop square and fully inside the image bounds.
  const maxSide = Math.min(
    rawSide,
    t.imageWidth - originX,
    t.imageHeight - originY,
  );
  const side = Math.max(1, Math.floor(maxSide));

  originX = Math.min(originX, Math.max(0, t.imageWidth - side));
  originY = Math.min(originY, Math.max(0, t.imageHeight - side));

  return {
    originX: Math.round(originX),
    originY: Math.round(originY),
    width: side,
    height: side,
  };
}

const OUTPUT_SIZE = 1024;

export async function cropProfilePhoto(
  uri: string,
  transform: CropTransform,
): Promise<string> {
  const crop = computeSquareCropRect(transform);
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [
      { crop },
      { resize: { width: OUTPUT_SIZE, height: OUTPUT_SIZE } },
    ],
    { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG },
  );
  return result.uri;
}
