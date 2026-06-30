/**
 * Shopping retailers used by Results, Enhancements, and Celebrity screens.
 *
 * The app targets India, so we link to India-localised storefronts (.in or
 * Indian path) — Myntra, Ajio, Amazon India, Flipkart, plus a few global
 * stores that have an India experience (Zara IN, H&M IN). Google Shopping
 * is geo-pinned to India as the catch-all.
 *
 * Centralised here so prices, currency, and search URLs stay in sync.
 */

export type Retailer = {
  /** Display name for the pill UI. */
  name: string;
  /** Optional brand colour for theming. */
  color?: string;
  /** Build a search URL for an outfit/item query. */
  url: (query: string) => string;
};

/**
 * Strip noisy words and clamp the query so India fashion sites return
 * relevant matches instead of broad/empty results.
 *
 * Some retailer search engines (notably Myntra) heavily punish stop words
 * and very long queries — they return nothing for "buy ... for women in
 * India", but match well for "black faux leather jacket cropped".
 */
function normaliseQuery(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/['"`]+/g, "")
    .replace(/\b(buy|shop|cheap|affordable|stylish|fashion|outfit|look|piece|for women|for men|in india|online|item|the|a|an)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Keep first ~7 meaningful tokens — keeps URLs short and matches stricter.
  const words = cleaned.split(" ").slice(0, 7);
  return words.join(" ") || raw.trim();
}

function enc(q: string): string {
  return encodeURIComponent(normaliseQuery(q));
}

/**
 * Primary in-pill retailers shown in the horizontal scroll under each
 * shopping item. Ordered by likelihood of a useful match in India.
 */
export const RETAILERS: Retailer[] = [
  {
    name: "Myntra",
    color: "#FF3F6C",
    url: (q) => `https://www.myntra.com/${enc(q)}`,
  },
  {
    name: "Ajio",
    color: "#2C2C2C",
    url: (q) => `https://www.ajio.com/search/?text=${enc(q)}`,
  },
  {
    name: "Amazon",
    color: "#FF9900",
    url: (q) => `https://www.amazon.in/s?k=${enc(q)}`,
  },
  {
    name: "Flipkart",
    color: "#2874F0",
    url: (q) => `https://www.flipkart.com/search?q=${enc(q)}`,
  },
];

/**
 * "All Stores" fallback — Google Shopping geo-pinned to India.
 * Used by the gold accent pill in each shopping row.
 */
export function googleShoppingUrl(query: string): string {
  return `https://www.google.com/search?tbm=shop&q=${enc(query)}&gl=in&hl=en`;
}
