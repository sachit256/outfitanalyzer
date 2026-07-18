import React from "react";
import { Image, type ImageStyle, type StyleProp } from "react-native";

const APP_ICON = require("../assets/images/icon.png");

type AppIconProps = {
  size?: number;
  borderRadius?: number;
  style?: StyleProp<ImageStyle>;
};

/** Brand mark — geometric StyleSense S app icon. */
export default function AppIcon({ size = 32, borderRadius, style }: AppIconProps) {
  const radius = borderRadius ?? Math.round(size * 0.22);
  return (
    <Image
      source={APP_ICON}
      style={[{ width: size, height: size, borderRadius: radius }, style]}
      resizeMode="cover"
      accessibilityLabel="StyleSense AI"
    />
  );
}
