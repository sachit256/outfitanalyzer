const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i;

const META_IMAGE_PATTERNS = [
  /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
  /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
];

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("Paste a link first.");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function extractMetaImage(html: string): string | null {
  for (const re of META_IMAGE_PATTERNS) {
    const match = html.match(re);
    if (match?.[1]) return match[1];
  }
  return null;
}

/**
 * Resolves a pasted URL to an actual outfit image. Direct image links are
 * used as-is; webpage links (Pinterest, Instagram, product pages, etc.) are
 * fetched and their og:image/twitter:image meta tag is extracted.
 */
export async function resolveOutfitImageUrl(rawUrl: string): Promise<string> {
  const url = normalizeUrl(rawUrl);

  if (IMAGE_EXT_RE.test(url)) return url;

  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new Error("Couldn't reach that link. Check the URL and try again.");
  }
  if (!res.ok) {
    throw new Error(`That link didn't load (${res.status}).`);
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.startsWith("image/")) return url;

  const html = await res.text();
  const found = extractMetaImage(html);
  if (!found) {
    throw new Error("Couldn't find an outfit photo on that page. Try a direct image link instead.");
  }

  try {
    return new URL(found, url).toString();
  } catch {
    return found;
  }
}
