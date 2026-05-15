import { Alert, Linking, Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library";

const APP_NAME = "StyleSense AI";

function permissionOk(res: { granted: boolean; status: string }): boolean {
  return res.granted || res.status === "granted" || res.status === "limited";
}

function promptOpenSettings(title: string, message: string): void {
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Open Settings", onPress: () => Linking.openSettings() },
  ]);
}

async function ensureImagePickerPermission(
  kind: "camera" | "library",
): Promise<boolean> {
  if (Platform.OS === "web") return true;

  const get =
    kind === "camera"
      ? ImagePicker.getCameraPermissionsAsync
      : ImagePicker.getMediaLibraryPermissionsAsync;
  const request =
    kind === "camera"
      ? ImagePicker.requestCameraPermissionsAsync
      : ImagePicker.requestMediaLibraryPermissionsAsync;

  let current = await get();
  if (permissionOk(current)) return true;

  if (!current.canAskAgain) {
    promptOpenSettings(
      "Permission required",
      kind === "camera"
        ? `${APP_NAME} needs camera access. Enable it in Settings.`
        : `${APP_NAME} needs photo library access. Enable it in Settings.`,
    );
    return false;
  }

  current = await request();
  if (permissionOk(current)) return true;

  if (!current.canAskAgain) {
    promptOpenSettings(
      "Permission required",
      kind === "camera"
        ? `${APP_NAME} needs camera access. Enable it in Settings.`
        : `${APP_NAME} needs photo library access. Enable it in Settings.`,
    );
  } else {
    Alert.alert(
      "Permission required",
      kind === "camera"
        ? "Camera access is needed to take photos."
        : "Photo library access is needed to choose images.",
    );
  }
  return false;
}

/** Camera — take a new photo. */
export async function ensureCameraPermission(): Promise<boolean> {
  return ensureImagePickerPermission("camera");
}

/** Photo library — pick an existing image. */
export async function ensureMediaLibraryPermission(): Promise<boolean> {
  return ensureImagePickerPermission("library");
}

/**
 * Save images to the device gallery (expo-media-library).
 * On Android, requests write access first, then full access if needed.
 */
export async function ensureSaveToGalleryPermission(): Promise<boolean> {
  if (Platform.OS === "web") return true;

  const tryRequest = async (writeOnly: boolean) => {
    const existing = await MediaLibrary.getPermissionsAsync(writeOnly);
    if (permissionOk(existing)) return true;

    if (!existing.canAskAgain) return null;

    const result = await MediaLibrary.requestPermissionsAsync(writeOnly);
    return permissionOk(result) ? true : false;
  };

  // Android 10+: write-only is enough to save; shows the right system dialog.
  if (Platform.OS === "android") {
    const writeOk = await tryRequest(true);
    if (writeOk === true) return true;
    if (writeOk === null) {
      promptOpenSettings(
        "Permission required",
        `${APP_NAME} needs permission to save photos to your gallery. Enable it in Settings.`,
      );
      return false;
    }
    const fullOk = await tryRequest(false);
    if (fullOk === true) return true;
    if (fullOk === null) {
      promptOpenSettings(
        "Permission required",
        `${APP_NAME} needs permission to save photos to your gallery. Enable it in Settings.`,
      );
      return false;
    }
  } else {
    const ok = await tryRequest(false);
    if (ok === true) return true;
    if (ok === null) {
      promptOpenSettings(
        "Permission required",
        `${APP_NAME} needs permission to save photos. Enable it in Settings.`,
      );
      return false;
    }
  }

  Alert.alert(
    "Permission required",
    "Allow photo access so we can save images to your gallery.",
  );
  return false;
}
