import type { ConfigContext, ExpoConfig } from "expo/config";

/** Google sample App IDs — used when production env vars are unset */
const TEST_ANDROID_APP_ID = "ca-app-pub-3940256099942544~3347511713";
const TEST_IOS_APP_ID = "ca-app-pub-3940256099942544~1458002511";

/**
 * Native AdMob App IDs are baked in at build time via the config plugin.
 * Prefer production env vars when set; otherwise fall back to Google test App IDs.
 */
const androidAppId =
  process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID || TEST_ANDROID_APP_ID;
const iosAppId =
  process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID || TEST_IOS_APP_ID;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: config.name ?? "StyleSense AI",
  slug: config.slug ?? "outfitanalyzer-app",
  plugins: [
    ...(config.plugins ?? []),
    [
      "react-native-google-mobile-ads",
      {
        androidAppId,
        iosAppId,
        userTrackingUsageDescription:
          "This identifier will be used to deliver personalized ads to you.",
      },
    ],
  ],
});
