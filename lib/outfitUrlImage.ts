const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i;

const META_IMAGE_PATTERNS = [
  /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
  /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
  /<meta[^>]+property=["']og:image:url["'][^>]+content=["']([^"']+)["']/i,
  /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i,
];

const META_TITLE_PATTERNS = [
  /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i,
  /<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:title["']/i,
  /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i,
  /<title[^>]*>([^<]+)<\/title>/i,
];

const BROWSER_HEADERS: Record<string, string> = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
  "Accept-Language": "en-IN,en;q=0.9",
  // Many retailers (esp. Myntra/Akamai) reject bare RN fetch UAs.
  "User-Agent":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 " +
    "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
};

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "shared",
  "gclid",
  "fbclid",
  "igshid",
  "si",
]);

export type ResolvedOutfit = {
  imageUrl: string;
  /** Product title / slug used to dress the person without relying on vision LLM. */
  outfitHint: string | null;
};

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("Paste a link first.");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanProductTitle(raw: string): string {
  let title = decodeHtmlEntities(raw);
  title = title
    .replace(/\s*[|\-–—]\s*(Myntra|Amazon\.?in?|Ajio|Flipkart|Nykaa|Pinterest).*$/i, "")
    .replace(/\s+Buy\s+Online.*$/i, "")
    .trim();
  return title;
}

/**
 * Encode each path segment so characters like `&` in brand slugs
 * (e.g. Myntra `here&now`) don't break fetch / URL parsing.
 */
function encodeUrlForFetch(raw: string): string {
  const url = new URL(normalizeUrl(raw));
  url.pathname = url.pathname
    .split("/")
    .map((seg) => {
      if (!seg) return seg;
      try {
        return encodeURIComponent(decodeURIComponent(seg));
      } catch {
        return encodeURIComponent(seg);
      }
    })
    .join("/");

  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.has(key.toLowerCase())) {
      url.searchParams.delete(key);
    }
  }
  return url.toString();
}

