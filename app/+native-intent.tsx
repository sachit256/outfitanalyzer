/**
 * Rewrite system deep links before Expo Router navigates.
 * Must preserve Google OAuth query/hash (code, access_token, …) on cold start.
 *
 * Warm OAuth returns (app already open after Continue with Google) must NOT
 * navigate to /auth/callback — Linking + signInWithGoogle already exchange the
 * code. Routing to callback caused AuthGuard to open home, then bounce
 * auth/callback → home again.
 */
function isOAuthReturnPath(path: string): boolean {
  const lower = path.toLowerCase();
  return (
    lower.includes("auth/callback") ||
    lower.includes("access_token") ||
    lower.includes("refresh_token") ||
    /[?&#]code=/.test(path)
  );
}

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const lower = normalized.toLowerCase();

  if (isOAuthReturnPath(normalized)) {
    // App already open: leave the current screen; googleAuth Linking listener owns it.
    if (!initial) return null;

    const q = normalized.indexOf("?");
    const h = normalized.indexOf("#");
    let suffix = "";
    if (q >= 0) suffix = normalized.slice(q);
    else if (h >= 0) suffix = normalized.slice(h);
    return `/auth/callback${suffix}`;
  }

  // Expo Go / Metro deep links into the app should keep their path.
  if (lower.includes("--/") || lower.startsWith("/--/")) {
    return normalized.replace(/^\/--/, "") || "/";
  }

  return "/";
}
