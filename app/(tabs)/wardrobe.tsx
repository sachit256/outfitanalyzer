import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useMemo,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  TouchableOpacity,
  Animated,
  Platform,
  Image,
  Dimensions,
  Alert,
  Modal,
  Pressable,
  ActivityIndicator,
  Easing,
} from "react-native";
import { useFocusEffect, useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation } from "@tanstack/react-query";
import Svg, { Polyline, Circle as SvgCircle } from "react-native-svg";
import {
  Plus,
  Shirt,
  ScanSearch,
  X,
  ClipboardList,
  Paintbrush,
  ScanFace,
  Camera,
  ImageIcon,
  CheckCircle2,
  Circle,
  Info,
  Cloud,
  CloudOff,
  User,
  RotateCcw,
  LayoutGrid,
  Images,
  Layers,
  ChevronRight,
} from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import { generateObject, generateText } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import AsyncStorage from "@react-native-async-storage/async-storage";
import ActionBar from "@/components/ActionBar";
import { WardrobeIntelligenceCard } from "@/components/WardrobeIntelligence";
import { useProfile } from "@/context/ProfileContext";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import ReferencePhotoGuide from "@/components/ReferencePhotoGuide";
import NativeAdCard from "@/components/ads/NativeAdCard";
import { usePremium } from "@/context/PremiumContext";
import { chunkWithNativeAds } from "@/lib/ads/nativeAds";
import { useNativeAdsEnabled } from "@/lib/ads/useNativeAdsEnabled";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";
import {
  supabase,
  uploadWardrobeImage,
  deleteWardrobeImage,
  refreshWardrobeSignedUrl,
  mergeWardrobeWithCloud,
  discardStaleWardrobeCache,
  upsertWardrobeItemsToCloud,
  updateWardrobeItemsStoragePath,
  deleteWardrobeItemsFromCloud,
} from "@/supabase";
import {
  WARDROBE_KEY,
  getCurrentAuthUserId,
  persistWardrobeCache,
} from "@/lib/userSession";
import { ensureCameraPermission, ensureMediaLibraryPermission } from "@/lib/mediaPermissions";
import {
  loadStylePreferences,
  buildPrefsPromptSnippet,
  type StylePreferences,
  DEFAULT_PREFS,
} from "@/lib/stylePreferences";
import { uriToDataUrl } from "@/lib/imageBase64";
import { requestImageEdit } from "@/lib/imageEdit";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const ND = Platform.OS !== "web";
const { width } = Dimensions.get("window");
const GRID_HPAD = 16;
const TILE_GAP = 12;
const TILE = (width - GRID_HPAD * 2 - TILE_GAP) / 2;
const TILE_IMG_RATIO = 4 / 5; // slightly portrait — works for tops, bottoms, shoes
/** Empty-state hero — same geometry as Analyze tab (clipped emblem + pulse). */
const EMP_EMBLEM = 152;
const EMP_GLOW_SZ = 130;
const EMP_RING_SZ = 100;
const EMP_INNER_SZ = 78;
const EMP_GLOW_OFF = (EMP_EMBLEM - EMP_GLOW_SZ) / 2;
const EMP_RING_OFF = (EMP_EMBLEM - EMP_RING_SZ) / 2;
const EMP_PULSE_MAX = 1.55;

// ── Types ─────────────────────────────────────────────────────────────────────

type WardrobeItem = {
  id: string;
  name: string;
  category: string;
  color: string;
  style: string;
  description: string;
  /** base64 data URL (fresh scans before upload) or Supabase signed URL (after upload). */
  imageUri: string;
  /** Supabase storage path — shared by all items from the same scan. */
  storagePath?: string;
  /** Stable id for one photo scan (all items from the same pile share this). */
  scanGroupId?: string;
  addedAt: string;
};

type DetectedItem = {
  name: string;
  category: "Tops" | "Bottoms" | "Dresses" | "Outerwear" | "Shoes" | "Accessories";
  color: string;
  style: string;
  description: string;
};

// ── Schemas ───────────────────────────────────────────────────────────────────

const WARDROBE_SCAN_CATEGORIES = [
  "Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Accessories",
] as const;

type WardrobeScanCategory = (typeof WARDROBE_SCAN_CATEGORIES)[number];

/** Loose schema — models often return "Shirt" / "Top" instead of "Tops"; we normalize after. */
const scanSchema = z.object({
  items: z.array(z.object({
    name:        z.string(),
    category:    z.string(),
    color:       z.string(),
    style:       z.string(),
    description: z.string(),
  })).min(1).max(12),
});

function normalizeScanCategory(raw: string): WardrobeScanCategory {
  const s = raw.trim().toLowerCase();
  for (const cat of WARDROBE_SCAN_CATEGORIES) {
    if (s === cat.toLowerCase()) return cat;
  }
  if (/\b(shirt|blouse|tee|t-shirt|top|sweater|hoodie|knit|polo|tank|camisole|turtleneck|jumper|cardigan|henley|linen)\b/.test(s)) {
    return "Tops";
  }
  if (/\b(pant|trouser|jean|short|skirt|bottom|chino|legging|jogger|cargo)\b/.test(s)) {
    return "Bottoms";
  }
  if (/\b(dress|gown|romper|jumpsuit)\b/.test(s)) return "Dresses";
  if (/\b(jacket|coat|blazer|parka|vest|outerwear|windbreaker|bomber)\b/.test(s)) {
    return "Outerwear";
  }
  if (/\b(shoe|sneaker|boot|sandal|loafer|heel|footwear)\b/.test(s)) return "Shoes";
  if (/\b(bag|belt|hat|scarf|watch|jewelry|jewellery|accessory|cap|sock)\b/.test(s)) {
    return "Accessories";
  }
  return "Tops";
}

function normalizeDetectedItems(
  items: z.infer<typeof scanSchema>["items"],
): DetectedItem[] {
  const out: DetectedItem[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const name = item.name.trim();
    const color = item.color.trim();
    if (!name) continue;
    const category = normalizeScanCategory(item.category || name);
    const key = `${name.toLowerCase()}|${color.toLowerCase()}|${category}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      name,
      category,
      color: color || "Unknown",
      style: (item.style || "Casual").trim() || "Casual",
      description: (item.description || "").trim() || `${color} ${name}`.trim(),
    });
  }
  return out;
}

const SCAN_PROMPT_PRIMARY =
  `You are inventorying a wardrobe photo for a clothing app.\n\n` +
  `Handle these common cases well:\n` +
  `1) A neat STACK of folded shirts/sweaters — each visible color layer is a SEPARATE item, even if only a cuff, placket, button strip, or edge is showing.\n` +
  `2) A pile / heap of mixed clothes.\n` +
  `3) A single flat-lay or hanging garment.\n\n` +
  `Rules:\n` +
  `- Prefer listing every distinct color layer over returning nothing.\n` +
  `- Never return an empty list if any fabric or garment is visible.\n` +
  `- For folded stacks: name by color + type (e.g. "Maroon Linen Shirt", "White Linen Shirt", "Sage Green Shirt").\n` +
  `- category MUST be exactly one of: Tops, Bottoms, Dresses, Outerwear, Shoes, Accessories.\n` +
  `- Folded button-up / linen / oxford / casual shirts are almost always Tops.\n` +
  `- style: Casual, Formal, Sporty, Smart Casual, or Evening.\n` +
  `- description: one short sentence with a distinguishing detail (weave, button, stripe, etc.).\n` +
  `- Return up to 12 items.`;

const SCAN_PROMPT_RETRY =
  `Look again carefully. This image likely shows folded clothing stacked by color.\n` +
  `Count each differently colored layer from top to bottom as its own Tops item.\n` +
  `Example names: "Burgundy Linen Shirt", "White Linen Shirt", "Beige Linen Shirt".\n` +
  `You MUST return at least one item if any clothing fabric is visible.\n` +
  `category must be one of: Tops, Bottoms, Dresses, Outerwear, Shoes, Accessories.`;

/**
 * Ultra-simple fallback for stacked garments when richer JSON responses fail.
 * Keep fields tiny so the model is less likely to wrap output in prose.
 */
const simpleStackScanSchema = z.object({
  items: z.array(z.object({
    color: z.string(),
    type: z.string(),
  })).min(1).max(12),
});

function normalizeSimpleStackItems(
  items: z.infer<typeof simpleStackScanSchema>["items"],
): DetectedItem[] {
  return normalizeDetectedItems(
    items.map((item) => {
      const color = item.color.trim() || "Unknown";
      const type = item.type.trim() || "Shirt";
      const normalizedType = /\b(sweater|hoodie|knit|cardigan|jumper)\b/i.test(type)
        ? type
        : "Shirt";
      return {
        name: `${color} ${normalizedType}`.trim(),
        category: "Tops",
        color,
        style: "Casual",
        description: `Folded ${normalizedType.toLowerCase()} in ${color.toLowerCase()}.`,
      };
    }),
  );
}

function extractFirstJsonObject(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new SyntaxError("No JSON object found in model response");
  }
  return JSON.parse(text.slice(start, end + 1));
}

const SCAN_PROMPT_SIMPLE_STACK =
  `Return ONLY JSON.\n` +
  `This is a wardrobe inventory photo of folded clothes, likely stacked shirts or sweaters.\n` +
  `List each visible color layer as one item from top to bottom.\n` +
  `Use this exact JSON shape: {"items":[{"color":"Burgundy","type":"Shirt"}]}.\n` +
  `Rules: no markdown, no explanation, no extra text, no trailing commas.\n` +
  `If unsure, prefer type="Shirt". Return at least one item if fabric is visible.`;

const wardrobeInsightSchema = z.object({
  personalized_summary: z.string(),
  strengths: z.array(z.string()).min(2).max(6),
  watchouts: z.array(z.string()).min(2).max(6),
  suggested_looks: z.array(z.object({
    title: z.string(),
    description: z.string(),
    pairing_pieces: z.array(z.string()).min(2).max(10),
  })).min(2).max(5),
});

type WardrobeInsight = z.infer<typeof wardrobeInsightSchema>;

async function fetchWardrobeItemInsight(
  item: WardrobeItem,
  prefs: StylePreferences,
): Promise<WardrobeInsight> {
  const prefsSnippet = buildPrefsPromptSnippet(prefs);
  const insight = await generateObject({
    messages: [{
      role: "user",
      content: [{
        type: "text",
        text:
          `The user owns this wardrobe piece (labelled during a wardrobe photo scan).\n\n` +
          `- Name on label: "${item.name}"\n` +
          `- Category: ${item.category}\n` +
          `- Declared colours / tones: ${item.color}\n` +
          `- Style tag: ${item.style}\n` +
          `- One-line visual cue from detection: "${item.description}"\n\n` +
          `Task: Produce practical styling intelligence.\n` +
          `Write a SHORT personalized_summary (4–6 sentences) as if advising this user directly — upbeat, credible, actionable.\n` +
          `strengths: concrete reasons this piece can work FOR them considering their tastes (tie to vibes / colours / occasions / fit prefs when supplied).\n` +
          `watchouts: thoughtful caveats — fit risk, clichés, clashes, upkeep, silhouette traps — still respectful.\n` +
          `suggested_looks: outfits or occasions where they'd wear THIS piece prominently; each pairing_pieces lists 3–8 companion items (specific garment types/colours, not vague).\n\n` +
          `If preferences are sparse, infer safe defaults.${prefsSnippet}`,
      }],
    }],
    schema: wardrobeInsightSchema,
  });
  return insight as WardrobeInsight;
}

