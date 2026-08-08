import React from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Pressable,
  Dimensions,
} from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const { width: SW, height: SH } = Dimensions.get("window");

type Props = {
  visible: boolean;
  uri: string | null;
  label?: string;
  onClose: () => void;
};

/** Full-screen photo viewer — tap backdrop or X to dismiss. */
export default function FullscreenImageModal({ visible, uri, label, onClose }: Props) {
  const styles = useThemedStyles(createstylesStyles);
  const { colors } = useTheme();
  if (!visible || !uri) return null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
      presentationStyle="overFullScreen"
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
          <View style={styles.header}>
            {label ? <Text style={styles.label}>{label}</Text> : <View style={styles.headerSpacer} />}
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityLabel="Close full screen photo"
            >
              <X size={20} color={colors.textPrimary} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          <View style={styles.imageStage} pointerEvents="box-none">
            <Image
              source={{ uri }}
              style={styles.image}
              contentFit="contain"
              transition={120}
              recyclingKey={uri}
            />
          </View>

          <Text style={styles.hint}>Tap outside the photo to close</Text>
        </SafeAreaView>
      </Pressable>
    </Modal>
  );
}

function createstylesStyles(colors: AppColors) {
  return StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.94)",
  },
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  headerSpacer: { flex: 1 },
  label: {
    flex: 1,
    fontSize: 14,
    fontWeight: "700" as const,
    color: colors.textPrimary,
    letterSpacing: 0.3,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  imageStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  image: {
    width: SW,
    height: SH * 0.72,
  },
  hint: {
    textAlign: "center",
    fontSize: 12,
    color: colors.textMuted,
    paddingBottom: 8,
  },
});
}