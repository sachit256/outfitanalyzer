import React from "react";
import {
  View,
  Image,
  StyleSheet,
  type ImageProps,
  type StyleProp,
  type ViewStyle,
  type ImageStyle,
} from "react-native";
import { RORK_WM_CROP_BOTTOM, RORK_WM_CROP_RIGHT } from "@/lib/rorkWatermark";
import { useTheme } from "@/context/ThemeContext";

type Props = Omit<ImageProps, "source" | "style"> & {
  uri: string;
  /** Clip container — pass layout size here (width/height/flex). */
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  /** Hide the Rork bottom-right watermark with a small corner cover. */
  maskWatermark?: boolean;
};

/**
 * Centers an image (contain/cover) and optionally masks the Rork watermark
 * without shifting the photo off-center.
 */
export default function WatermarkSafeImage({
  uri,
  style,
  imageStyle,
  resizeMode = "contain",
  maskWatermark = true,
  ...rest
}: Props) {
  const { colors } = useTheme();
  return (
    <View style={[style, { overflow: "hidden" }]}>
      <Image
        source={{ uri }}
        style={[StyleSheet.absoluteFillObject, imageStyle]}
        resizeMode={resizeMode}
        {...rest}
      />
      {maskWatermark ? (
        <View
          style={{
            position: "absolute",
            right: 0,
            bottom: 0,
            width: `${RORK_WM_CROP_RIGHT * 100 + 2}%`,
            height: `${RORK_WM_CROP_BOTTOM * 100 + 2}%`,
            backgroundColor: colors.surface,
          }}
          pointerEvents="none"
        />
      ) : null}
    </View>
  );
}