async function fetchWardrobeLookOnYou(
  item: WardrobeItem,
  profilePhotoUri: string,
  insight?: WardrobeInsight,
): Promise<string> {
  const [myBase64, pieceBase64] = await Promise.all([
    uriToDataUrl(profilePhotoUri),
    uriToDataUrl(item.imageUri),
  ]);

  const pieceDesc =
    `${item.name} (${item.color}, ${item.category}, ${item.style}). ${item.description}`;

  let outfitExtras = "";
  const styledLook = insight?.suggested_looks?.[0];
  if (styledLook) {
    outfitExtras =
      `\n\nComplete the look inspired by "${styledLook.title}": ${styledLook.description}. ` +
      `Companion pieces: ${styledLook.pairing_pieces.join(", ")}.`;
  }

  const faceLock =
    `ABSOLUTE PRIORITY: The person's face must remain 100% IDENTICAL. ` +
    `DO NOT change facial features, skin tone, face structure, or facial expression in ANY way.\n\n` +
    `Apply ONLY clothing, outfit, and styling changes. The person must look exactly the same from the neck up — ` +
    `same expression, eyes, nose, lips, and skin. Keep hair unchanged unless the outfit clearly requires a visible accessory.\n` +
    `Photorealistic three-quarter or full-body fashion photo, flattering natural lighting, simple clean background.\n\n` +
    `RULES: Zero face modifications. Only change outfit and styling as described.`;

  const dualPrompt =
    `${faceLock}\n\n` +
    `TWO reference images: FIRST = the wardrobe garment/piece. SECOND = the person who will wear it.\n\n` +
    `Dress the person (second image) wearing this wardrobe piece from the first image: ${pieceDesc}.${outfitExtras}`;

  const singlePrompt =
    `${faceLock}\n\n` +
    `Dress this person in their wardrobe piece: ${pieceDesc}.${outfitExtras}`;

  try {
    return await requestImageEdit(dualPrompt, [
      { type: "image", image: pieceBase64 },
      { type: "image", image: myBase64 },
    ]);
  } catch (dualErr) {
    console.warn("[Wardrobe] Dual-image look preview failed, retrying single-image:", dualErr);
    return requestImageEdit(singlePrompt, [{ type: "image", image: myBase64 }]);
  }
}

// ── Constants ─────────────────────────────────────────────────────────────────

const CATEGORIES = ["All", "Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Accessories"];

function catColors(colors: AppColors): Record<string, string> {
  return {
    Tops: colors.primary, Bottoms: "#5B9BD5", Dresses: colors.accent,
    Outerwear: "#7B8C5E", Shoes: "#B07D4A", Accessories: "#9B6BB5",
  };
}

function wardrobeGroupKey(item: WardrobeItem): string {
  if (item.scanGroupId) return item.scanGroupId;
  if (item.storagePath) return `path:${item.storagePath}`;
  return `solo:${item.id}`;
}

function sortScanPeers(group: WardrobeItem[]): WardrobeItem[] {
  return [...group].sort((a, b) => a.addedAt.localeCompare(b.addedAt) || a.id.localeCompare(b.id));
}

