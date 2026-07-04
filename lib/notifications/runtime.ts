import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";

/** Running inside the Expo Go store client (not a custom dev/production build). */
export function isExpoGo(): boolean {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

/** Custom native build with expo-dev-client (or bare workflow). */
export function isDevelopmentBuild(): boolean {
  return Constants.executionEnvironment === ExecutionEnvironment.Bare;
}

/**
 * Android removed remote + device notification APIs from Expo Go in SDK 53+.
 * Local scheduling and push both require a development or production build.
 */
export function requiresDevelopmentBuildForNotifications(): boolean {
  return Platform.OS === "android" && isExpoGo();
}

export function canScheduleDeviceNotifications(): boolean {
  return !requiresDevelopmentBuildForNotifications();
}

export const ANDROID_DEV_BUILD_HINT =
  "Install the StyleSense development build on Android to receive device alerts. Expo Go no longer supports notifications on Android — your in-app inbox still works here.";
