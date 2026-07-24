import { Alert, Linking, Platform } from "react-native";

/** Play Store package — matches app.json android.package */
export const ANDROID_PACKAGE_ID = "app.stylesenseai";

export const PLAY_STORE_URL =
  (process.env.EXPO_PUBLIC_PLAY_STORE_URL ?? "").trim() ||
  `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE_ID}`;

/**
 * Optional App Store listing URL, e.g. https://apps.apple.com/app/idXXXXXXXX
 * Set EXPO_PUBLIC_APP_STORE_URL once the iOS listing is live.
 */
export const APP_STORE_URL = (process.env.EXPO_PUBLIC_APP_STORE_URL ?? "").trim();

function androidStoreUrls(): string[] {
  return [
    `market://details?id=${ANDROID_PACKAGE_ID}`,
    PLAY_STORE_URL,
  ];
}

function iosStoreUrls(): string[] {
  const raw = APP_STORE_URL;
  if (!raw || raw === "https://apps.apple.com/" || raw === "https://apps.apple.com") {
    return [];
  }
  // Prefer the write-review deep link when we have an App Store URL/id
  const idMatch = raw.match(/id(\d+)/i);
  if (idMatch) {
    const id = idMatch[1];
    return [
      `itms-apps://itunes.apple.com/app/id${id}?action=write-review`,
      `https://apps.apple.com/app/id${id}?action=write-review`,
      raw,
    ];
  }
  const withReview = raw.includes("action=write-review")
    ? raw
    : `${raw}${raw.includes("?") ? "&" : "?"}action=write-review`;
  return [withReview, raw];
}

/**
 * Opens the platform store listing so the user can rate StyleSense AI.
 * Profile "Rate the App" should open the store (not the throttled in-app sheet),
 * per Apple/Google guidance for explicit rate buttons.
 */
export async function rateTheApp(): Promise<void> {
  const urls =
    Platform.OS === "ios"
      ? iosStoreUrls()
      : Platform.OS === "android"
        ? androidStoreUrls()
        : [PLAY_STORE_URL];

  if (urls.length === 0) {
    Alert.alert(
      "Coming soon",
      "The App Store listing isn’t available yet. Thanks for wanting to rate StyleSense AI — please check back after we launch on iOS.",
    );
    return;
  }

  for (const url of urls) {
    try {
      const can = await Linking.canOpenURL(url);
      if (!can && url.startsWith("market://")) continue;
      if (!can && url.startsWith("itms-apps://")) continue;
      await Linking.openURL(url);
      return;
    } catch {
      // try next candidate
    }
  }

  Alert.alert("Unable to open store", "Please open the store and search for StyleSense AI.");
}
