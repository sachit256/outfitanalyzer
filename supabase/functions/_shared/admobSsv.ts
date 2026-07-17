/**
 * AdMob Rewarded SSV callback verifier (ECDSA SHA-256).
 * @see https://developers.google.com/admob/android/ssv
 *
 * Content to verify = raw query string up to (but not including) `&signature=`.
 * Signature is URL-safe Base64 of a DER-encoded ECDSA signature.
 */

const KEYS_URL = "https://www.gstatic.com/admob/reward/verifier-keys.json";

type KeyEntry = { keyId: number; pem: string };

let cachedKeys: { fetchedAt: number; byId: Map<string, string> } | null = null;

async function loadVerifierKeys(force = false): Promise<Map<string, string>> {
  const now = Date.now();
  if (!force && cachedKeys && now - cachedKeys.fetchedAt < 12 * 60 * 60 * 1000) {
    return cachedKeys.byId;
  }

  const res = await fetch(KEYS_URL);
  if (!res.ok) throw new Error(`Failed to fetch AdMob verifier keys: ${res.status}`);
  const json = await res.json() as { keys?: KeyEntry[] };
  const byId = new Map<string, string>();
  for (const k of json.keys ?? []) {
    if (k?.keyId != null && k.pem) byId.set(String(k.keyId), k.pem);
  }
  cachedKeys = { fetchedAt: now, byId };
  return byId;
}

/** Read a query param from the raw query string (avoids + → space quirks). */
function rawQueryParam(qs: string, name: string): string | null {
  const parts = qs.split("&");
  for (const part of parts) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq) === name) {
      // Signature/key_id are url-safe base64 — only decode percent escapes.
      try {
        return decodeURIComponent(part.slice(eq + 1));
      } catch {
        return part.slice(eq + 1);
      }
    }
  }
  return null;
}

/**
 * Content to verify = everything before `&signature=` (Google's documented rule:
 * signature and key_id are always the last two query params).
 */
export function contentToVerifyFromUrl(url: string): {
  content: string;
  signature: string;
  keyId: string;
  params: URLSearchParams;
  hasSignature: boolean;
} {
  const u = new URL(url);
  const qs = u.search.startsWith("?") ? u.search.slice(1) : u.search;
  const params = u.searchParams;

  const sigMarker = "&signature=";
  const sigIdx = qs.indexOf(sigMarker);
  // Also handle signature as the first param (unlikely, but defensive).
  const altIdx = qs.startsWith("signature=") ? 0 : -1;
  const cutAt = sigIdx >= 0 ? sigIdx : altIdx;

  const signature = rawQueryParam(qs, "signature") ?? params.get("signature");
  const keyId = rawQueryParam(qs, "key_id") ?? params.get("key_id");

  if (cutAt < 0 || !signature || !keyId) {
    return {
      content: "",
      signature: signature ?? "",
      keyId: keyId ?? "",
      params,
      hasSignature: Boolean(signature && keyId),
    };
  }

  const content = cutAt === 0 ? "" : qs.slice(0, cutAt);
  return { content, signature, keyId, params, hasSignature: true };
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const pad = "=".repeat((4 - (b64url.length % 4)) % 4);
  const b64 = (b64url + pad).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function pemToSpki(pem: string): Uint8Array {
  const body = pem
    .replace(/-----BEGIN PUBLIC KEY-----/g, "")
    .replace(/-----END PUBLIC KEY-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Convert ASN.1 DER ECDSA signature to raw r||s (32+32) for WebCrypto. */
function derEcdsaToP1363(der: Uint8Array): Uint8Array {
  let offset = 0;
  if (der[offset++] !== 0x30) throw new Error("Invalid DER signature");
  let seqLen = der[offset++];
  if (seqLen & 0x80) {
    const n = seqLen & 0x7f;
    seqLen = 0;
    for (let i = 0; i < n; i++) seqLen = (seqLen << 8) | der[offset++];
  }

  const readInt = (): Uint8Array => {
    if (der[offset++] !== 0x02) throw new Error("Invalid DER integer");
    const len = der[offset++];
    let bytes = der.slice(offset, offset + len);
    offset += len;
    while (bytes.length > 32 && bytes[0] === 0x00) bytes = bytes.slice(1);
    if (bytes.length > 32) throw new Error("Integer too large");
    const out = new Uint8Array(32);
    out.set(bytes, 32 - bytes.length);
    return out;
  };

  const r = readInt();
  const s = readInt();
  const raw = new Uint8Array(64);
  raw.set(r, 0);
  raw.set(s, 32);
  return raw;
}

function toVerifySig(bytes: Uint8Array): Uint8Array {
  // Prefer DER → P1363; fall back to raw 64-byte IEEE P1363.
  try {
    if (bytes[0] === 0x30) return derEcdsaToP1363(bytes);
  } catch {
    // fall through
  }
  if (bytes.length === 64) return bytes;
  throw new Error("Unsupported signature encoding");
}

export async function verifyAdMobSsvCallback(callbackUrl: string): Promise<{
  ok: boolean;
  params: URLSearchParams;
  hasSignature: boolean;
  error?: string;
}> {
  try {
    const parsed = contentToVerifyFromUrl(callbackUrl);
    const { content, signature, keyId, params, hasSignature } = parsed;

    if (!hasSignature) {
      return { ok: false, params, hasSignature: false, error: "missing_signature" };
    }

    let keys = await loadVerifierKeys();
    let pem = keys.get(keyId);
    if (!pem) {
      keys = await loadVerifierKeys(true);
      pem = keys.get(keyId);
    }
    if (!pem) return { ok: false, params, hasSignature: true, error: "unknown_key_id" };

    const key = await crypto.subtle.importKey(
      "spki",
      pemToSpki(pem),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );

    const sigBytes = toVerifySig(base64UrlToBytes(signature));
    const ok = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      sigBytes,
      new TextEncoder().encode(content),
    );

    return { ok, params, hasSignature: true, error: ok ? undefined : "bad_signature" };
  } catch (e) {
    let params = new URLSearchParams();
    try {
      params = new URL(callbackUrl).searchParams;
    } catch {
      // ignore
    }
    return {
      ok: false,
      params,
      hasSignature: false,
      error: e instanceof Error ? e.message : "verify_failed",
    };
  }
}
