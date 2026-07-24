import type { ConfigContext, ExpoConfig } from "expo/config";

/** Google sample App IDs — used only for local/dev when production env vars are unset */
const TEST_ANDROID_APP_ID = "ca-app-pub-3940256099942544~3347511713";
const TEST_IOS_APP_ID = "ca-app-pub-3940256099942544~1458002511";

const isProductionBuild =
  process.env.EAS_BUILD_PROFILE === "production" ||
  process.env.EXPO_PUBLIC_USE_PRODUCTION_ADS === "true";

const androidAppId = process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID || "";
const iosAppId = process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID || "";

if (isProductionBuild && !androidAppId) {
  throw new Error(
    "[app.config] Production Android build requires EXPO_PUBLIC_ADMOB_ANDROID_APP_ID. " +
      "Refusing to bake Google's test App ID into a Play Store bundle.",
  );
}

/**
 * Native AdMob App IDs are baked in at build time via the config plugin.
 * Production builds must set EXPO_PUBLIC_ADMOB_* via eas.json env.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: config.name ?? "StyleSense AI",
  slug: config.slug ?? "outfitanalyzer-app",
  plugins: [
    ...(config.plugins ?? []),
    [
      "react-native-google-mobile-ads",
      {
        androidAppId: androidAppId || TEST_ANDROID_APP_ID,
        iosAppId: iosAppId || TEST_IOS_APP_ID,
        userTrackingUsageDescription:
          "This identifier will be used to deliver personalized ads to you.",
      },
    ],
  ],
});
