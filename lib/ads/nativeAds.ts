/**
 * Native discovery-feed ads — interval + premium gate helpers.
 */

/** Midpoint of the required 6–8 content-card spacing. */
export const NATIVE_AD_INTERVAL = 7;

/** Minimum content cards before a trailing ad is allowed on short lists. */
export const NATIVE_AD_MIN_CARDS = 6;

/**
 * Native ads are enabled for discovery feeds.
 * Still blocked for Premium via {@link useNativeAdsEnabled}.
 */
export const NATIVE_ADS_ENABLED = true;

export type NativeFeedItem<T> =
  | { type: "content"; data: T; index: number }
  | { type: "ad"; key: string };

/**
 * Insert a native-ad slot after every {@link NATIVE_AD_INTERVAL} content items.
 * Short feeds (≥ {@link NATIVE_AD_MIN_CARDS} but below one full interval) get a
 * single trailing ad so Studio/DNA-sized lists still show an ad.
 */
export function interleaveNativeAdSlots<T>(
  items: readonly T[],
  enabled: boolean,
  interval: number = NATIVE_AD_INTERVAL,
): NativeFeedItem<T>[] {
  if (!enabled || items.length === 0) {
    return items.map((data, index) => ({ type: "content" as const, data, index }));
  }

  const out: NativeFeedItem<T>[] = [];
  let sinceAd = 0;
  let adsPlaced = 0;

  for (let i = 0; i < items.length; i++) {
    out.push({ type: "content", data: items[i], index: i });
    sinceAd += 1;
    if (sinceAd >= interval) {
      out.push({ type: "ad", key: `native-ad-${i}` });
      sinceAd = 0;
      adsPlaced += 1;
    }
  }

  if (
    adsPlaced === 0 &&
    items.length >= NATIVE_AD_MIN_CARDS &&
    sinceAd > 0
  ) {
    out.push({ type: "ad", key: "native-ad-end" });
  }

  return out;
}

/**
 * Chunk a list into groups of up to `interval` items, with a flag for whether
 * an ad should render after each chunk (useful for wrapped grids).
 */
export function chunkWithNativeAds<T>(
  items: readonly T[],
  enabled: boolean,
  interval: number = NATIVE_AD_INTERVAL,
): { items: T[]; showAdAfter: boolean; key: string }[] {
  if (!enabled || items.length === 0) {
    return items.length
      ? [{ items: [...items], showAdAfter: false, key: "chunk-0" }]
      : [];
  }

  const chunks: { items: T[]; showAdAfter: boolean; key: string }[] = [];
  for (let i = 0; i < items.length; i += interval) {
    const slice = items.slice(i, i + interval) as T[];
    const endIndex = i + slice.length;
    const hitInterval = slice.length === interval;
    chunks.push({
      items: slice,
      showAdAfter: hitInterval,
      key: `chunk-${i}`,
    });
    // Mark for trailing later
    void endIndex;
  }

  const total = items.length;
  if (
    total >= NATIVE_AD_MIN_CARDS &&
    total % interval !== 0 &&
    chunks.length > 0
  ) {
    chunks[chunks.length - 1].showAdAfter = true;
  }

  return chunks;
}
