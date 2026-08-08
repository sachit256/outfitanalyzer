import React from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { Image } from "expo-image";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

type Props = {
  uri?: string | null;
  initials?: string;
  size?: number;
  syncing?: boolean;
  onPress?: () => void;
};

export default function ProfileAvatar({
  uri,
  initials = "?",
  size = 40,
  syncing = false,
  onPress,
}: Props) {
  const styles = useThemedStyles(createstylesStyles);
  const { colors } = useTheme();
  const radius = size / 2;

  const core = syncing && !uri ? (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: radius },
        styles.syncing,
      ]}
    >
      <ActivityIndicator size="small" color={colors.primary} />
    </View>
  ) : uri ? (
    <View
      style={[
        styles.ring,
        { width: size, height: size, borderRadius: radius },
      ]}
    >
      <View
        style={[
          styles.clip,
          { width: size - 4, height: size - 4, borderRadius: radius - 2 },
        ]}
      >
        <Image
          source={{ uri }}
          style={styles.photo}
          contentFit="cover"
          contentPosition="center"
            recyclingKey={uri}
          transition={120}
        />
      </View>
    </View>
  ) : (
    <View
      style={[styles.circle, { width: size, height: size, borderRadius: radius }]}
    >
      <Text style={[styles.initials, { fontSize: Math.round(size * 0.36) }]}>
        {initials}
      </Text>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.hit,
          { width: size, height: size, opacity: pressed ? 0.85 : 1 },
        ]}
        accessibilityRole="button"
      >
        {core}
      </Pressable>
    );
  }

  return <View style={[styles.hit, { width: size, height: size }]}>{core}</View>;
}

function createstylesStyles(colors: AppColors) {
  return StyleSheet.create({
  hit: {
    alignSelf: "center",
    overflow: "hidden",
  },
  ring: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.primary + "CC",
    backgroundColor: colors.surface,
  },
  clip: {
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  circle: {
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.primary + "CC",
  },
  syncing: {
    backgroundColor: colors.card,
    borderColor: colors.primary + "44",
  },
  initials: {
    fontWeight: "800",
    color: colors.bg,
  },
});
}