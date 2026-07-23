import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import * as Crypto from "expo-crypto";
import Constants from "expo-constants";
import { Platform } from "react-native";
import {
  AUTH_NATIVE_DEEP_LINK,
  PRODUCTION_SITE_URL,
  buildAuthConfirmUrl,
  buildAuthNativeUrl,
} from "@/shared/site";
import { supabase } from "@/supabase";

WebBrowser.maybeCompleteAuthSession();

const isExpoGo = Constants.appOwnership === "expo";

/** Prevents overlapping Google sign-in attempts (double tap / remount). */
let googleSignInInFlight = false;

/**
 * Polyfill WebCrypto digest for PKCE on React Native / Expo Go.
 */
function ensureWebCryptoDigest(): void {
  const g = globalThis as typeof globalThis & {
    crypto?: { subtle?: { digest?: unknown }; getRandomValues?: unknown };
  };
  if (!g.crypto) {
    (g as { crypto: object }).crypto = {} as Crypto;
  }
  if (!g.crypto.subtle) {
    (g.crypto as { subtle: object }).subtle = {} as SubtleCrypto;
  }
  if (typeof g.crypto.subtle.digest !== "function") {
    g.crypto.subtle.digest = async (algorithm: AlgorithmIdentifier, data: BufferSource) => {
      const algo =
        typeof algorithm === "string"
          ? algorithm
          : (algorithm as { name?: string }).name ?? "SHA-256";
      const digestAlgo =
        algo.toUpperCase() === "SHA-256"
          ? Crypto.CryptoDigestAlgorithm.SHA256
          : Crypto.CryptoDigestAlgorithm.SHA256;
      const bytes =
        data instanceof ArrayBuffer
          ? new Uint8Array(data)
          : new Uint8Array((data as ArrayBufferView).buffer);
      return Crypto.digest(digestAlgo, bytes);
    };
  }
  if (typeof g.crypto.getRandomValues !== "function") {
    g.crypto.getRandomValues = <T extends ArrayBufferView>(typedArray: T): T => {
      const bytes = Crypto.getRandomValues(new Uint8Array(typedArray.byteLength));
      new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength).set(bytes);
      return typedArray;
    };
  }
}

ensureWebCryptoDigest();

export function getAppCallbackUri(): string {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.location?.origin) {
      return `${window.location.origin}/auth/callback`;
    }
    return buildAuthConfirmUrl(PRODUCTION_SITE_URL);
  }
  if (isExpoGo) {
    return Linking.createURL("auth/callback");
  }
  return AUTH_NATIVE_DEEP_LINK;
}

export function getOAuthRedirectUri(): string {
  if (Platform.OS === "web") {
    return getAppCallbackUri();
  }
  if (isExpoGo) {
    return getAppCallbackUri();
  }
  const siteUrl = (process.env.EXPO_PUBLIC_SITE_URL ?? PRODUCTION_SITE_URL).trim();
  const bridge = buildAuthNativeUrl(siteUrl);
  return `${bridge}?app=${encodeURIComponent(getAppCallbackUri())}`;
}

function parseParams(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const push = (chunk: string) => {
    for (const part of chunk.split("&")) {
      if (!part) continue;
      const eq = part.indexOf("=");
      if (eq < 0) continue;
      try {
        const key = decodeURIComponent(part.slice(0, eq));
        const val = decodeURIComponent(part.slice(eq + 1).replace(/\+/g, " "));
        out[key] = val;
      } catch {
        // ignore malformed pairs
      }
    }
  };

  const q = url.indexOf("?");
  const h = url.indexOf("#");
  if (q >= 0) {
    const end = h > q ? h : url.length;
    push(url.slice(q + 1, end));
  }
  if (h >= 0) push(url.slice(h + 1));

  if (!out.code && !out.access_token) {
    try {
      const parsed = Linking.parse(url);
      if (parsed.queryParams) {
        for (const [k, v] of Object.entries(parsed.queryParams)) {
          if (typeof v === "string") out[k] = v;
          else if (Array.isArray(v) && typeof v[0] === "string") out[k] = v[0];
        }
      }
    } catch {
      // ignore
    }
  }

  return out;
}