function extractMyntraProductId(raw: string): string | null {
  try {
    const url = new URL(normalizeUrl(raw));
    if (!/(^|\.)myntra\.com$/i.test(url.hostname)) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      if (/^\d{5,}$/.test(parts[i])) return parts[i];
      if (parts[i] === "buy" && i > 0 && /^\d{5,}$/.test(parts[i - 1])) {
        return parts[i - 1];
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Turn URL slug into a readable outfit hint (works offline from the paste). */
export function hintFromProductUrl(raw: string): string | null {
  try {
    const url = new URL(normalizeUrl(raw));
    const parts = url.pathname.split("/").filter(Boolean);
    let best = "";
    for (const part of parts) {
      if (part === "buy" || /^\d+$/.test(part)) continue;
      let decoded = part;
      try {
        decoded = decodeURIComponent(part);
      } catch {
        /* keep raw */
      }
      // Prefer long descriptive slugs over brand-only segments.
      if (decoded.length > best.length && /[a-z]/i.test(decoded) && decoded.includes("-")) {
        best = decoded;
      } else if (!best && decoded.length > best.length && /[a-z]/i.test(decoded)) {
        best = decoded;
      }
    }
    if (best.length < 8) return null;
    return best
      .replace(/[-_+]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  } catch {
    return null;
  }
}

function candidateUrls(raw: string): string[] {
  const encoded = encodeUrlForFetch(raw);
  const out: string[] = [encoded];

  const myntraId = extractMyntraProductId(raw);
  if (myntraId) {
    out.push(`https://www.myntra.com/${myntraId}`);
    out.push(`https://www.myntra.com/${myntraId}/buy`);
  }

  try {
    const u = new URL(encoded);
    if (u.search) {
      u.search = "";
      out.push(u.toString());
    }
  } catch {
    /* ignore */
  }

  return [...new Set(out)];
}

/** Downsize retailer CDN transforms so vision/edit payloads stay reliable. */
function optimizeProductImageUrl(raw: string): string {
  try {
    const url = new URL(raw);
    if (/(^|\.)myntassets\.com$/i.test(url.hostname)) {
      url.pathname = url.pathname.replace(
        /\/h_\d+,q_\d+,w_\d+\//i,
        "/h_1080,q_80,w_810/",
      );
    }
    return url.toString();
  } catch {
    return raw;
  }
}

function extractMetaImage(html: string): string | null {
  for (const re of META_IMAGE_PATTERNS) {
    const match = html.match(re);
    if (match?.[1]) return optimizeProductImageUrl(match[1].replace(/&amp;/g, "&"));
  }

  const myntraAsset = html.match(
    /https:\/\/assets\.myntassets\.com\/[^"'\\\s>]+\/v1\/assets\/images\/[^"'\\\s>]+\.(?:jpe?g|png|webp)/i,
  );
  if (myntraAsset?.[0]) {
    return optimizeProductImageUrl(myntraAsset[0].replace(/&amp;/g, "&"));
  }

  return null;
}

function extractPageOutfitHint(html: string, pageUrl: string): string | null {
  for (const re of META_TITLE_PATTERNS) {
    const match = html.match(re);
    if (match?.[1]) {
      const title = cleanProductTitle(match[1]);
      if (title.length >= 8) return title;
    }
  }
  return hintFromProductUrl(pageUrl);
}

async function fetchPage(url: string): Promise<Response> {
  return fetch(url, {
    method: "GET",
    headers: BROWSER_HEADERS,
    redirect: "follow",
  });
}

/**
 * Resolves a pasted URL to an outfit image + a text hint from the product page
 * (title / slug). The hint lets try-on proceed even when vision describe fails.
 */
export async function resolveOutfitFromUrl(rawUrl: string): Promise<ResolvedOutfit> {
  const url = normalizeUrl(rawUrl);
  const urlHint = hintFromProductUrl(url);

  if (IMAGE_EXT_RE.test(url)) {
    return { imageUrl: url, outfitHint: urlHint };
  }

  const candidates = candidateUrls(url);
  let lastNetworkError: unknown = null;
  let lastHttpStatus: number | null = null;
  let bestHint = urlHint;

  for (const candidate of candidates) {
    let res: Response;
    try {
      res = await fetchPage(candidate);
    } catch (e) {
      lastNetworkError = e;
      continue;
    }

    if (!res.ok) {
      lastHttpStatus = res.status;
      continue;
    }

    const contentType = res.headers.get("content-type") ?? "";
    if (contentType.startsWith("image/")) {
      return { imageUrl: candidate, outfitHint: bestHint };
    }

    const html = await res.text();
    const pageHint = extractPageOutfitHint(html, candidate);
    if (pageHint && (!bestHint || pageHint.length > bestHint.length)) {
      bestHint = pageHint;
    }

    const found = extractMetaImage(html);
    if (!found) continue;

    let imageUrl: string;
    try {
      imageUrl = optimizeProductImageUrl(new URL(found, candidate).toString());
    } catch {
      imageUrl = optimizeProductImageUrl(found);
    }
    return { imageUrl, outfitHint: bestHint };
  }

  if (lastNetworkError) {
    throw new Error(
      "Couldn't reach that link. If it's a Myntra / store share link, try opening it in the browser and copying the address bar URL again.",
    );
  }
  if (lastHttpStatus != null) {
    throw new Error(`That link didn't load (${lastHttpStatus}).`);
  }
  throw new Error(
    "Couldn't find an outfit photo on that page. Try a direct image link instead.",
  );
}

/** @deprecated Prefer resolveOutfitFromUrl — kept for any older callers. */
export async function resolveOutfitImageUrl(rawUrl: string): Promise<string> {
  const resolved = await resolveOutfitFromUrl(rawUrl);
  return resolved.imageUrl;
}
