import React, { useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Animated,
  Easing,
  Platform,
  ActivityIndicator,
} from "react-native";
import { Camera, User, Sparkles, ArrowLeftRight } from "lucide-react-native";
import colors from "@/constants/colors";

type Props = {
  avatarUri: string | null;
  referenceUri: string | null;
  onPickAvatar: () => void;
  onPickReference: () => void;
  /** Tap-to-swap action: copies the lone photo to the empty slot, or exchanges both. */
  onSwap?: () => void | Promise<void>;
  /** True while the swap persistence is still uploading — keeps the icon spinning. */
  swapping?: boolean;
};

const ND = Platform.OS !== "web";

function PhotoTile({
  label,
  sub,
  uri,
  icon: Icon,
  onPress,
}: {
  label: string;
  sub: string;
  uri: string | null;
  icon: typeof User;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={st.tile} onPress={onPress} activeOpacity={0.85}>
      <View style={st.thumbWrap}>
        {uri ? (
          <Image source={{ uri }} style={st.thumb} resizeMode="cover" />
        ) : (
          <View style={st.thumbEmpty}>
            <Icon size={22} color={colors.primary} strokeWidth={1.6} />
          </View>
        )}
        <View style={st.camBadge}>
          <Camera size={10} color={colors.bg} strokeWidth={2.5} />
        </View>
      </View>
      <Text style={st.tileLabel}>{label}</Text>
      <Text style={st.tileSub} numberOfLines={2}>{sub}</Text>
    </TouchableOpacity>
  );
}

export default function ProfilePhotosSection({
  avatarUri,
  referenceUri,
  onPickAvatar,
  onPickReference,
  onSwap,
  swapping,
}: Props) {
  const swapScale = useRef(new Animated.Value(1)).current;
  const swapRotation = useRef(new Animated.Value(0)).current;
  /** Vertical center of the thumbnail (measured) — used to vertically pin the floating swap button. */
  const [thumbCenterY, setThumbCenterY] = useState(60);

  const hasAnyPhoto = !!avatarUri || !!referenceUri;
  const hasBothPhotos = !!avatarUri && !!referenceUri;
  const showSwap = !!onSwap && hasAnyPhoto;

  const swapHint = hasBothPhotos
    ? "Swap Avatar and AI Reference"
    : avatarUri
      ? "Copy Avatar to AI Reference"
      : "Copy AI Reference to Avatar";

  const handleSwapPress = () => {
    if (!onSwap || swapping) return;
    Animated.parallel([
      Animated.sequence([
        Animated.spring(swapScale, {
          toValue: 0.86,
          useNativeDriver: ND,
          speed: 40,
          bounciness: 4,
        }),
        Animated.spring(swapScale, {
          toValue: 1,
          useNativeDriver: ND,
          speed: 20,
          bounciness: 10,
        }),
      ]),
      Animated.timing(swapRotation, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: ND,
      }),
    ]).start(() => {
      swapRotation.setValue(0);
    });
    void onSwap();
  };

  const rotateStyle = {
    transform: [
      { scale: swapScale },
      {
        rotate: swapRotation.interpolate({
          inputRange: [0, 1],
          outputRange: ["0deg", "180deg"],
        }),
      },
    ],
  };

  return (
    <View style={st.card}>
      <View style={st.headerRow}>
        <Text style={st.heading}>MY PHOTOS</Text>
        {showSwap ? (
          <Text style={st.swapHintTxt}>Tap ⇄ to {hasBothPhotos ? "swap" : "copy"}</Text>
        ) : null}
      </View>
      <Text style={st.hint}>
        Avatar is your identity. Reference photo powers AI try-ons — keep them separate for best results.
      </Text>
      <View
        style={st.row}
        onLayout={(e) => {
          // Tile width = (rowWidth - gap) / 2 — thumb is a square at that width, so its vertical
          // center sits at thumb-width / 2 from the top of the row.
          const rowWidth = e.nativeEvent.layout.width;
          const thumbWidth = (rowWidth - 10) / 2;
          setThumbCenterY(thumbWidth / 2);
        }}
      >
        <PhotoTile
          label="Avatar"
          sub="Profile & header"
          uri={avatarUri}
          icon={User}
          onPress={onPickAvatar}
        />
        <PhotoTile
          label="AI Reference"
          sub="Hair, outfit & face tools"
          uri={referenceUri}
          icon={Sparkles}
          onPress={onPickReference}
        />

        {showSwap ? (
          <TouchableOpacity
            accessibilityLabel={swapHint}
            accessibilityRole="button"
            style={[st.swapBtn, { top: thumbCenterY - 22  }]}
            onPress={handleSwapPress}
            activeOpacity={0.85}
            disabled={swapping}
            hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
          >
            <Animated.View style={rotateStyle}>
              {swapping ? (
                <ActivityIndicator color={colors.primary} size="small" />
              ) : (
                <ArrowLeftRight
                  size={18}
                  color={colors.primary}
                  strokeWidth={2.4}
                />
              )}
            </Animated.View>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    gap: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  heading: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1.6 },
  swapHintTxt: {
    fontSize: 10,
    fontWeight: "700" as const,
    color: colors.primary,
    letterSpacing: 0.4,
  },
  hint: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  row: { flexDirection: "row", gap: 10, position: "relative" },
  tile: { flex: 1, alignItems: "center", gap: 6 },
  thumbWrap: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.bg,
  },
  thumb: { width: "100%", height: "100%" },
  thumbEmpty: { flex: 1, alignItems: "center", justifyContent: "center" },
  camBadge: {
    position: "absolute",
    bottom: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  tileLabel: { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary },
  tileSub: { fontSize: 10, color: colors.textMuted, textAlign: "center", lineHeight: 14 },

  // Floating swap button between the two tiles, pinned to the thumb vertical center
  swapBtn: {
    position: "absolute",
    alignSelf: "center",
    left: 160,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.45,
        shadowRadius: 6,
      },
      android: { elevation: 8 },
      default: {},
    }),
  },
});
