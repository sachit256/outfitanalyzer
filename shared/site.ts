/** Production marketing site (Netlify). Keep in sync with EXPO_PUBLIC_SITE_URL / VITE_SITE_URL. */
export const PRODUCTION_SITE_URL = "https://stylesenseaii.netlify.app";

/** Web path where Supabase email verification links should land. */
export const AUTH_CONFIRM_PATH = "/auth/confirm";

/**
 * Stable HTTPS callback for mobile Google OAuth.
 * WebBrowser.openAuthSessionAsync intercepts this URL and returns to the app.
 * Must be listed in Supabase Auth → Redirect URLs.
 */
export const AUTH_NATIVE_PATH = "/auth/native";

/** Custom scheme deep link (dev builds / installed app). Also add to Supabase Redirect URLs. */
export const AUTH_NATIVE_DEEP_LINK = "rork-app://auth/callback";

export function buildAuthConfirmUrl(siteUrl: string): string {
  return `${siteUrl.replace(/\/$/, "")}${AUTH_CONFIRM_PATH}`;
}

export function buildAuthNativeUrl(siteUrl: string): string {
  return `${siteUrl.replace(/\/$/, "")}${AUTH_NATIVE_PATH}`;
}
