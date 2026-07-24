import React, { memo, useMemo, useState } from "react";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useSegments } from "expo-router";
import {
  BANNER_ADS_ENABLED,
  BANNER_ALLOWED_PLACEMENTS,
  BANNER_BLOCKED_SEGMENTS,
  getAdUnitId,
  type BannerPlacement,
} from "@/lib/ads/config";
import { useBannerAdsEnabled } from "@/lib/ads/useBannerAdsEnabled";
import {
  isAdFormatEnabled,
  screenUsesNativeAds,
} from "@/lib/ads/monetizationPolicy";
import { getGoogleMobileAdsModule } from "@/lib/ads/nativeModule";

type BannerAdsModule = {
  BannerAd: React.ComponentType<{
    unitId: string;
    size: string;
    width?: number;
    requestOptions?: Record<string, unknown>;
    onAdLoaded?: (dimensions: { width: number; height: number }) => void;
    onAdFailedToLoad?: (error: Error) => void;
  }>;
  BannerAdSize: {
    ANCHORED_ADAPTIVE_BANNER: string;
    BANNER: string;
  };
};

function getBannerAdsModule(): BannerAdsModule | null {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return null;
  return getGoogleMobileAdsModule() as BannerAdsModule | null;
}

function routeIsBlocked(segments: string[]): boolean {
  return segments.some((seg) =>
    (BANNER_BLOCKED_SEGMENTS as readonly string[]).includes(seg),
  );
}

type Props = {
  /** Explicit allowlisted placement — refused if not in BANNER_ALLOWED_PLACEMENTS. */
  placement: BannerPlacement;
  /** Force-hide (e.g. while camera / scan overlay is active). */
  hidden?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Anchored adaptive banner for low-engagement screens only.
 * No-ops for premium, blocked routes, web, or load failures.
 */
function BannerAdSlot({ placement, hidden, style }: Props) {
  const enabled = useBannerAdsEnabled();
  const segments = useSegments();
  const [failed, setFailed] = useState(false);
  const [loadedH, setLoadedH] = useState(0);

  const allowed = useMemo(
    () => (BANNER_ALLOWED_PLACEMENTS as readonly string[]).includes(placement),
    [placement],
  );

  const blockedRoute = useMemo(
    () => routeIsBlocked(segments.map(String)),
    [segments],
  );

  if (
    !BANNER_ADS_ENABLED ||
    !isAdFormatEnabled("banner") ||
    !enabled ||
    !allowed ||
    blockedRoute ||
    screenUsesNativeAds(placement) ||
    hidden ||
    failed
  ) {
    return null;
  }

  const mod = getBannerAdsModule();
  if (!mod) return null;

  const { BannerAd, BannerAdSize } = mod;

  return (
    <View
      style={[
        s.wrap,
        loadedH > 0 ? { minHeight: loadedH } : undefined,
        style,
      ]}
      accessibilityLabel="Sponsored banner"
      pointerEvents="box-none"
    >
      <BannerAd
        unitId={getAdUnitId("banner")}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        requestOptions={{ requestNonPersonalizedAdsOnly: false }}
        onAdLoaded={(dims) => setLoadedH(Math.round(dims.height))}
        onAdFailedToLoad={() => setFailed(true)}
      />
    </View>
  );
}

export default memo(BannerAdSlot);

const s = StyleSheet.create({
  wrap: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    overflow: "hidden",
  },
});