function peersMatchingItem(allItems: WardrobeItem[], item: WardrobeItem): WardrobeItem[] {
  const k = wardrobeGroupKey(item);
  return sortScanPeers(allItems.filter((i) => wardrobeGroupKey(i) === k));
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

const ORBITAL_STAGE_W = width - 28;
/** Tall enough for orbital labels outside a centered photo — avoid cropping callouts */
const ORBITAL_STAGE_H = Math.min(
  Math.round(width * 1.42),
  560,
);

const ORBIT_LABEL_PILL_W = 136;
/** Matches Rork image-edit `aspectRatio: "3:4"` for wardrobe look previews */
const LOOK_PREVIEW_ASPECT = 3 / 4;

/** Custom tab bar content height (see app/(tabs)/_layout.tsx tb.bar). */
const TAB_BAR_CONTENT_H = 8 + 30 + 3 + 12;

function modalSheetBottomPad(insets: { bottom: number }) {
  return Math.max(insets.bottom, Platform.OS === "ios" ? 20 : 12) + 16;
}

/** Bottom sheets rendered inside a tab screen (sits above the custom tab bar). */
function tabScreenSheetBottomPad(insets: { bottom: number }) {
  const tabBarPad = Math.max(insets.bottom, Platform.OS === "ios" ? 20 : 10);
  return TAB_BAR_CONTENT_H + tabBarPad + 16;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function WardrobeScreen() {
  const styles = useThemedStyles(createstylesStyles);
  const { colors } = useTheme();
  const CAT_COLORS = React.useMemo(() => catColors(colors), [colors]);
  const router = useRouter();
  const { lookOnYou } = useLocalSearchParams<{ lookOnYou?: string }>();
  const insets = useSafeAreaInsets();
  const { profilePhoto, refreshProfile, user } = useProfile();
  const { isPremium } = usePremium();
  const showNativeAds = useNativeAdsEnabled();
  const [showPaywall, setShowPaywall] = useState(false);
  const modalSheetPad = modalSheetBottomPad(insets);
  const tabSheetPad = tabScreenSheetBottomPad(insets);
  const [items,         setItems]         = useState<WardrobeItem[]>([]);
  const [filter,        setFilter]        = useState("All");
  const [viewMode,      setViewMode]      = useState<"pieces" | "photos">("pieces");
  const [loading,       setLoading]       = useState(true);
  const [syncing,       setSyncing]       = useState(false);
  const [scanning,      setScanning]      = useState(false);
  const [scanImg,       setScanImg]       = useState<string | null>(null);
  const [scanDots,      setScanDots]      = useState(".");
  const [scanPhase,     setScanPhase]     = useState<"detecting" | "found">("detecting");
  const [sourceOpen,    setSourceOpen]    = useState(false);
  const pendingPickerLaunch = useRef<(() => void) | null>(null);
  const [detected,      setDetected]      = useState<DetectedItem[] | null>(null);
  const [selectedIdxs,  setSelectedIdxs]  = useState<Set<number>>(new Set());
  const [pendingBase64, setPendingBase64] = useState<string | null>(null);
  const [viewItem,      setViewItem]      = useState<WardrobeItem | null>(null);
  const [stackGroup,    setStackGroup]    = useState<WardrobeItem[] | null>(null);
  const [wardrobeInsights, setWardrobeInsights] = useState<Partial<Record<string, WardrobeInsight>>>({});
  const [wardrobeLookPreviews, setWardrobeLookPreviews] = useState<Partial<Record<string, string>>>({});

  /** Set true after the first AsyncStorage read finishes — used to gate the
   *  loading spinner so subsequent focuses don't flash it again. */
  const hasLoadedRef           = useRef(false);
  const wardrobeUserRef        = useRef<string | undefined>(undefined);
  const pendingLookOnYouRef    = useRef(false);

  const saveWardrobeLocal = useCallback(async (next: WardrobeItem[]) => {
    const userId = await getCurrentAuthUserId();
    if (!userId) return;
    await persistWardrobeCache(next, userId);
  }, []);
  const prefsRef               = useRef<StylePreferences>({ ...DEFAULT_PREFS });
  const orbitUiOpacityRef      = useRef(new Animated.Value(0)).current;
  const orbitConnectorPulseRef = useRef(new Animated.Value(0.92)).current;
  const loadingShimmer         = useRef(new Animated.Value(0)).current;

  const scanLine    = useRef(new Animated.Value(0)).current;
  const scanOpacity = useRef(new Animated.Value(0)).current;
  const scanScale   = useRef(new Animated.Value(0.92)).current;
  const cornerAnim  = useRef(new Animated.Value(0)).current;
  const gridFade    = useRef(new Animated.Value(1)).current;
  const emptyFloat  = useRef(new Animated.Value(0)).current;
  const emptyPulse  = useRef(new Animated.Value(0)).current;
  const emptyPulseScale = useRef(new Animated.Value(1)).current;
  const emptyPulseOp    = useRef(new Animated.Value(0.7)).current;
  const addBtnScale = useRef(new Animated.Value(1)).current;
  const addBtnGlow  = useRef(new Animated.Value(0)).current;
  const pickerCamScale = useRef(new Animated.Value(1)).current;
  const pickerGalScale = useRef(new Animated.Value(1)).current;
  const pickerPressIn  = (a: Animated.Value) => Animated.spring(a, { toValue: 0.92, useNativeDriver: ND, speed: 40, bounciness: 4 }).start();
  const pickerPressOut = (a: Animated.Value) => Animated.spring(a, { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 8 }).start();
  const scanLineLoop = useRef<any>(null);
  const cornerLoop   = useRef<any>(null);

  useFocusEffect(useCallback(() => {
    // On the very first focus we do a full load (spinner if local cache is
    // empty). On every subsequent focus we silently reconcile with the cloud
    // so new uploads from another device still appear — but the user never
    // sees the loading spinner again.
    loadItems(hasLoadedRef.current);
    hasLoadedRef.current = true;
    void refreshProfile();
    void loadStylePreferences().then((p) => {
      prefsRef.current = p;
    });
  }, [refreshProfile]));

  /** When the signed-in account changes, drop in-memory wardrobe state and reload. */
  useEffect(() => {
    const id = user?.id;
    if (!id) return;
    if (wardrobeUserRef.current && wardrobeUserRef.current !== id) {
      setItems([]);
      setViewItem(null);
      setStackGroup(null);
      setWardrobeInsights({});
      setWardrobeLookPreviews({});
      hasLoadedRef.current = false;
      void loadItems(false);
    }
    wardrobeUserRef.current = id;
  }, [user?.id]);

  useEffect(() => {
    if (lookOnYou === "1") pendingLookOnYouRef.current = true;
  }, [lookOnYou]);

  useEffect(() => {
    if (!pendingLookOnYouRef.current || loading) return;

    pendingLookOnYouRef.current = false;
    router.setParams({ lookOnYou: "" });

    if (items.length === 0) {
      Alert.alert(
        "Add wardrobe pieces",
        "Scan or add clothing to your wardrobe, then open a piece to preview it on you.",
      );
      return;
    }

    const latest = items.reduce((best, item) =>
      item.addedAt >= best.addedAt ? item : best,
    );
    setViewItem(latest);
  }, [items, loading, router]);

  /** After native modal is gone — avoid InteractionManager (waits on unrelated work → 1–2s lag). */
  const flushPendingImagePicker = useCallback(() => {
    const launch = pendingPickerLaunch.current;
    if (!launch) return;
    pendingPickerLaunch.current = null;
    requestAnimationFrame(() => {
      setTimeout(() => void launch(), Platform.OS === "ios" ? 32 : 48);
    });
  }, []);

  useEffect(() => {
    if (Platform.OS === "ios") return;
    if (sourceOpen) return;
    const launch = pendingPickerLaunch.current;
    if (!launch) return;
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      if (pendingPickerLaunch.current !== launch) return;
      pendingPickerLaunch.current = null;
      void launch();
    }, 48);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [sourceOpen]);

  /**
   * Load wardrobe items (stale-while-revalidate).
   *
   * @param silent - when true, never show the loading spinner. Used on
   *   subsequent tab focuses so the user sees cached items instantly and
   *   the cloud merge happens silently in the background.
   *
   * Flow:
   *   1. Read local cache from AsyncStorage.
   *   2. If we already have something to show (cache hit), surface it
   *      immediately and skip the spinner.
   *   3. Reconcile with the cloud in the background. Only re-render if the
   *      cloud actually returned a different set of items (avoids flashing
   *      the grid on every focus).
   *   4. Refresh signed URLs in the background.
   */
  const loadItems = async (silent: boolean) => {
    try {
      await discardStaleWardrobeCache();
      const raw = await AsyncStorage.getItem(WARDROBE_KEY);
      const local: WardrobeItem[] = raw ? JSON.parse(raw) : [];

      if (silent) {
        setSyncing(true);
      } else if (local.length > 0) {
        setItems(local);
        setLoading(false);
        setSyncing(true);
      } else {
        setLoading(true);
      }

      const merged = await mergeWardrobeWithCloud(local);

      setItems((prev) => {
        if (
          prev.length === merged.length &&
          prev.every((p, i) => p.id === merged[i]?.id && p.imageUri === merged[i]?.imageUri)
        ) {
          return prev;
        }
        return merged;
      });
      await saveWardrobeLocal(merged);
      refreshAllSignedUrls(merged);
    } catch {
      if (!silent) setItems([]);
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  };

  /**
   * For every item that has a Supabase storagePath, regenerate a fresh 1-year
   * signed URL. Runs silently in the background — never blocks the UI.
   * Deduplicates so each unique storage path is only fetched once.
   */
  const refreshAllSignedUrls = async (loadedItems: WardrobeItem[]) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const uniquePaths = [
      ...new Set(loadedItems.map(i => i.storagePath).filter(Boolean) as string[])
    ];
    if (!uniquePaths.length) return;

    setSyncing(true);
    try {
      const urlMap: Record<string, string> = {};
      await Promise.all(
        uniquePaths.map(async (path) => {
          const url = await refreshWardrobeSignedUrl(path);
          if (url) urlMap[path] = url;
        })
      );

      if (!Object.keys(urlMap).length) return;

      setItems(prev => {
        const refreshed = prev.map(item =>
          item.storagePath && urlMap[item.storagePath]
            ? { ...item, imageUri: urlMap[item.storagePath] }
            : item
        );
        void saveWardrobeLocal(refreshed);
        return refreshed;
      });
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(loadingShimmer, { toValue: 1, duration: 1100, useNativeDriver: ND }),
      Animated.timing(loadingShimmer, { toValue: 0, duration: 1100, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(emptyFloat, { toValue: 1, duration: 2800, useNativeDriver: ND }),
      Animated.timing(emptyFloat, { toValue: 0, duration: 2800, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(emptyPulse, { toValue: 1, duration: 1400, useNativeDriver: ND }),
      Animated.timing(emptyPulse, { toValue: 0, duration: 1400, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.parallel([
        Animated.timing(emptyPulseScale, { toValue: EMP_PULSE_MAX, duration: 1600, useNativeDriver: ND }),
        Animated.timing(emptyPulseOp,    { toValue: 0,               duration: 1600, useNativeDriver: ND }),
      ]),
      Animated.parallel([
        Animated.timing(emptyPulseScale, { toValue: 1,   duration: 0, useNativeDriver: ND }),
        Animated.timing(emptyPulseOp,    { toValue: 0.6, duration: 0, useNativeDriver: ND }),
      ]),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(addBtnGlow, { toValue: 1, duration: 1800, useNativeDriver: ND }),
      Animated.timing(addBtnGlow, { toValue: 0, duration: 1800, useNativeDriver: ND }),
    ])).start();
  }, []);

  useEffect(() => {
    if (!scanning) return;
    const interval = setInterval(() => {
      setScanDots(d => d.length >= 3 ? "." : d + ".");
    }, 450);
    return () => clearInterval(interval);
  }, [scanning]);

  const viewItemPeers = useMemo(
    () => (viewItem ? peersMatchingItem(items, viewItem) : []),
    [items, viewItem],
  );

  const wardrobeInsightMutation = useMutation({
    mutationFn: (item: WardrobeItem) => fetchWardrobeItemInsight(item, prefsRef.current),
    retry: false,
    onSuccess: (data, item) => {
      setWardrobeInsights((prev) => ({ ...prev, [item.id]: data }));
    },
  });

  const wardrobeLookMutation = useMutation({
    mutationFn: ({
      item,
      profileUri,
      insight,
    }: {
      item: WardrobeItem;
      profileUri: string;
      insight?: WardrobeInsight;
    }) => fetchWardrobeLookOnYou(item, profileUri, insight),
    retry: false,
    onSuccess: (uri, { item }) => {
      setWardrobeLookPreviews((prev) => ({ ...prev, [item.id]: uri }));
    },
  });

  useEffect(() => {
    if (!viewItem) return;
    if (wardrobeInsights[viewItem.id]) return;
    const pending =
      wardrobeInsightMutation.isPending
      && wardrobeInsightMutation.variables?.id === viewItem.id;
    if (pending) return;
    wardrobeInsightMutation.mutate(viewItem);
    // mutate is intentionally triggered when cache map updates — avoid unstable mutation refs in deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewItem?.id, wardrobeInsights]);

  useEffect(() => {
    if (!viewItem || !profilePhoto) return;
    if (!isPremium) return; // try-on image generation is a premium tool
    if (wardrobeLookPreviews[viewItem.id]) return;
    const pending =
      wardrobeLookMutation.isPending
      && wardrobeLookMutation.variables?.item.id === viewItem.id;
    if (pending) return;

    const insightPending =
      wardrobeInsightMutation.isPending
      && wardrobeInsightMutation.variables?.id === viewItem.id;
    const insight = wardrobeInsights[viewItem.id];
    if (insightPending && !insight) return;

    wardrobeLookMutation.mutate({
      item: viewItem,
      profileUri: profilePhoto,
      insight,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewItem?.id, profilePhoto, wardrobeInsights, wardrobeLookPreviews]);

  useEffect(() => {
    orbitUiOpacityRef.setValue(0);
    if (!stackGroup?.length) return;

    Animated.spring(orbitUiOpacityRef, {
      toValue: 1,
      useNativeDriver: true,
      friction: 11,
      tension: 72,
    }).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(orbitConnectorPulseRef, {
          toValue: 0.45,
          duration: 1550,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(orbitConnectorPulseRef, {
          toValue: 1,
          duration: 1550,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    pulseLoop.start();
    return () => {
      pulseLoop.stop();
      orbitConnectorPulseRef.setValue(0.92);
    };
  }, [stackGroup, orbitUiOpacityRef, orbitConnectorPulseRef]);

  // ── Scan animation ──────────────────────────────────────────────────────────

  const startScanAnimation = (uri: string) => {
    setScanImg(uri);
    setScanPhase("detecting");
    setScanning(true);
    scanLine.setValue(0);
    scanOpacity.setValue(0);
    scanScale.setValue(0.92);

    Animated.parallel([
      Animated.timing(scanOpacity, { toValue: 1, duration: 300, useNativeDriver: ND }),
      Animated.spring(scanScale,   { toValue: 1, useNativeDriver: ND, bounciness: 6 }),
    ]).start();

    cornerLoop.current = Animated.loop(Animated.sequence([
      Animated.timing(cornerAnim, { toValue: 1, duration: 800, useNativeDriver: ND }),
      Animated.timing(cornerAnim, { toValue: 0, duration: 800, useNativeDriver: ND }),
    ]));
    cornerLoop.current.start();

    scanLineLoop.current = Animated.loop(
      Animated.timing(scanLine, { toValue: 1, duration: 1100, useNativeDriver: ND })
    );
    scanLineLoop.current.start();
  };

  const stopScanAnimation = () => {
    scanLineLoop.current?.stop();
    cornerLoop.current?.stop();
    setScanning(false);
    setScanImg(null);
    Animated.timing(gridFade, { toValue: 1, duration: 500, useNativeDriver: ND }).start();
  };

  // ── Core scan logic ─────────────────────────────────────────────────────────

  const runWardrobeVisionScan = async (
    base64: string,
    prompt: string,
  ): Promise<DetectedItem[]> => {
    const result = await generateObject({
      messages: [{
        role: "user",
        content: [
          { type: "image", image: base64 },
          { type: "text", text: prompt },
        ],
      }],
      schema: scanSchema,
    });
    return normalizeDetectedItems(result.items);
  };

  const runSimpleStackScan = async (base64: string): Promise<DetectedItem[]> => {
    const result = await generateObject({
      messages: [{
        role: "user",
        content: [
          { type: "image", image: base64 },
          { type: "text", text: SCAN_PROMPT_SIMPLE_STACK },
        ],
      }],
      schema: simpleStackScanSchema,
    });
    return normalizeSimpleStackItems(result.items);
  };

  const runSimpleStackScanFromText = async (base64: string): Promise<DetectedItem[]> => {
    const result = await generateText({
      messages: [{
        role: "user",
        content: [
          { type: "image", image: base64 },
          { type: "text", text: SCAN_PROMPT_SIMPLE_STACK },
        ],
      }] as any,
    });
    const raw = typeof result === "string" ? result : (result as any)?.text ?? "";
    const parsed = simpleStackScanSchema.parse(extractFirstJsonObject(raw));
    return normalizeSimpleStackItems(parsed.items);
  };

  const doScan = async (uri: string) => {
    startScanAnimation(uri);
    try {
      const base64 = await uriToDataUrl(uri);

      let detectedItems: DetectedItem[] = [];
      try {
        detectedItems = await runWardrobeVisionScan(base64, SCAN_PROMPT_PRIMARY);
      } catch (firstErr) {
        if (__DEV__) {
          console.warn("[wardrobe] primary scan failed, retrying:", firstErr);
        }
        try {
          detectedItems = await runWardrobeVisionScan(base64, SCAN_PROMPT_RETRY);
        } catch (retryErr) {
          if (__DEV__) {
            console.warn("[wardrobe] retry scan failed, using simple stack fallback:", retryErr);
          }
          try {
            detectedItems = await runSimpleStackScan(base64);
          } catch (simpleErr) {
            if (__DEV__) {
              console.warn("[wardrobe] simple object scan failed, using text fallback:", simpleErr);
            }
            detectedItems = await runSimpleStackScanFromText(base64);
          }
        }
      }

      if (detectedItems.length === 0) {
        throw new Error("No clothing items detected");
      }

      setScanPhase("found");
      await new Promise(r => setTimeout(r, 600));
      stopScanAnimation();

      if (detectedItems.length === 1) {
        await addItemsToWardrobe(detectedItems, base64);
      } else {
        setPendingBase64(base64);
        setDetected(detectedItems);
        setSelectedIdxs(new Set(detectedItems.map((_, i) => i)));
      }
    } catch (e) {
      if (__DEV__) console.warn("[wardrobe] scan failed:", e);
      stopScanAnimation();
      Alert.alert(
        "Scan Failed",
        "Could not identify clothing in this photo. Try a brighter shot, or scan a smaller stack (a few pieces at a time).",
        [{ text: "OK" }]
      );
    }
  };

  /**
   * Add one or more detected items to the wardrobe.
   *
   * Phase 1 (instant): items are added with the base64 data URL so the user
   *   sees their images immediately.
   * Phase 2 (background): the image is uploaded to Supabase Storage ONCE
   *   (shared across all items from the same scan), then imageUri is swapped
   *   to the Supabase signed URL and storagePath is recorded for future
   *   signed-URL refresh and deletion.
   */
  const addItemsToWardrobe = async (detectedList: DetectedItem[], base64: string) => {
    const now    = new Date().toISOString();
    const scanId = `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const newItems: WardrobeItem[] = detectedList.map(d => ({
      id:          `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name:        d.name,
      category:    d.category,
      color:       d.color,
      style:       d.style,
      description: d.description,
      imageUri:    base64,   // immediate — shown before upload completes
      addedAt:     now,
      scanGroupId: scanId,
    }));

    // ── Phase 1: instant add ──────────────────────────────────────────────────
    setItems(prev => {
      const updated = [...newItems, ...prev];
      void saveWardrobeLocal(updated);
      return updated;
    });
    void upsertWardrobeItemsToCloud(newItems);
    Animated.timing(gridFade, { toValue: 1, duration: 500, useNativeDriver: ND }).start();

    // ── Phase 2: upload once, upgrade all items from this scan ───────────────
    const itemIds = new Set(newItems.map(i => i.id));
    uploadWardrobeImage(scanId, base64).then(result => {
      if (!result) return; // no session / network — base64 stays as fallback
      const ids = [...itemIds];
      void updateWardrobeItemsStoragePath(ids, result.path);
      setItems(prev => {
        const updated = prev.map(item =>
          itemIds.has(item.id)
            ? { ...item, imageUri: result.signedUrl, storagePath: result.path, scanGroupId: item.scanGroupId ?? scanId }
            : item
        );
        void saveWardrobeLocal(updated);
        void upsertWardrobeItemsToCloud(
          updated.filter((item) => itemIds.has(item.id)),
        );
        return updated;
      });
    });
  };

  const confirmMultiAdd = async () => {
    if (!detected || !pendingBase64) return;
    const toAdd = detected.filter((_, i) => selectedIdxs.has(i));
    setDetected(null);
    setPendingBase64(null);
    setSelectedIdxs(new Set());
    if (toAdd.length === 0) return;
    await addItemsToWardrobe(toAdd, pendingBase64);
  };

  const toggleDetected = (idx: number) => {
    setSelectedIdxs(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  // ── Pickers ─────────────────────────────────────────────────────────────────

  const handleAdd = () => {
    Animated.sequence([
      Animated.spring(addBtnScale, { toValue: 0.88, useNativeDriver: ND, speed: 40, bounciness: 4 }),
      Animated.spring(addBtnScale, { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 10 }),
    ]).start();
    setSourceOpen(true);
  };

  const schedulePickerAfterSheetClose = (launch: () => void) => {
    pendingPickerLaunch.current = launch;
    setSourceOpen(false);
  };

  const pickFromCamera = () => {
    schedulePickerAfterSheetClose(async () => {
      if (!(await ensureCameraPermission())) return;
      interstitialAdService.setBlocked("camera", true);
      try {
        const result = await ImagePicker.launchCameraAsync({
          quality: 0.85,
          mediaTypes: ["images"],
        });
        if (!result.canceled) doScan(result.assets[0].uri);
      } finally {
        interstitialAdService.setBlocked("camera", false);
      }
    });
  };

  const pickFromGallery = () => {
    schedulePickerAfterSheetClose(async () => {
      if (!(await ensureMediaLibraryPermission())) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        quality: 0.85,
        mediaTypes: ["images"],
      });
      if (!result.canceled) doScan(result.assets[0].uri);
    });
  };

  // ── Delete ───────────────────────────────────────────────────────────────────

  const confirmRemove = (item: WardrobeItem) => {
    setViewItem(null);
    Alert.alert(
      "Remove Item",
      `Remove "${item.name}" from your wardrobe?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => removeItem(item.id) },
      ]
    );
  };

  /**
   * Remove an item from the wardrobe.
   * Only deletes from Supabase Storage if no other wardrobe item shares the
   * same storagePath (i.e. came from the same scan / photo upload).
   */
  const removeItem = (id: string) => {
    void deleteWardrobeItemsFromCloud([id]);
    setItems(prev => {
      const target  = prev.find(i => i.id === id);
      const updated = prev.filter(i => i.id !== id);

      if (target?.storagePath) {
        const stillUsed = updated.some(i => i.storagePath === target.storagePath);
        if (!stillUsed) deleteWardrobeImage(target.storagePath);
      }

      void saveWardrobeLocal(updated);
      return updated;
    });
  };

  const removeScanGroup = (group: WardrobeItem[]) => {
    const ids = new Set(group.map((i) => i.id));
    const path = group[0]?.storagePath;
    void deleteWardrobeItemsFromCloud([...ids]);
    setStackGroup(null);
    setItems((prev) => {
      const updated = prev.filter((i) => !ids.has(i.id));
      if (path) {
        const stillUsed = updated.some((i) => i.storagePath === path);
        if (!stillUsed) deleteWardrobeImage(path);
      }
      void saveWardrobeLocal(updated);
      return updated;
    });
  };

  const confirmRemoveGroup = (group: WardrobeItem[]) => {
    Alert.alert(
      "Remove stack",
      `Remove all ${group.length} items from this photo?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Remove all", style: "destructive", onPress: () => removeScanGroup(group) },
      ],
    );
  };

  // ── Derived ─────────────────────────────────────────────────────────────────

  /** Counts per category — used to label filter pills */
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: items.length };
    for (const cat of CATEGORIES) if (cat !== "All") counts[cat] = 0;
    for (const it of items) counts[it.category] = (counts[it.category] ?? 0) + 1;
    return counts;
  }, [items]);

  /**
   * Scan groups (filter-respecting, view-agnostic).
   * Every item is grouped by its scan photo. A group appears in the result
   * if at least one of its pieces matches the active filter — this is the
   * fix for the previous behaviour where filtering silently broke groups.
   */
  const scanGroups = useMemo<WardrobeItem[][]>(() => {
    const groupMap = new Map<string, WardrobeItem[]>();
    const order: string[] = [];
    for (const it of items) {
      const k = wardrobeGroupKey(it);
      let arr = groupMap.get(k);
      if (!arr) {
        arr = [];
        groupMap.set(k, arr);
        order.push(k);
      }
      arr.push(it);
    }
    const groups = order.map((k) => groupMap.get(k)!);
    if (filter === "All") return groups;
    return groups.filter((g) => g.some((i) => i.category === filter));
  }, [items, filter]);

  /**
   * Pieces-view layout rows.
   * Solo scans render as 2-col grid tiles (paired automatically by flex-wrap).
   * Multi-piece scans render as full-width "linked cluster" cards — one
   * photo + a list of every piece inside — so the user never sees the same
   * photo repeated across tiles.
   */
  type PiecesRow =
    | { kind: "solos"; items: WardrobeItem[] }
    | { kind: "cluster"; group: WardrobeItem[] };

  const piecesRows = useMemo<PiecesRow[]>(() => {
    const rows: PiecesRow[] = [];
    let solos: WardrobeItem[] = [];
    const flushSolos = () => {
      if (solos.length > 0) {
        rows.push({ kind: "solos", items: solos });
        solos = [];
      }
    };
    for (const g of scanGroups) {
      if (g.length === 1) {
        solos.push(g[0]);
      } else {
        flushSolos();
        rows.push({ kind: "cluster", group: g });
      }
    }
    flushSolos();
    return rows;
  }, [scanGroups]);

  /** Flattened piece cards for native-ad spacing (solo tiles + cluster cards). */
  type PieceCard =
    | { kind: "solo"; item: WardrobeItem; key: string }
    | { kind: "cluster"; group: WardrobeItem[]; key: string };

  const pieceCards = useMemo<PieceCard[]>(() => {
    const cards: PieceCard[] = [];
    for (const row of piecesRows) {
      if (row.kind === "solos") {
        for (const item of row.items) {
          cards.push({ kind: "solo", item, key: `solo-${item.id}` });
        }
      } else {
        const gk = wardrobeGroupKey(row.group[0]);
        cards.push({ kind: "cluster", group: row.group, key: `cluster-${gk}` });
      }
    }
    return cards;
  }, [piecesRows]);

  const photoAdChunks = useMemo(
    () => chunkWithNativeAds(scanGroups, showNativeAds),
    [scanGroups, showNativeAds],
  );

  const pieceAdChunks = useMemo(
    () => chunkWithNativeAds(pieceCards, showNativeAds),
    [pieceCards, showNativeAds],
  );

  const cloudCount  = items.filter(i => !!i.storagePath).length;
  const scanLineY   = scanLine.interpolate({ inputRange: [0, 1], outputRange: [0, 260] });
  const cornerOp    = cornerAnim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  const emptyFloatY = emptyFloat.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
  const emptyGlow   = emptyPulse.interpolate({ inputRange: [0, 1], outputRange: [0.05, 0.16] });
  const addBtnOp    = addBtnGlow.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  const loadingShimmerOp = loadingShimmer.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });

  const orbitalLayout = useMemo(() => {
    if (!stackGroup?.length) return null;
    const sortedOrb = sortScanPeers(stackGroup);
    const n = sortedOrb.length;
    const cx = ORBITAL_STAGE_W / 2;
    const imgW = Math.min(ORBITAL_STAGE_W - 40, Math.min(width - 52, 300));
    const imgH = Math.min(imgW * 1.15, Math.min(316, ORBITAL_STAGE_H * 0.56));
    const topPadImg = Math.max(26, Math.round((ORBITAL_STAGE_H - imgH) * 0.28));
    const cyImg = topPadImg + imgH / 2;
    const Rout = clamp(
      Math.min(ORBITAL_STAGE_W * 0.43, 138 + Math.min(n, 6) * 6),
      imgW / 2 + 40,
      182,
    );
    const pillH = 44;
    const pillMidY = pillH / 2;

    const labels = sortedOrb.map((item, i) => {
      const theta = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(n, 1);
      const lxRaw = cx + Rout * Math.cos(theta);
      const ly = cyImg + Rout * Math.sin(theta);
      const ix = clamp(
        cx + Math.cos(theta) * (imgW / 2) * 0.92,
        cx - imgW / 2 + 8,
        cx + imgW / 2 - 8,
      );
      const iy = clamp(
        cyImg + Math.sin(theta) * (imgH / 2) * 0.92,
        topPadImg + 8,
        topPadImg + imgH - 8,
      );
      const left = clamp(lxRaw - ORBIT_LABEL_PILL_W / 2, 8, ORBITAL_STAGE_W - ORBIT_LABEL_PILL_W - 8);
      const top = clamp(ly - pillMidY, 8, ORBITAL_STAGE_H - pillH - 8);
      const pillCx = left + ORBIT_LABEL_PILL_W / 2;
      const pillCy = top + pillMidY;
      const lineStartX = pillCx >= cx ? left + 12 : left + ORBIT_LABEL_PILL_W - 12;
      const polyPts = `${lineStartX},${pillCy} ${ix},${pillCy} ${ix},${iy}`;
      const catTint = CAT_COLORS[item.category] || colors.primary;
      return {
        item,
        left,
        top,
        ix,
        iy,
        polyPts,
        catTint,
      };
    });

    return {
      sortedOrb,
      photoUri: sortedOrb[0].imageUri,
      cx,
      cyImg,
      imgW,
      imgH,
      topPadImg,
      labels,
    };
  }, [stackGroup]);

  const activeInsightData = viewItem ? wardrobeInsights[viewItem.id] : undefined;
  const activeLookPreview = viewItem ? wardrobeLookPreviews[viewItem.id] : undefined;

  const requestLookPreview = (item: WardrobeItem, force = false) => {
    if (!profilePhoto) return;
    if (!isPremium) {
      setShowPaywall(true);
      return;
    }
    if (!force && wardrobeLookPreviews[item.id]) return;
    wardrobeLookMutation.mutate({
      item,
      profileUri: profilePhoto,
      insight: wardrobeInsights[item.id],
    });
  };

  // ── Tile renderers ──────────────────────────────────────────────────────────

  type GridOpacity =
    | Animated.AnimatedInterpolation<number>
    | Animated.Value
    | number;

  const renderSoloTile = (item: WardrobeItem, opacityVal: GridOpacity) => {
    const catTint = CAT_COLORS[item.category] || colors.primary;
    return (
      <TouchableOpacity
        key={item.id}
        activeOpacity={0.88}
        onPress={() => setViewItem(item)}
      >
        <Animated.View style={[styles.tileShadow, { opacity: opacityVal }]}>
          <View style={styles.tile}>
            <View style={styles.tileImgWrap}>
              <Image
                source={{ uri: item.imageUri }}
                style={styles.tileImg}
                resizeMode="cover"
              />
              <View style={styles.tileImgScrim} pointerEvents="none" />
              <TouchableOpacity
                style={styles.tileRemove}
                onPress={() => confirmRemove(item)}
                hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
              >
                <X size={11} color="#fff" strokeWidth={2.5} />
              </TouchableOpacity>
            </View>
            <View style={styles.tileFooter}>
              <View style={[styles.tileColorDot, { backgroundColor: catTint }]} />
              <Text style={styles.tileName} numberOfLines={1}>{item.name}</Text>
            </View>
          </View>
        </Animated.View>
      </TouchableOpacity>
    );
  };

  const renderStackTile = (group: WardrobeItem[], opacityVal: GridOpacity) => {
    const gkey = wardrobeGroupKey(group[0]);
    const photo = group[0].imageUri;
    return (
      <TouchableOpacity
        key={gkey}
        activeOpacity={0.88}
        onPress={() => setStackGroup(sortScanPeers(group))}
      >
        <Animated.View style={[styles.tileShadow, { opacity: opacityVal }]}>
          <View style={styles.tile}>
            <View style={styles.tileImgWrap}>
              <Image
                source={{ uri: photo }}
                style={styles.tileImg}
                resizeMode="cover"
              />
              <View style={styles.tileImgScrim} pointerEvents="none" />
              <View style={styles.stackGridBadge}>
                <Layers size={11} color="#fff" strokeWidth={2.4} />
                <Text style={styles.stackGridBadgeTxt}>{group.length}</Text>
              </View>
              <TouchableOpacity
                style={styles.tileRemove}
                onPress={() => confirmRemoveGroup(group)}
                hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
              >
                <X size={11} color="#fff" strokeWidth={2.5} />
              </TouchableOpacity>
            </View>
            <View style={styles.tileFooter}>
              <View style={[styles.tileColorDot, { backgroundColor: colors.primary }]} />
              <Text style={styles.tileName} numberOfLines={1}>
                {group.length} pieces
              </Text>
            </View>
          </View>
        </Animated.View>
      </TouchableOpacity>
    );
  };

  /**
   * Linked-cluster card (Pieces view only).
   * Shows the source photo once + a tappable row per piece, so pieces that
   * share a photo stay visually connected and the photo never repeats.
   */
  const renderClusterCard = (group: WardrobeItem[]) => {
    const gkey = wardrobeGroupKey(group[0]);
    const photo = group[0].imageUri;
    const visible =
      filter === "All" ? group : group.filter((p) => p.category === filter);
    const hiddenCount = group.length - visible.length;
    return (
      <View key={`cluster-${gkey}`} style={styles.clusterCardShadow}>
      <View style={styles.clusterCard}>
        <View style={styles.clusterHeader}>
          <View style={styles.clusterHeaderLeft}>
            <View style={styles.clusterHeaderIconChip}>
              <Layers size={12} color={colors.primary} strokeWidth={2.4} />
            </View>
            <Text style={styles.clusterHeaderTitle}>{group.length} linked pieces</Text>
            <Text style={styles.clusterHeaderSub}>· one photo</Text>
          </View>
          <TouchableOpacity
            style={styles.clusterRemove}
            onPress={() => confirmRemoveGroup(group)}
            hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
          >
            <X size={12} color={colors.textMuted} strokeWidth={2.5} />
          </TouchableOpacity>
        </View>

        <View style={styles.clusterBody}>
          <TouchableOpacity
            style={styles.clusterPhoto}
            activeOpacity={0.88}
            onPress={() => setStackGroup(sortScanPeers(group))}
          >
            <Image source={{ uri: photo }} style={styles.clusterPhotoImg} resizeMode="cover" />
            <View style={styles.clusterPhotoOverlay} pointerEvents="none">
              <Layers size={10} color="#fff" strokeWidth={2.2} />
              <Text style={styles.clusterPhotoOverlayTxt}>MAP</Text>
            </View>
          </TouchableOpacity>

          <View style={styles.clusterList}>
            {visible.map((piece, pi) => (
              <TouchableOpacity
                key={piece.id}
                style={[
                  styles.clusterPieceRow,
                  pi < visible.length - 1 && styles.clusterPieceRowSep,
                ]}
                activeOpacity={0.7}
                onPress={() => setViewItem(piece)}
              >
                <View
                  style={[
                    styles.clusterDot,
                    { backgroundColor: CAT_COLORS[piece.category] || colors.primary },
                  ]}
                />
                <View style={styles.clusterTextWrap}>
                  <Text style={styles.clusterPieceName} numberOfLines={1}>
                    {piece.name}
                  </Text>
                  <Text style={styles.clusterPieceMeta} numberOfLines={1}>
                    {piece.category} · {piece.color}
                  </Text>
                </View>
                <ChevronRight size={14} color={colors.textMuted} strokeWidth={2} />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {hiddenCount > 0 ? (
          <View style={styles.clusterHiddenRow}>
            <Text style={styles.clusterHiddenTxt}>
              +{hiddenCount} other piece{hiddenCount !== 1 ? "s" : ""} hidden by current filter
            </Text>
          </View>
        ) : null}
      </View>
      </View>
    );
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.bgOrb} />

      {/* ── Scan overlay ── */}
      {scanning && scanImg && (
        <Animated.View style={[styles.scanOverlay, { opacity: scanOpacity, transform: [{ scale: scanScale }] }]}>
          <View style={styles.scanBox}>
            <Image source={{ uri: scanImg }} style={styles.scanImage} resizeMode="contain" />
            {[{ top: 0, left: 0 }, { top: 0, right: 0 }, { bottom: 0, left: 0 }, { bottom: 0, right: 0 }].map((pos, i) => (
              <Animated.View key={i} style={[styles.corner, pos, { opacity: cornerOp }, i === 1 && styles.cornerTR, i === 2 && styles.cornerBL, i === 3 && styles.cornerBR]} />
            ))}
            {scanPhase === "detecting" && (
              <Animated.View style={[styles.scanLineBar, { transform: [{ translateY: scanLineY }] }]}>
                <View style={styles.scanLineGlow} />
              </Animated.View>
            )}
            <View style={[styles.scanGrid, { pointerEvents: "none" }]}>
              {[1, 2].map(i => <View key={i} style={[styles.scanGridH, { top: `${i * 33}%` as any }]} />)}
              {[1, 2].map(i => <View key={i} style={[styles.scanGridV, { left: `${i * 33}%` as any }]} />)}
            </View>
          </View>
          <View style={styles.scanStatus}>
            <View style={[styles.scanStatusDot, scanPhase === "found" && { backgroundColor: colors.success }]} />
            <Text style={styles.scanStatusText}>
              {scanPhase === "detecting" ? `DETECTING ITEMS${scanDots}` : "ITEMS FOUND ✓"}
            </Text>
          </View>
          <Text style={styles.scanSub}>
            {scanPhase === "detecting"
              ? "AI is scanning for all clothing items in this photo"
              : "Processing your wardrobe items…"}
          </Text>
        </Animated.View>
      )}

      {/* ── Multi-item selection sheet ── */}
      {detected && detected.length > 1 && (
        <View style={styles.multiOverlay}>
          <TouchableOpacity style={styles.multiBackdrop} onPress={() => { setDetected(null); setPendingBase64(null); }} />
          <View style={styles.multiSheet}>
            <View style={styles.multiSheetTop}>
              <View style={styles.multiHandle} />
              <View style={styles.multiHeader}>
                <View style={styles.multiHeaderLeft}>
                  <ScanSearch size={16} color={colors.primary} strokeWidth={2} />
                  <Text style={styles.multiTitle}>{detected.length} Items Detected</Text>
                </View>
                <TouchableOpacity onPress={() => { setDetected(null); setPendingBase64(null); }} style={styles.multiClose}>
                  <X size={16} color={colors.textMuted} strokeWidth={2} />
                </TouchableOpacity>
              </View>
              <Text style={styles.multiSub}>Select the items you want to add to your wardrobe</Text>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              style={styles.multiList}
              contentContainerStyle={styles.multiListContent}
            >
              {detected.map((d, i) => {
                const selected  = selectedIdxs.has(i);
                const catColor  = CAT_COLORS[d.category] || colors.primary;
                return (
                  <TouchableOpacity
                    key={i}
                    style={[styles.multiItem, selected && styles.multiItemSelected]}
                    onPress={() => toggleDetected(i)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.multiItemLeft}>
                      {selected
                        ? <CheckCircle2 size={22} color={colors.primary} strokeWidth={2} />
                        : <Circle       size={22} color={colors.cardBorder} strokeWidth={1.5} />
                      }
                      <View style={styles.multiItemInfo}>
                        <View style={styles.multiItemNameRow}>
                          <Text style={styles.multiItemName}>{d.name}</Text>
                          <View style={[styles.multiCatBadge, { backgroundColor: catColor + "22", borderColor: catColor + "55" }]}>
                            <Text style={[styles.multiCatTxt, { color: catColor }]}>{d.category}</Text>
                          </View>
                        </View>
                        <Text style={styles.multiItemColor}>{d.color} · {d.style}</Text>
                        <Text style={styles.multiItemDesc} numberOfLines={2}>{d.description}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={[styles.multiActions, { paddingBottom: 16 + tabSheetPad }]}>
              <TouchableOpacity
                style={styles.multiSelectAll}
                onPress={() => setSelectedIdxs(
                  selectedIdxs.size === detected.length
                    ? new Set()
                    : new Set(detected.map((_, i) => i))
                )}
                activeOpacity={0.7}
              >
                <Text style={styles.multiSelectAllTxt}>
                  {selectedIdxs.size === detected.length ? "Deselect All" : "Select All"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.multiAddBtn, selectedIdxs.size === 0 && styles.multiAddBtnOff]}
                onPress={confirmMultiAdd}
                disabled={selectedIdxs.size === 0}
                activeOpacity={0.85}
              >
                <Plus size={16} color={colors.bg} strokeWidth={2.5} />
                <Text style={styles.multiAddBtnTxt}>
                  Add {selectedIdxs.size} Item{selectedIdxs.size !== 1 ? "s" : ""}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* ── Source picker ── */}
      <Modal
        visible={sourceOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onDismiss={Platform.OS === "ios" ? flushPendingImagePicker : undefined}
        onRequestClose={() => {
          pendingPickerLaunch.current = null;
          setSourceOpen(false);
        }}
      >
        <View style={styles.pickerOverlay}>
          <Pressable
            style={styles.pickerBackdrop}
            onPress={() => {
              pendingPickerLaunch.current = null;
              setSourceOpen(false);
            }}
          />
          <View style={[styles.pickerSheet, { paddingBottom: 20 + modalSheetPad }]}>
            <View style={styles.pickerHandle} />
            <Text style={styles.pickerTitle}>Add to Wardrobe</Text>
            <Text style={styles.pickerSub}>One item or a full pile AI detects everything and saves to your cloud wardrobe</Text>
            <View style={styles.pickerTilesRow}>
              <Animated.View style={[{ flex: 1.5 }, { transform: [{ scale: pickerCamScale }] }]}>
                <TouchableOpacity style={styles.pickerCamTile} onPress={pickFromCamera}
                  onPressIn={() => pickerPressIn(pickerCamScale)} onPressOut={() => pickerPressOut(pickerCamScale)} activeOpacity={1}>
                  <View style={styles.pickerCamGlow} />
                  <View style={styles.pickerCamIconWrap}><Camera size={28} color={colors.bg} strokeWidth={1.8} /></View>
                  <Text style={styles.pickerCamTitle}>Take Photo</Text>
                  <Text style={styles.pickerCamSub}>Use your camera</Text>
                  <View style={styles.pickerCamArrow}><Text style={styles.pickerCamArrowTxt}>→</Text></View>
                </TouchableOpacity>
              </Animated.View>
              <Animated.View style={[{ flex: 1 }, { transform: [{ scale: pickerGalScale }] }]}>
                <TouchableOpacity style={styles.pickerGalTile} onPress={pickFromGallery}
                  onPressIn={() => pickerPressIn(pickerGalScale)} onPressOut={() => pickerPressOut(pickerGalScale)} activeOpacity={1}>
                  <View style={styles.pickerGalIconWrap}><ImageIcon size={24} color={colors.primary} strokeWidth={1.8} /></View>
                  <Text style={styles.pickerGalTitle}>Gallery</Text>
                  <Text style={styles.pickerGalSub}>Pick a photo</Text>
                </TouchableOpacity>
              </Animated.View>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Item detail modal ── */}
      <Modal
        visible={!!viewItem}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setViewItem(null)}
      >
        <View style={styles.detailOverlay}>
          <Pressable style={styles.detailFlexDismiss} onPress={() => setViewItem(null)} />
          <View style={styles.detailSheet}>
            {viewItem && (
              <>
                <TouchableOpacity style={styles.detailClose} onPress={() => setViewItem(null)}>
                  <X size={16} color={colors.textMuted} strokeWidth={2} />
                </TouchableOpacity>

                <ScrollView
                  style={styles.detailScroll}
                  contentContainerStyle={[styles.detailScrollInner, { paddingBottom: 16 + modalSheetPad }]}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {viewItemPeers.length > 1 ? (
                    <View style={[styles.detailMultiBanner, { borderLeftColor: CAT_COLORS[viewItem.category] || colors.primary }]}>
                      <Shirt size={18} color={CAT_COLORS[viewItem.category] || colors.primary} strokeWidth={2} />
                      <View style={styles.detailMultiBannerText}>
                        <Text style={styles.detailMultiKicker}>Piece from photo scan</Text>
                        <Text style={styles.detailMultiTitle} numberOfLines={2}>{viewItem.name}</Text>
                        <Text style={styles.detailMultiCaption}>
                          Labels around the Explore view point to detected items sharing this image.
                        </Text>
                      </View>
                    </View>
                  ) : null}

                  <Image source={{ uri: viewItem.imageUri }} style={styles.detailImg} resizeMode="contain" />

                  <View style={styles.detailBody}>
                    <View style={styles.detailNameRow}>
                      <Text style={styles.detailName}>{viewItem.name}</Text>
                      <View style={[styles.detailCatBadge, { backgroundColor: (CAT_COLORS[viewItem.category] || colors.primary) + "22" }]}>
                        <Text style={[styles.detailCatTxt, { color: CAT_COLORS[viewItem.category] || colors.primary }]}>{viewItem.category}</Text>
                      </View>
                    </View>
                    <Text style={styles.detailMeta}>{viewItem.color} · {viewItem.style}</Text>
                    {!!viewItem.description ? (
                      <View style={styles.detailDescRow}>
                        <Info size={12} color={colors.textMuted} strokeWidth={2} />
                        <Text style={styles.detailDesc}>{viewItem.description}</Text>
                      </View>
                    ) : null}
                    <View style={styles.detailFooterRow}>
                      <Text style={styles.detailDate}>
                        Added {new Date(viewItem.addedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                      </Text>
                      {viewItem.storagePath ? (
                        <View style={styles.cloudBadge}>
                          <Cloud size={11} color={colors.success} strokeWidth={2} />
                          <Text style={styles.cloudBadgeTxt}>Cloud</Text>
                        </View>
                      ) : (
                        <View style={styles.cloudBadge}>
                          <CloudOff size={11} color={colors.textMuted} strokeWidth={2} />
                          <Text style={[styles.cloudBadgeTxt, { color: colors.textMuted }]}>Local only</Text>
                        </View>
                      )}
                    </View>
                  </View>

                  <View style={styles.detailAiWrap}>
                    <View style={styles.detailAiHeadingRow}>
                      <ClipboardList size={14} color={colors.primary} strokeWidth={2.2} />
                      <Text style={styles.detailAiHeading}>Personal style breakdown</Text>
                    </View>
                    <Text style={styles.detailAiSubheading}>
                      Powered by AI using this piece plus your Style Preferences from Profile.
                    </Text>

                    {(wardrobeInsightMutation.isPending
                      && wardrobeInsightMutation.variables?.id === viewItem.id
                      && !activeInsightData) ? (
                        <ActivityIndicator style={styles.detailAiSpinner} color={colors.primary} size="large" />
                      ) : null}

                    {wardrobeInsightMutation.isError && !activeInsightData ? (
                      <TouchableOpacity
                        style={styles.detailAiRetryBtn}
                        onPress={() => wardrobeInsightMutation.mutate(viewItem)}
                        activeOpacity={0.82}
                      >
                        <Paintbrush size={14} color={colors.bg} strokeWidth={2} />
                        <Text style={styles.detailAiRetryTxt}>Generate style insight</Text>
                      </TouchableOpacity>
                    ) : null}

                    {activeInsightData ? (
                      <>
                        <Text style={styles.detailAiSummary}>{activeInsightData.personalized_summary}</Text>

                        <Text style={styles.detailAiBlockTitle}>Strengths — what works well</Text>
                        {activeInsightData.strengths.map((ln, ix) => (
                          <Text key={`s-${ix}`} style={styles.detailAiBulletGood}>• {ln}</Text>
                        ))}

                        <Text style={[styles.detailAiBlockTitle, styles.detailAiBlockTitleSpaced]}>Watch-outs — tweak mindfully</Text>
                        {activeInsightData.watchouts.map((ln, ix) => (
                          <Text key={`w-${ix}`} style={styles.detailAiBulletCaution}>• {ln}</Text>
                        ))}

                        <Text style={[styles.detailAiBlockTitle, styles.detailLooksTitle]}>Suggested outfits using this piece</Text>
                        {activeInsightData.suggested_looks.map((look, ix) => (
                          <View key={`lk-${ix}`} style={styles.detailLookCard}>
                            <Text style={styles.detailLookTitle}>{look.title}</Text>
                            <Text style={styles.detailLookDesc}>{look.description}</Text>
                            <View style={styles.detailLookPieces}>
                              {look.pairing_pieces.map((piece, ji) => (
                                <Text key={`p-${ji}`} style={styles.detailLookPiece}>{piece}</Text>
                              ))}
                            </View>
                          </View>
                        ))}
                      </>
                    ) : null}

                    <View style={styles.detailLookOnYouSection}>
                      <View style={styles.detailAiHeadingRow}>
                        <User size={14} color={colors.primary} strokeWidth={2.2} />
                        <Text style={styles.detailAiHeading}>You in this piece</Text>
                      </View>
                      <Text style={styles.detailLookOnYouSub}>
                        AI preview from your Profile photo face and expression stay exactly the same.
                      </Text>

                      {!profilePhoto ? (
                        <ReferencePhotoGuide feature="Wardrobe previews" compact />
                      ) : null}

                      {profilePhoto && !isPremium && !activeLookPreview ? (
                        <TouchableOpacity
                          style={styles.detailLookOnYouCta}
                          onPress={() => setShowPaywall(true)}
                          activeOpacity={0.85}
                        >
                          <Text style={styles.detailLookOnYouCtaTxt}>
                            Unlock Premium to see yourself wearing this piece
                          </Text>
                        </TouchableOpacity>
                      ) : null}

                      {profilePhoto
                        && wardrobeLookMutation.isPending
                        && wardrobeLookMutation.variables?.item.id === viewItem.id
                        && !activeLookPreview ? (
                          <View style={styles.detailLookOnYouLoading}>
                            <ActivityIndicator color={colors.primary} size="small" />
                            <Text style={styles.detailLookOnYouLoadingTxt}>
                              Styling this piece on you…
                            </Text>
                          </View>
                        ) : null}

                      {profilePhoto && wardrobeLookMutation.isError && !activeLookPreview ? (
                        <TouchableOpacity
                          style={styles.detailAiRetryBtn}
                          onPress={() => requestLookPreview(viewItem, true)}
                          activeOpacity={0.82}
                        >
                          <Paintbrush size={14} color={colors.bg} strokeWidth={2} />
                          <Text style={styles.detailAiRetryTxt}>Generate your look</Text>
                        </TouchableOpacity>
                      ) : null}

                      {profilePhoto && activeLookPreview ? (
                        <>
                          <View style={styles.detailLookOnYouImgWrap}>
                            <Image
                              source={{ uri: activeLookPreview }}
                              style={[
                                styles.detailLookOnYouImg,
                                wardrobeLookMutation.isPending
                                  && wardrobeLookMutation.variables?.item.id === viewItem.id
                                  ? { opacity: 0.35 }
                                  : null,
                              ]}
                              resizeMode="contain"
                            />
                            {wardrobeLookMutation.isPending
                              && wardrobeLookMutation.variables?.item.id === viewItem.id ? (
                                <View style={styles.detailLookOnYouImgPending}>
                                  <ActivityIndicator color={colors.primary} size="large" />
                                </View>
                              ) : null}
                          </View>
                          <View style={styles.detailLookOnYouActions}>
                            <View style={styles.detailFaceBadge}>
                              <ScanFace size={10} color={colors.primary} strokeWidth={2} />
                              <Text style={styles.detailFaceBadgeTxt}>Face preserved</Text>
                            </View>
                            <TouchableOpacity
                              style={styles.detailLookOnYouRegen}
                              onPress={() => requestLookPreview(viewItem, true)}
                              disabled={wardrobeLookMutation.isPending}
                              activeOpacity={0.82}
                            >
                              <RotateCcw size={13} color={colors.textSecondary} strokeWidth={2} />
                              <Text style={styles.detailLookOnYouRegenTxt}>Regenerate</Text>
                            </TouchableOpacity>
                          </View>
                        </>
                      ) : null}
                    </View>
                  </View>

                  <TouchableOpacity style={styles.detailRemoveBtn} onPress={() => confirmRemove(viewItem)} activeOpacity={0.8}>
                    <X size={14} color={colors.accent} strokeWidth={2.5} />
                    <Text style={styles.detailRemoveTxt}>Remove from Wardrobe</Text>
                  </TouchableOpacity>
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* ── Collection explore: shared photo + orbital labels ── */}
      <Modal
        visible={!!stackGroup?.length}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setStackGroup(null)}
      >
        <View style={styles.stackModalRoot}>
          <Pressable style={styles.stackTapDismiss} onPress={() => setStackGroup(null)} />
          <View
            style={[styles.stackModalContent, { paddingBottom: 24 + modalSheetPad }]}
            pointerEvents="box-none"
          >
            <View style={styles.stackModalHeader}>
              <Text style={styles.stackModalTitle}>
                {orbitalLayout ? `${orbitalLayout.sortedOrb.length} pieces · one wardrobe photo` : "Pieces in this photo"}
              </Text>
              <Text style={styles.stackModalSub}>
                Callouts point at the photo · tap a label (not the image) for AI style notes
              </Text>
            </View>
            {orbitalLayout ? (
              <View style={[styles.orbitalStage, { width: ORBITAL_STAGE_W, height: ORBITAL_STAGE_H }]}>
                <View
                  style={[
                    styles.orbitalImageFrame,
                    {
                      width: orbitalLayout.imgW,
                      height: orbitalLayout.imgH,
                      left: orbitalLayout.cx - orbitalLayout.imgW / 2,
                      top: orbitalLayout.topPadImg,
                    },
                  ]}
                  pointerEvents="none"
                >
                  <Image source={{ uri: orbitalLayout.photoUri }} style={styles.orbitalImageInner} resizeMode="cover" />
                </View>

                <Animated.View style={[styles.orbitalSvgWrap, { opacity: orbitConnectorPulseRef }]} pointerEvents="none">
                  <Svg width={ORBITAL_STAGE_W} height={ORBITAL_STAGE_H}>
                    {orbitalLayout.labels.map(({ polyPts, catTint, ix, iy }, idx) => (
                      <Polyline
                        key={`orb-line-${idx}`}
                        points={polyPts}
                        fill="none"
                        stroke={catTint}
                        strokeOpacity={0.72}
                        strokeWidth={2.25}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                    {orbitalLayout.labels.map(({ ix, iy, catTint }, idx) => (
                      <SvgCircle
                        key={`orb-tip-${idx}`}
                        cx={ix}
                        cy={iy}
                        r={4}
                        fill={catTint}
                        fillOpacity={0.92}
                      />
                    ))}
                  </Svg>
                </Animated.View>

                <Animated.View style={[styles.orbitalLabelLayer, { opacity: orbitUiOpacityRef }]} pointerEvents="box-none">
                  {orbitalLayout.labels.map(({ item, left, top, catTint }) => (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.orbitalNamePill, { left, top, borderColor: `${catTint}BB` }]}
                      onPress={() => {
                        setStackGroup(null);
                        setViewItem(item);
                      }}
                      activeOpacity={0.9}
                    >
                      <View style={[styles.orbitalNameDot, { backgroundColor: catTint }]} />
                      <Text style={styles.orbitalNameTxt} numberOfLines={3}>{item.name}</Text>
                    </TouchableOpacity>
                  ))}
                </Animated.View>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* ── Action bar + filters + list (column fills screen) ── */}
      <View style={styles.mainColumn}>
        <ActionBar
          dense
          title="Wardrobe"
          subtitle={
            loading
              ? "Loading your closet…"
              : syncing
                ? `Syncing ${cloudCount} item${cloudCount !== 1 ? "s" : ""} to cloud…`
                : `${items.length} item${items.length !== 1 ? "s" : ""} · ${cloudCount} in cloud`
          }
          rightContent={
            <Animated.View style={{ transform: [{ scale: addBtnScale }] }}>
              <TouchableOpacity style={styles.addBtn} onPress={handleAdd} disabled={scanning} activeOpacity={0.85}>
                <Animated.View style={[styles.addBtnGlow, { opacity: addBtnOp }]} />
                <Plus size={20} color={colors.bg} strokeWidth={2.5} />
              </TouchableOpacity>
            </Animated.View>
          }
        />

        {/* ── Wardrobe Intelligence (rotating insight) ── */}
        {!loading && items.length > 0 && (
          <View style={styles.intelWrap}>
            <WardrobeIntelligenceCard items={items} />
          </View>
        )}

        {/* ── Initial load ── */}
        {loading && (
          <View style={styles.loadingWrap}>
            <Animated.View style={{ opacity: loadingShimmerOp }}>
              <Shirt size={42} color={colors.primary} strokeWidth={1.3} />
            </Animated.View>
            <Text style={styles.loadingText}>Loading your wardrobe…</Text>
          </View>
        )}

        {/* ── View mode toggle (Pieces / Photos) ── */}
        {!loading && items.length > 0 && (
          <View style={styles.viewToggleWrap}>
            <View style={styles.viewToggleRow}>
              {([
                { key: "pieces", label: "Pieces", Icon: LayoutGrid },
                { key: "photos", label: "Photos", Icon: Images },
              ] as const).map(({ key, label, Icon }) => {
                const active = viewMode === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[styles.viewToggleBtn, active && styles.viewToggleBtnActive]}
                    onPress={() => setViewMode(key)}
                    activeOpacity={0.85}
                  >
                    <Icon
                      size={13}
                      color={active ? colors.bg : colors.textSecondary}
                      strokeWidth={2.2}
                    />
                    <Text style={[styles.viewToggleTxt, active && styles.viewToggleTxtActive]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* ── Category filter ── */}
        {!loading && items.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
            style={styles.filterScroll}
          >
            {CATEGORIES.map(cat => {
              const active = filter === cat;
              const count = categoryCounts[cat] ?? 0;
              const dotColor = cat === "All" ? colors.primary : (CAT_COLORS[cat] || colors.primary);
              return (
                <TouchableOpacity
                  key={cat}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                  onPress={() => setFilter(cat)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.filterDot, { backgroundColor: active ? colors.bg : dotColor, opacity: active ? 0.5 : 1 }]} />
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>{cat}</Text>
                  <View style={[styles.filterCountBox, active && styles.filterCountBoxActive]}>
                    <Text style={[styles.filterCountTxt, active && styles.filterCountTxtActive]}>
                      {count}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* ── Empty state ── */}
        {!loading && items.length === 0 && !scanning && (
          <View style={styles.emptyWrap}>
          <View style={styles.emptyEmblemClip}>
            <Animated.View style={[styles.emptyEmblemStage, { transform: [{ translateY: emptyFloatY }] }]}>
              <Animated.View style={[styles.emptyIconGlow, { opacity: emptyGlow }]} />
              <Animated.View
                style={[
                  styles.emptyPulseRing,
                  { transform: [{ scale: emptyPulseScale }], opacity: emptyPulseOp },
                ]}
              />
              <View style={styles.emptyIconRing}>
                <View style={styles.emptyIconInner}>
                  <Shirt size={40} color={colors.primary} strokeWidth={1.3} />
                </View>
              </View>
            </Animated.View>
          </View>
          <View style={styles.emptyText}>
            <Text style={styles.emptyTitle}>Your Digital Wardrobe</Text>
            <Text style={styles.emptySub}>
              Photograph one item or a whole pile. AI identifies every piece and saves everything to your private cloud wardrobe.
            </Text>
          </View>
          <View style={styles.howCard}>
            {[
              { icon: <Camera   size={14} color={colors.primary} strokeWidth={2} />, text: "Take a photo or pick from your gallery pile or single item" },
              { icon: <ScanSearch size={14} color={colors.primary} strokeWidth={2} />, text: "AI scans and identifies every clothing item it can see" },
              { icon: <Cloud    size={14} color={colors.primary} strokeWidth={1.5} />, text: "Items are saved to your private cloud available on any device" },
            ].map((step, i) => (
              <View key={i} style={[styles.howRow, i < 2 && { borderBottomWidth: 1, borderBottomColor: colors.separator }]}>
                <View style={styles.howIcon}>{step.icon}</View>
                <Text style={styles.howText}>{step.text}</Text>
              </View>
            ))}
          </View>
          <TouchableOpacity style={styles.scanNowBtn} onPress={handleAdd} activeOpacity={0.85}>
            <Animated.View style={[styles.scanNowGlow, { opacity: addBtnOp }]} />
            <Plus size={18} color={colors.bg} strokeWidth={2.5} />
            <Text style={styles.scanNowText}>Scan First Item</Text>
          </TouchableOpacity>
        </View>
        )}

        {/* ── Wardrobe grid ── */}
        {!loading && items.length > 0 && (
        <ScrollView
          style={styles.gridScroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.grid}
        >
          {scanGroups.length > 0 ? (
            <Text style={styles.sectionLabel}>
              {viewMode === "pieces" ? "YOUR PIECES" : "YOUR PHOTOS"}
            </Text>
          ) : null}
          {scanGroups.length === 0 ? (
            <View style={styles.noFilter}>
              <View style={styles.noFilterIcon}>
                <Shirt size={22} color={colors.textMuted} strokeWidth={1.5} />
              </View>
              <Text style={styles.noFilterTitle}>
                {viewMode === "pieces"
                  ? `No ${filter} pieces yet`
                  : `No photos with ${filter}`}
              </Text>
              <Text style={styles.noFilterText}>
                Tap the + button to add{filter === "All" ? " your first item" : ` something in ${filter}`}.
              </Text>
            </View>
          ) : viewMode === "photos" ? (
            photoAdChunks.map((chunk) => (
              <View key={chunk.key}>
                <View style={styles.gridRow}>
                  {chunk.items.map((group, i) => {
                    const fadeOpacity = i < 4 ? gridFade : 1;
                    return group.length === 1
                      ? renderSoloTile(group[0], fadeOpacity)
                      : renderStackTile(group, fadeOpacity);
                  })}
                </View>
                {chunk.showAdAfter ? (
                  <NativeAdCard placement={`wardrobe-photos-${chunk.key}`} />
                ) : null}
              </View>
            ))
          ) : (
            <View style={styles.piecesList}>
              {pieceAdChunks.map((chunk) => {
                const solos = chunk.items.filter(
                  (c): c is Extract<PieceCard, { kind: "solo" }> => c.kind === "solo",
                );
                const clusters = chunk.items.filter(
                  (c): c is Extract<PieceCard, { kind: "cluster" }> => c.kind === "cluster",
                );
                return (
                  <View key={chunk.key}>
                    {solos.length > 0 ? (
                      <View style={styles.gridRow}>
                        {solos.map(({ item }) => renderSoloTile(item, 1))}
                      </View>
                    ) : null}
                    {clusters.map(({ group, key }) => (
                      <React.Fragment key={key}>
                        {renderClusterCard(group)}
                      </React.Fragment>
                    ))}
                    {chunk.showAdAfter ? (
                      <NativeAdCard placement={`wardrobe-pieces-${chunk.key}`} />
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
          <View style={{ height: 20 }} />
        </ScrollView>
      )}
      </View>

      <PremiumPaywallModal
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onSuccess={() => setShowPaywall(false)}
      />
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createstylesStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  mainColumn: { flex: 1 },
  bgOrb:     { position: "absolute", width: 300, height: 300, borderRadius: 150, backgroundColor: colors.primary, opacity: 0.04, top: -60, right: -80 },

  loadingWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  loadingText: { fontSize: 14, color: colors.textMuted },

  // Scan overlay
  scanOverlay:   { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.93)", zIndex: 100, alignItems: "center", justifyContent: "center", gap: 20 },
  scanBox:       { width: width - 48, height: 300, borderRadius: 16, overflow: "hidden", position: "relative", backgroundColor: "#111" },
  scanImage:     { width: "100%", height: "100%", backgroundColor: colors.imagePlaceholder },
  corner:        { position: "absolute", width: 22, height: 22, borderColor: colors.primary, borderTopWidth: 3, borderLeftWidth: 3, borderRadius: 3 },
  cornerTR:      { borderTopWidth: 3, borderRightWidth: 3, borderLeftWidth: 0 },
  cornerBL:      { borderBottomWidth: 3, borderLeftWidth: 3, borderTopWidth: 0 },
  cornerBR:      { borderBottomWidth: 3, borderRightWidth: 3, borderTopWidth: 0, borderLeftWidth: 0 },
  scanLineBar:   { position: "absolute", top: 0, left: 0, right: 0, height: 2, zIndex: 10 },
  scanLineGlow:  { height: 2, backgroundColor: colors.primary, shadowColor: colors.primary, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 1, shadowRadius: 8, elevation: 8 },
  scanGrid:      { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  scanGridH:     { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: colors.primary + "18" },
  scanGridV:     { position: "absolute", top: 0, bottom: 0, width: 1, backgroundColor: colors.primary + "18" },
  scanStatus:    { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.primary + "18", borderWidth: 1, borderColor: colors.primary + "44", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  scanStatusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  scanStatusText:{ fontSize: 13, fontWeight: "700" as const, color: colors.primary, letterSpacing: 1.5 },
  scanSub:       { fontSize: 13, color: colors.textMuted, textAlign: "center", paddingHorizontal: 32 },

  // Wardrobe Intelligence
  intelWrap: { paddingHorizontal: GRID_HPAD, paddingTop: 10, marginBottom: 2 },

  // Add button
  addBtn:    { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  addBtnGlow:{ position: "absolute", top: 0, left: 0, right: 0, height: "50%", backgroundColor: "rgba(255,255,255,0.15)", borderTopLeftRadius: 12, borderTopRightRadius: 12 },

  // View toggle (Pieces / Photos)
  viewToggleWrap: {
    paddingHorizontal: GRID_HPAD,
    paddingTop: 14,
    alignItems: "flex-start",
  },
  viewToggleRow: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  viewToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 18,
    borderRadius: 9,
  },
  viewToggleBtnActive: {
    backgroundColor: colors.primary,
  },
  viewToggleTxt: {
    fontSize: 12,
    fontWeight: "700" as const,
    color: colors.textSecondary,
    letterSpacing: 0.2,
  },
  viewToggleTxtActive: {
    color: colors.bg,
  },

  // Filter
  filterScroll: { flexGrow: 0, flexShrink: 0, marginTop: 10 },
  filterRow: {
    paddingHorizontal: GRID_HPAD,
    paddingTop: 4,
    paddingBottom: 10,
    gap: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  filterPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  filterPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    ...Platform.select({
      ios: { shadowColor: colors.primary, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.35, shadowRadius: 6 },
      android: { elevation: 4 },
    }),
  },
  filterDot: { width: 6, height: 6, borderRadius: 3 },
  filterText: { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary },
  filterTextActive: { color: colors.bg, fontWeight: "800" as const },
  filterCountBox: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 7,
    borderRadius: 11,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  filterCountBoxActive: {
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  filterCountTxt: {
    fontSize: 11,
    fontWeight: "700" as const,
    color: colors.textMuted,
  },
  filterCountTxtActive: {
    color: colors.bg,
  },

  // Stack grid tile + scatter modal (clip layers so adjacent collections never bleed together)
  stackGridBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.62)",
    zIndex: 50,
  },
  stackGridBadgeTxt: { fontSize: 11, fontWeight: "800" as const, color: "#fff" },
  stackModalRoot:   { flex: 1, backgroundColor: "rgba(0,0,0,0.92)" },
  stackTapDismiss:  { ...StyleSheet.absoluteFillObject },
  stackModalContent:{ ...StyleSheet.absoluteFillObject, justifyContent: "center" },
  stackModalHeader: { alignItems: "center", paddingHorizontal: 24, marginBottom: 8 },
  stackModalTitle:  { fontSize: 18, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center" },
  stackModalSub:    { fontSize: 12, color: colors.textSecondary, marginTop: 8, textAlign: "center", lineHeight: 17, paddingHorizontal: 10 },
  orbitalStage:      { alignSelf: "center", marginTop: 4, marginBottom: 8, overflow: "hidden", borderRadius: 22, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: "rgba(20,20,22,0.35)" },
  orbitalSvgWrap:    { ...StyleSheet.absoluteFillObject, zIndex: 5 },
  orbitalImageFrame: {
    position: "absolute",
    zIndex: 1,
    overflow: "hidden",
    borderRadius: 18,
    borderWidth: 2.5,
    borderColor: colors.primary + "CC",
    backgroundColor: "#0b0b0e",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.45,
        shadowRadius: 18,
      },
      android: { elevation: 12 },
      default: {},
    }),
  },
  orbitalImageInner: { width: "100%", height: "100%", backgroundColor: "#0d0d0d" },
  orbitalLabelLayer: { ...StyleSheet.absoluteFillObject, zIndex: 6 },
  orbitalNamePill: {
    position: "absolute",
    width: 136,
    borderRadius: 14,
    backgroundColor: "rgba(14,14,16,0.96)",
    borderWidth: 1.5,
    paddingVertical: 8,
    paddingHorizontal: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 6 },
      android: { elevation: 6 },
      default: {},
    }),
  },
  orbitalNameDot: { width: 8, height: 8, borderRadius: 4 },
  orbitalNameTxt: { flex: 1, fontSize: 11, fontWeight: "700" as const, color: colors.textPrimary, lineHeight: 14 },
  // Empty state (emblem matches Analyze tab: fixed clip + glow + pulse ring)
  emptyWrap:       { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 22, marginTop: -20 },
  emptyEmblemClip: { width: EMP_EMBLEM, height: EMP_EMBLEM, overflow: "hidden", alignSelf: "center" },
  emptyEmblemStage:{ width: EMP_EMBLEM, height: EMP_EMBLEM, position: "relative" },
  emptyIconGlow:   {
    position: "absolute",
    width: EMP_GLOW_SZ,
    height: EMP_GLOW_SZ,
    borderRadius: EMP_GLOW_SZ / 2,
    top: EMP_GLOW_OFF,
    left: EMP_GLOW_OFF,
    backgroundColor: colors.primary,
    zIndex: 0,
  },
  emptyPulseRing:  {
    position: "absolute",
    width: EMP_RING_SZ,
    height: EMP_RING_SZ,
    borderRadius: EMP_RING_SZ / 2,
    top: EMP_RING_OFF,
    left: EMP_RING_OFF,
    borderWidth: 1.5,
    borderColor: colors.primary,
    zIndex: 1,
  },
  emptyIconRing:   {
    position: "absolute",
    width: EMP_RING_SZ,
    height: EMP_RING_SZ,
    borderRadius: EMP_RING_SZ / 2,
    top: EMP_RING_OFF,
    left: EMP_RING_OFF,
    borderWidth: 1.5,
    borderColor: colors.primary + "55",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  emptyIconInner:  {
    width: EMP_INNER_SZ,
    height: EMP_INNER_SZ,
    borderRadius: EMP_INNER_SZ / 2,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText:     { alignItems: "center", gap: 8, marginTop: Platform.OS === "ios" ? 0 : -20 },
  emptyTitle:    { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.5 },
  emptySub:      { fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 20 },
  howCard:       { width: "100%", backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  howRow:        { flexDirection: "row", alignItems: "center", gap: 12, padding: 13 },
  howIcon:       { width: 28, height: 28, borderRadius: 8, backgroundColor: colors.primary + "15", alignItems: "center", justifyContent: "center" },
  howText:       { fontSize: 13, color: colors.textSecondary, flex: 1, lineHeight: 19 },
  scanNowBtn:    { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 24, gap: 8, width: "100%", overflow: "hidden" },
  scanNowGlow:   { position: "absolute", top: 0, left: 0, right: 0, height: "50%", backgroundColor: "rgba(255,255,255,0.12)", borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  scanNowText:   { fontSize: 16, fontWeight: "800" as const, color: colors.bg },

  // Grid
  gridScroll: { flex: 1 },
  grid: {
    paddingHorizontal: GRID_HPAD,
    paddingTop: 4,
    paddingBottom: 24,
    flexGrow: 1,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: "800" as const,
    color: colors.textMuted,
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  gridRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: TILE_GAP,
    width: "100%",
  },
  tileShadow: {
    width: TILE,
    borderRadius: 14,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 6 },
      android: { elevation: 3 },
    }),
  },
  tile: {
    borderRadius: 14,
    backgroundColor: colors.card,
    overflow: "hidden",
  },
  tileImgWrap: {
    width: "100%",
    aspectRatio: TILE_IMG_RATIO,
    backgroundColor: colors.surface,
    position: "relative",
  },
  tileImg: {
    width: "100%",
    height: "100%",
    backgroundColor: colors.surface,
  },
  /** Subtle bottom gradient so badges + remove button stay readable on busy photos */
  tileImgScrim: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 56,
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  tileRemove: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.overlayScrim,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 5,
  },
  tileFooter: {
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  tileColorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  tileName: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "700" as const,
    color: colors.textPrimary,
    letterSpacing: -0.1,
  },

  // Pieces view — vertical stack of solo rows + linked cluster cards
  piecesList: { gap: 12, width: "100%" },

  // Linked cluster card — one photo + tappable rows for each piece
  clusterCardShadow: {
    width: "100%",
    borderRadius: 18,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.32, shadowRadius: 8 },
      android: { elevation: 4 },
    }),
  },
  clusterCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    marginTop: 10,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  clusterHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  clusterHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  clusterHeaderIconChip: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: colors.primary + "14",
    borderWidth: 1,
    borderColor: colors.primary + "2A",
    alignItems: "center",
    justifyContent: "center",
  },
  clusterHeaderTitle: {
    fontSize: 13,
    fontWeight: "800" as const,
    color: colors.textPrimary,
    letterSpacing: -0.1,
  },
  clusterHeaderSub: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: "600" as const,
  },
  clusterRemove: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  clusterBody: {
    flexDirection: "row",
    padding: 12,
    gap: 12,
  },
  clusterPhoto: {
    width: 110,
    aspectRatio: 1,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: colors.surface,
    position: "relative",
    borderWidth: 1,
    borderColor: colors.primary + "22",
  },
  clusterPhotoImg: { width: "100%", height: "100%" },
  clusterPhotoOverlay: {
    position: "absolute",
    bottom: 6,
    left: 6,
    right: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  clusterPhotoOverlayTxt: {
    fontSize: 9,
    fontWeight: "800" as const,
    color: "#fff",
    letterSpacing: 0.8,
  },
  clusterList: {
    flex: 1,
    justifyContent: "center",
  },
  clusterPieceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 9,
  },
  clusterPieceRowSep: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  clusterDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  clusterTextWrap: { flex: 1, gap: 2 },
  clusterPieceName: {
    fontSize: 13,
    fontWeight: "700" as const,
    color: colors.textPrimary,
    letterSpacing: -0.1,
  },
  clusterPieceMeta: { fontSize: 11, color: colors.textMuted },
  clusterHiddenRow: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
    backgroundColor: colors.bg,
  },
  clusterHiddenTxt: {
    fontSize: 11,
    color: colors.textMuted,
    fontStyle: "italic",
  },

  noFilter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 40,
    paddingHorizontal: 24,
    gap: 8,
  },
  noFilterIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  noFilterTitle: {
    fontSize: 15,
    fontWeight: "800" as const,
    color: colors.textPrimary,
    textAlign: "center",
  },
  noFilterText: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 18,
  },

  // Multi-item selection
  multiOverlay:     { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 200 },
  multiBackdrop:    { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.7)" },
  multiSheet:       {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "85%",
    maxHeight: "85%",
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  multiSheetTop:    { paddingBottom: 4 },
  multiHandle:      { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.cardBorder, alignSelf: "center", marginTop: 12, marginBottom: 6 },
  multiHeader:      { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 10 },
  multiHeaderLeft:  { flexDirection: "row", alignItems: "center", gap: 8 },
  multiTitle:       { fontSize: 17, fontWeight: "800" as const, color: colors.textPrimary },
  multiClose:       { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
  multiSub:         { fontSize: 12, color: colors.textMuted, paddingHorizontal: 18, marginBottom: 10 },
  multiList:        { flex: 1 },
  multiListContent: { paddingHorizontal: 14, paddingBottom: 8 },
  multiItem:        { flexDirection: "row", alignItems: "flex-start", gap: 12, backgroundColor: colors.bg, borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, padding: 14, marginBottom: 8 },
  multiItemSelected:{ borderColor: colors.primary + "66", backgroundColor: colors.primary + "08" },
  multiItemLeft:    { flexDirection: "row", alignItems: "flex-start", gap: 12, flex: 1 },
  multiItemInfo:    { flex: 1, gap: 3 },
  multiItemNameRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  multiItemName:    { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
  multiCatBadge:    { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1 },
  multiCatTxt:      { fontSize: 10, fontWeight: "700" as const },
  multiItemColor:   { fontSize: 12, color: colors.textMuted },
  multiItemDesc:    { fontSize: 12, color: colors.textSecondary, lineHeight: 17, marginTop: 2 },
  multiActions:     {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
    backgroundColor: colors.card,
  },
  multiSelectAll:   { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder },
  multiSelectAllTxt:{ fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary },
  multiAddBtn:      { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 13 },
  multiAddBtnOff:   { opacity: 0.4 },
  multiAddBtnTxt:   { fontSize: 15, fontWeight: "800" as const, color: colors.bg },

  // Source picker
  pickerOverlay:      { flex: 1, justifyContent: "flex-end" },
  pickerBackdrop:     { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.7)" },
  pickerSheet:        {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: 8,
    zIndex: 2,
  },
  pickerHandle:       { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.cardBorder, alignSelf: "center", marginBottom: 6 },
  pickerTitle:        { fontSize: 18, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center" },
  pickerSub:          { fontSize: 12, color: colors.textMuted, textAlign: "center", lineHeight: 18, marginBottom: 4 },
  pickerTilesRow:     { flexDirection: "row", gap: 12 },
  pickerCamTile:      { backgroundColor: colors.primary, borderRadius: 22, padding: 20, overflow: "hidden" as const, minHeight: 148, justifyContent: "flex-end", gap: 4 },
  pickerCamGlow:      { position: "absolute" as const, top: 0, left: 0, right: 0, height: "45%", backgroundColor: "rgba(255,255,255,0.12)", borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  pickerCamIconWrap:  { width: 50, height: 50, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.18)", alignItems: "center", justifyContent: "center", marginBottom: 6 },
  pickerCamTitle:     { fontSize: 16, fontWeight: "800" as const, color: colors.bg },
  pickerCamSub:       { fontSize: 11, color: "rgba(8,8,8,0.5)" as const },
  pickerCamArrow:     { position: "absolute" as const, top: 14, right: 14, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.14)", alignItems: "center", justifyContent: "center" },
  pickerCamArrowTxt:  { fontSize: 14, color: colors.bg, fontWeight: "700" as const },
  pickerGalTile:      { backgroundColor: colors.bg, borderRadius: 22, padding: 18, borderWidth: 1.5, borderColor: colors.primary + "44", minHeight: 148, justifyContent: "flex-end", gap: 4 },
  pickerGalIconWrap:  { width: 46, height: 46, borderRadius: 13, backgroundColor: colors.primary + "15", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center", marginBottom: 6 },
  pickerGalTitle:     { fontSize: 15, fontWeight: "800" as const, color: colors.textPrimary },
  pickerGalSub:       { fontSize: 11, color: colors.textMuted },

  // Item detail modal
  detailOverlay:   { flex: 1, backgroundColor: "rgba(0,0,0,0.75)" },
  detailFlexDismiss: { flex: 1 },
  detailSheet:     { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden", borderWidth: 1, borderColor: colors.cardBorder, maxHeight: "85%" },
  detailScroll:    {},
  detailScrollInner: { flexGrow: 1 },
  detailClose:     { position: "absolute", top: 14, right: 14, zIndex: 10, width: 30, height: 30, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  detailMultiBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 25,
    paddingHorizontal: 16,
    paddingRight: 42,
    backgroundColor: colors.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
    borderLeftWidth: 4,
  },
  detailMultiBannerText: { flex: 1, gap: 5 },
  detailMultiKicker: { fontSize: 10, fontWeight: "800" as const, color: colors.primary, letterSpacing: 1.1, textTransform: "uppercase" as const },
  detailMultiTitle: { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.3, lineHeight: 21 },
  detailMultiCaption: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },

  detailAiWrap: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 8,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
    marginTop: 4,
  },
  detailAiHeadingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  detailAiHeading: { fontSize: 15, fontWeight: "800" as const, color: colors.textPrimary },
  detailAiSubheading: { fontSize: 11, color: colors.textMuted, lineHeight: 16, marginBottom: 4 },
  detailAiSpinner: { marginVertical: 16 },
  detailAiRetryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.primary,
    marginVertical: 8,
  },
  detailAiRetryTxt: { fontSize: 14, fontWeight: "700" as const, color: colors.bg },
  detailAiSummary: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
  detailAiBlockTitle: {
    fontSize: 11,
    fontWeight: "800" as const,
    color: colors.primary,
    letterSpacing: 0.6,
    textTransform: "uppercase" as const,
    marginTop: 8,
  },
  detailAiBlockTitleSpaced: { marginTop: 14 },
  detailLooksTitle: { marginTop: 12 },
  detailAiBulletGood: { fontSize: 13, color: colors.textSecondary, lineHeight: 19, paddingLeft: 2 },
  detailAiBulletCaution: { fontSize: 13, color: colors.textSecondary, lineHeight: 19, opacity: 0.95 },

  detailLookCard: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginTop: 8,
    gap: 6,
  },
  detailLookTitle: { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
  detailLookDesc: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  detailLookPieces: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  detailLookPiece: {
    fontSize: 11,
    fontWeight: "600" as const,
    color: colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: colors.primary + "14",
    overflow: "hidden" as const,
  },

  detailLookOnYouSection: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
    gap: 10,
  },
  detailLookOnYouSub: { fontSize: 11, color: colors.textMuted, lineHeight: 16 },
  detailLookOnYouCta: {
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.primary + "44",
  },
  detailLookOnYouCtaTxt: {
    fontSize: 13,
    fontWeight: "700" as const,
    color: colors.primary,
    textAlign: "center",
    lineHeight: 18,
  },
  detailLookOnYouLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 20,
  },
  detailLookOnYouLoadingTxt: { fontSize: 13, color: colors.textSecondary, fontWeight: "600" as const },
  detailLookOnYouImgWrap: {
    width: "100%",
    aspectRatio: LOOK_PREVIEW_ASPECT,
    maxHeight: 520,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  detailLookOnYouImg: {
    width: "100%",
    height: "100%",
  },
  detailLookOnYouImgPending: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  detailLookOnYouActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  detailFaceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.primary + "18",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primary + "40",
  },
  detailFaceBadgeTxt: { fontSize: 10, fontWeight: "700" as const, color: colors.primary },
  detailLookOnYouRegen: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  detailLookOnYouRegenTxt: { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary },

  detailImg:       { width: "100%", height: 260, backgroundColor: colors.imagePlaceholder },
  detailBody:      { padding: 18, gap: 8 },
  detailNameRow:   { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  detailName:      { fontSize: 19, fontWeight: "800" as const, color: colors.textPrimary, flex: 1 },
  detailCatBadge:  { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  detailCatTxt:    { fontSize: 11, fontWeight: "700" as const },
  detailMeta:      { fontSize: 13, color: colors.textMuted },
  detailDescRow:   { flexDirection: "row", alignItems: "flex-start", gap: 7, backgroundColor: colors.bg, borderRadius: 10, padding: 10 },
  detailDesc:      { fontSize: 13, color: colors.textSecondary, lineHeight: 19, flex: 1 },
  detailFooterRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  detailDate:      { fontSize: 12, color: colors.textMuted },
  cloudBadge:      { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: colors.success + "15" },
  cloudBadgeTxt:   { fontSize: 11, fontWeight: "600" as const, color: colors.success },
  detailRemoveBtn: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, paddingVertical: 13, borderRadius: 12, backgroundColor: colors.accent + "12", borderWidth: 1, borderColor: colors.accent + "30", justifyContent: "center", marginHorizontal: 56  },
  detailRemoveTxt: { fontSize: 14, fontWeight: "700" as const, color: colors.accent },
});
}
