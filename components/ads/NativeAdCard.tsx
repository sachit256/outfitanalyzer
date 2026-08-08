import React, { memo, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Image,
  Platform,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { getAdUnitId } from "@/lib/ads/config";
import { getGoogleMobileAdsModule } from "@/lib/ads/nativeModule";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

type NativeAdInstance = {
  headline: string;
  body: string;
  callToAction: string;
  advertiser: string | null;
  icon: { url: string } | null;
  destroy: () => void;
};

type NativeAdsModule = {
  NativeAd: {
    createForAdRequest: (
      unitId: string,
      options?: Record<string, unknown>,
    ) => Promise<NativeAdInstance>;
  };
  NativeAdView: React.ComponentType<{
    nativeAd: NativeAdInstance;
    style?: StyleProp<ViewStyle>;
    children?: React.ReactNode;
  }>;
  NativeAsset: React.ComponentType<{
    assetType: string;
    children: React.ReactElement;
  }>;
  NativeAssetType: {
    HEADLINE: string;
    BODY: string;
    CALL_TO_ACTION: string;
    ADVERTISER: string;
    ICON: string;
  };
  NativeMediaView: React.ComponentType<{
    style?: StyleProp<ViewStyle>;
    resizeMode?: "cover" | "contain" | "stretch";
  }>;
};

function getNativeAdsModule(): NativeAdsModule | null {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return null;
  return getGoogleMobileAdsModule() as NativeAdsModule | null;
}

/** Reserved height keeps ScrollView from jumping while the ad loads. */
export const NATIVE_AD_CARD_HEIGHT = 268;

type Props = {
  placement?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * StyleSense-styled native ad card for discovery feeds.
 * Renders nothing on web / when load fails. Premium gating is caller-side.
 */
function NativeAdCard({ placement, style }: Props) {
  const s = useThemedStyles(createsStyles);
  const [nativeAd, setNativeAd] = useState<NativeAdInstance | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mod = getNativeAdsModule();
    if (!mod) {
      setFailed(true);
      return;
    }

    let alive = true;
    let ad: NativeAdInstance | null = null;

    mod.NativeAd.createForAdRequest(getAdUnitId("native"), {
      requestNonPersonalizedAdsOnly: false,
      startVideoMuted: true,
    })
      .then((loaded) => {
        if (!alive) {
          loaded.destroy();
          return;
        }
        ad = loaded;
        setNativeAd(loaded);
      })
      .catch((error: unknown) => {
        if (__DEV__) {
          console.warn(`[NativeAdCard] load failed (${placement ?? "unknown"}):`, error);
        }
        if (alive) setFailed(true);
      });

    return () => {
      alive = false;
      try {
        ad?.destroy();
      } catch {
        // ignore
      }
    };
  }, [placement]);

  const mod = getNativeAdsModule();

  if (failed || !mod) {
    return null;
  }

  if (!nativeAd) {
    return (
      <View style={[s.card, s.skeleton, style]} accessibilityLabel="Sponsored">
        <View style={s.skeletonMedia} />
        <View style={s.skeletonLineWide} />
        <View style={s.skeletonLine} />
      </View>
    );
  }

  const { NativeAdView, NativeAsset, NativeAssetType, NativeMediaView } = mod;

  return (
    <NativeAdView nativeAd={nativeAd} style={[s.card, style]}>
      <View style={s.sponsoredRow}>
        <Text style={s.sponsoredTxt}>Sponsored</Text>
        {nativeAd.advertiser ? (
          <NativeAsset assetType={NativeAssetType.ADVERTISER}>
            <Text style={s.advertiser} numberOfLines={1}>
              {nativeAd.advertiser}
            </Text>
          </NativeAsset>
        ) : null}
      </View>

      <NativeMediaView style={s.media} resizeMode="cover" />

      <View style={s.bodyRow}>
        {nativeAd.icon?.url ? (
          <NativeAsset assetType={NativeAssetType.ICON}>
            <Image source={{ uri: nativeAd.icon.url }} style={s.icon} />
          </NativeAsset>
        ) : (
          <View style={s.iconPlaceholder} />
        )}
        <View style={s.copy}>
          <NativeAsset assetType={NativeAssetType.HEADLINE}>
            <Text style={s.headline} numberOfLines={2}>
              {nativeAd.headline}
            </Text>
          </NativeAsset>
          <NativeAsset assetType={NativeAssetType.BODY}>
            <Text style={s.body} numberOfLines={2}>
              {nativeAd.body}
            </Text>
          </NativeAsset>
        </View>
      </View>

      <View style={s.cta}>
        <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
          <Text style={s.ctaTxt}>{nativeAd.callToAction}</Text>
        </NativeAsset>
      </View>
    </NativeAdView>
  );
}

export default memo(NativeAdCard);

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  card: {
    width: "100%",
    minHeight: NATIVE_AD_CARD_HEIGHT,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: "hidden",
    padding: 12,
    marginVertical: 6,
  },
  skeleton: {
    justifyContent: "flex-start",
    gap: 10,
  },
  skeletonMedia: {
    width: "100%",
    height: 120,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  skeletonLineWide: {
    height: 12,
    width: "70%",
    borderRadius: 6,
    backgroundColor: colors.surface,
  },
  skeletonLine: {
    height: 10,
    width: "45%",
    borderRadius: 5,
    backgroundColor: colors.surface,
  },
  sponsoredRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  sponsoredTxt: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  advertiser: {
    flex: 1,
    fontSize: 11,
    color: colors.textMuted,
  },
  media: {
    width: "100%",
    height: 120,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: colors.surface,
    marginBottom: 10,
  },
  bodyRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  iconPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  copy: { flex: 1, gap: 3 },
  headline: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  body: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  cta: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  ctaTxt: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.bg,
  },
});
}