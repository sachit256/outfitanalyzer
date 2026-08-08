import Constants from "expo-constants";
import { Platform } from "react-native";
import { supabase } from "@/supabase/client";

/**
 * Baked-in floor for force-update when remote config is unreachable.
 * Override with EXPO_PUBLIC_MIN_APP_VERSION (semver, e.g. 1.0.1).
 */
export const MIN_APP_VERSION =
  (process.env.EXPO_PUBLIC_MIN_APP_VERSION ?? "").trim() || "1.0.0";

const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL ?? "").trim().replace(/\/$/, "");

export type AppReleaseConfig = {
  latestVersion: string;
  minSupportedVersion: string;
  title?: string | null;
  message?: string | null;
  androidStoreUrl?: string | null;
  iosStoreUrl?: string | null;
};

export type UpdatePrompt =
  | { kind: "force"; config: AppReleaseConfig; installed: string }
  | { kind: "soft"; config: AppReleaseConfig; installed: string }
  | null;

export function getInstalledAppVersion(): string {
  return (
    Constants.nativeAppVersion ||
    Constants.expoConfig?.version ||
    "0.0.0"
  );
}

/** Compare dotted semver-ish strings. Returns negative if a < b. */
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/[^0-9.]/g, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/[^0-9.]/g, "").split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export function isAppBelowMinVersion(
  installed = getInstalledAppVersion(),
  minimum = MIN_APP_VERSION,
): boolean {
  if (Platform.OS === "web") return false;
  if (Constants.appOwnership === "expo") return false;
  return compareVersions(installed, minimum) < 0;
}

function normalizeConfig(raw: Partial<AppReleaseConfig> | null | undefined): AppReleaseConfig | null {
  if (!raw?.latestVersion && !raw?.minSupportedVersion) return null;
  return {
    latestVersion: (raw.latestVersion || MIN_APP_VERSION).trim(),
    minSupportedVersion: (raw.minSupportedVersion || MIN_APP_VERSION).trim(),
    title: raw.title ?? null,
    message: raw.message ?? null,
    androidStoreUrl: raw.androidStoreUrl ?? null,
    iosStoreUrl: raw.iosStoreUrl ?? null,
  };
}

async function fetchFromSupabase(): Promise<AppReleaseConfig | null> {
  try {
    const { data, error } = await supabase
      .from("app_release_config")
      .select(
        "latest_version, min_supported_version, title, message, android_store_url, ios_store_url",
      )
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return null;
    return normalizeConfig({
      latestVersion: data.latest_version,
      minSupportedVersion: data.min_supported_version,
      title: data.title,
      message: data.message,
      androidStoreUrl: data.android_store_url,
      iosStoreUrl: data.ios_store_url,
    });
  } catch {
    return null;
  }
}

async function fetchFromSiteJson(): Promise<AppReleaseConfig | null> {
  if (!SITE_URL) return null;
  try {
    const res = await fetch(`${SITE_URL}/app-version.json`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Record<string, string>;
    return normalizeConfig({
      latestVersion: json.latestVersion,
      minSupportedVersion: json.minSupportedVersion,
      title: json.title,
      message: json.message,
      androidStoreUrl: json.androidStoreUrl,
      iosStoreUrl: json.iosStoreUrl,
    });
  } catch {
    return null;
  }
}

/** Remote first (Supabase → site JSON), then baked-in floor. */
export async function fetchAppReleaseConfig(): Promise<AppReleaseConfig> {
  const remote = (await fetchFromSupabase()) ?? (await fetchFromSiteJson());
  if (remote) return remote;
  return {
    latestVersion: MIN_APP_VERSION,
    minSupportedVersion: MIN_APP_VERSION,
    title: "Update required",
    message: null,
  };
}

/**
 * Decide soft vs force update prompt.
 * - force: installed < minSupportedVersion (blocking)
 * - soft: installed < latestVersion (dismissible)
 */
export function resolveUpdatePrompt(
  config: AppReleaseConfig,
  installed = getInstalledAppVersion(),
): UpdatePrompt {
  if (Platform.OS === "web") return null;
  if (Constants.appOwnership === "expo") return null;

  if (compareVersions(installed, config.minSupportedVersion) < 0) {
    return { kind: "force", config, installed };
  }
  if (compareVersions(installed, config.latestVersion) < 0) {
    return { kind: "soft", config, installed };
  }
  return null;
}

export function softDismissStorageKey(latestVersion: string): string {
  return `app_soft_update_dismissed:${latestVersion}`;
}
