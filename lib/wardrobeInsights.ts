export type WardrobeInsightItem = {
  id: string;
  name: string;
  category: string;
  addedAt: string;
};

export type WardrobeInsightType = "staleness" | "gap" | "balance" | "growing" | "balanced";

export interface WardrobeInsight {
  id: string;
  type: WardrobeInsightType;
  title: string;
  body: string;
}

const WEARABLE_SLOTS = ["Tops", "Bottoms", "Outerwear", "Shoes"] as const;
const MIN_ITEMS_FOR_STALENESS = 3;
const MIN_STALENESS_DAYS = 21;
const MIN_ITEMS_FOR_GAP = 5;
const MIN_ITEMS_FOR_BALANCE = 6;
const BALANCE_RATIO = 3;
const GROWING_TARGET = 5;

function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
}

function byCategoryCounts(items: WardrobeInsightItem[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const it of items) counts[it.category] = (counts[it.category] ?? 0) + 1;
  return counts;
}

function computeStalenessInsight(items: WardrobeInsightItem[]): WardrobeInsight | null {
  if (items.length < MIN_ITEMS_FOR_STALENESS) return null;
  const oldest = items.reduce((best, it) => (daysSince(it.addedAt) > daysSince(best.addedAt) ? it : best));
  const days = daysSince(oldest.addedAt);
  if (days < MIN_STALENESS_DAYS) return null;
  return {
    id: `staleness:${oldest.id}`,
    type: "staleness",
    title: "Overlooked in your closet",
    body: `"${oldest.name}" has been sitting untouched since you added it ${days} days ago.`,
  };
}

function computeGapInsight(
  items: WardrobeInsightItem[],
  counts: Record<string, number>,
): WardrobeInsight | null {
  if (items.length < MIN_ITEMS_FOR_GAP) return null;

  const missing = WEARABLE_SLOTS.find((cat) => !counts[cat]);
  if (missing) {
    return {
      id: `gap:${missing}`,
      type: "gap",
      title: "A gap worth closing",
      body: `Your wardrobe is missing ${missing.toLowerCase()} — you haven't logged any yet.`,
    };
  }

  const thin = WEARABLE_SLOTS.find((cat) => counts[cat] === 1);
  if (thin) {
    return {
      id: `gap-thin:${thin}`,
      type: "gap",
      title: "A gap worth closing",
      body: `You only have one ${thin.toLowerCase().replace(/s$/, "")} piece — a little thin for regular rotation.`,
    };
  }

  return null;
}

function computeBalanceInsight(
  items: WardrobeInsightItem[],
  counts: Record<string, number>,
): WardrobeInsight | null {
  if (items.length < MIN_ITEMS_FOR_BALANCE) return null;

  const nonZero = WEARABLE_SLOTS
    .map((cat) => ({ cat, count: counts[cat] ?? 0 }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
  if (nonZero.length < 2) return null;

  const max = nonZero[0];
  const min = nonZero[nonZero.length - 1];
  if (min.count > 3 || max.count < min.count * BALANCE_RATIO) return null;

  return {
    id: `balance:${max.cat}:${min.cat}`,
    type: "balance",
    title: "Category balance",
    body: `You own ${max.count} ${max.cat.toLowerCase()}, ${min.count} ${min.cat.toLowerCase()}. Maybe add more ${min.cat.toLowerCase()}.`,
  };
}

function growingInsight(count: number): WardrobeInsight {
  return {
    id: "growing",
    type: "growing",
    title: "Getting started",
    body: `Log ${Math.max(1, GROWING_TARGET - count)} more piece${GROWING_TARGET - count === 1 ? "" : "s"} and I'll start spotting real patterns in what you own.`,
  };
}

function balancedInsight(items: WardrobeInsightItem[], counts: Record<string, number>): WardrobeInsight {
  const categoryCount = Object.keys(counts).length;
  return {
    id: "balanced",
    type: "balanced",
    title: "Solid balance",
    body: `Your ${items.length} pieces span ${categoryCount} categories in decent balance — nothing urgent to flag today.`,
  };
}

/** Computes 2-3 engaging, closet-specific observations from the wardrobe's
 * items — purely client-side, no AI call. Staleness uses `addedAt` as an
 * honest proxy for "haven't worn" since the app has no real wear-tracking. */
export function computeWardrobeInsights(items: WardrobeInsightItem[]): WardrobeInsight[] {
  if (items.length === 0) return [];
  const counts = byCategoryCounts(items);

  const candidates = [
    computeStalenessInsight(items),
    computeGapInsight(items, counts),
    computeBalanceInsight(items, counts),
  ].filter((x): x is WardrobeInsight => x !== null);

  if (candidates.length < 2) {
    const filler = items.length < GROWING_TARGET ? growingInsight(items.length) : balancedInsight(items, counts);
    if (!candidates.some((c) => c.id === filler.id)) candidates.push(filler);
  }

  return candidates.slice(0, 3);
}
