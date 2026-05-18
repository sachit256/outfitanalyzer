import * as SplashScreen from "expo-splash-screen";

let preventRequested = false;

/** Keep native splash visible until {@link hideSplashScreen} runs. */
export async function keepSplashVisible(): Promise<void> {
  if (preventRequested) return;
  preventRequested = true;
  try {
    await SplashScreen.preventAutoHideAsync();
  } catch {
    // Web, fast refresh, or no native splash controller — safe to ignore
  }
}

/** Hide splash when the app is ready. Never throws. */
export async function hideSplashScreen(): Promise<void> {
  try {
    await SplashScreen.hideAsync();
  } catch {
    // "No native splash screen registered" — ignore
  }
}