function isOAuthReturnUrl(url: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  const hasAuthPath = lower.includes("auth/callback");
  const hasCode = /[?&#]code=/.test(url);
  const hasTokens =
    lower.includes("access_token=") || lower.includes("refresh_token=");
  const hasError = /[?&#]error=/.test(url);
  return (hasAuthPath && (hasCode || hasTokens || hasError)) || hasCode || hasTokens || hasError;
}

/** Dedupes parallel exchange of the same OAuth code (Linking + /auth/callback race). */
const codeExchangeInFlight = new Map<string, Promise<{ userId: string } | null>>();

export async function createSessionFromUrl(url: string): Promise<{ userId: string } | null> {
  if (__DEV__) {
    console.log("[googleAuth] createSessionFromUrl:", url);
  }

  const params = parseParams(url);
  if (params.error || params.error_description) {
    throw new Error(params.error_description || params.error || "Google sign-in failed");
  }

  if (params.code) {
    const existing = codeExchangeInFlight.get(params.code);
    if (existing) {
      if (__DEV__) console.log("[googleAuth] reusing in-flight code exchange");
      return existing;
    }

    const exchange = (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session?.user) {
        return { userId: sessionData.session.user.id };
      }
      const { data, error } = await supabase.auth.exchangeCodeForSession(params.code);
      if (error) throw error;
      if (!data.user) return null;
      return { userId: data.user.id };
    })().finally(() => {
      codeExchangeInFlight.delete(params.code);
    });

    codeExchangeInFlight.set(params.code, exchange);
    return exchange;
  }

  const access_token = params.access_token;
  const refresh_token = params.refresh_token;
  if (!access_token || !refresh_token) {
    throw new Error(
      "Google sign-in did not return a session. If this keeps happening, confirm the exp:// redirect URL is in Supabase and try again.",
    );
  }

  const { data, error } = await supabase.auth.setSession({
    access_token,
    refresh_token,
  });
  if (error) throw error;
  if (!data.user) return null;
  return { userId: data.user.id };
}

function waitForLinkingOAuthReturn(timeoutMs = 5 * 60 * 1000): Promise<string | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (url: string | null) => {
      if (settled) return;
      settled = true;
      sub.remove();
      clearTimeout(timeout);
      resolve(url);
    };

    const sub = Linking.addEventListener("url", ({ url }) => {
      if (isOAuthReturnUrl(url)) {
        if (__DEV__) console.log("[googleAuth] Linking OAuth return:", url);
        finish(url);
      }
    });

    const timeout = setTimeout(() => finish(null), timeoutMs);
  });
}

/**
 * iOS: ASWebAuthenticationSession (auto-dismisses on redirect).
 */
async function openOAuthSessionIOS(
  authUrl: string,
  appCallbackUri: string,
): Promise<string | null> {
  const linkingWait = waitForLinkingOAuthReturn();

  const result = await WebBrowser.openAuthSessionAsync(authUrl, appCallbackUri);

  if (__DEV__) {
    console.log(
      "[googleAuth] openAuthSessionAsync:",
      result.type,
      "url" in result ? result.url : "",
    );
  }

  if (result.type === "success" && result.url && isOAuthReturnUrl(result.url)) {
    return result.url;
  }

  // Fallback if session reported dismiss but Linking still delivers the URL.
  return Promise.race([
    linkingWait,
    new Promise<string | null>((resolve) => setTimeout(() => resolve(null), 1500)),
  ]);
}

/**
 * Android: open the system browser (not Chrome Custom Tabs auth session).
 * Custom Tabs cannot be dismissed programmatically and stay on top after the
 * deep link returns — which looked like a second Google login screen.
 */
async function openOAuthSessionAndroid(authUrl: string): Promise<string | null> {
  const linkingWait = waitForLinkingOAuthReturn();
  const canOpen = await Linking.canOpenURL(authUrl);
  if (!canOpen) {
    throw new Error("Cannot open Google sign-in in the browser.");
  }
  await Linking.openURL(authUrl);
  return linkingWait;
}

/**
 * Opens Google via Supabase OAuth.
 * Returns the signed-in user id, or null if the user cancelled / timed out.
 */
export async function signInWithGoogle(): Promise<{ userId: string } | null> {
  if (googleSignInInFlight) {
    if (__DEV__) console.log("[googleAuth] ignoring overlapping sign-in");
    return null;
  }
  googleSignInInFlight = true;

  try {
    ensureWebCryptoDigest();

    const appCallbackUri = getAppCallbackUri();
    const redirectTo = getOAuthRedirectUri();

    if (__DEV__) {
      console.log("[googleAuth] Expo Go:", isExpoGo);
      console.log("[googleAuth] platform:", Platform.OS);
      console.log("[googleAuth] appCallback:", appCallbackUri);
      console.log("[googleAuth] redirectTo:", redirectTo);
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: {
          access_type: "offline",
          // Avoid forcing the account picker every time (feels like a 2nd login).
          prompt: "select_account",
        },
      },
    });

    if (error) throw error;
    if (!data?.url) throw new Error("Could not start Google sign-in.");

    if (Platform.OS === "web") {
      window.location.assign(data.url);
      return null;
    }

    let authUrl = data.url;
    try {
      const u = new URL(data.url);
      u.searchParams.set("redirect_to", redirectTo);
      authUrl = u.toString();
    } catch {
      // keep data.url
    }

    const callbackUrl =
      Platform.OS === "android"
        ? await openOAuthSessionAndroid(authUrl)
        : await openOAuthSessionIOS(authUrl, appCallbackUri);

    if (!callbackUrl) return null;

    return createSessionFromUrl(callbackUrl);
  } finally {
    googleSignInInFlight = false;
  }
}
