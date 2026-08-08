import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowLeft } from "lucide-react-native";
import { router } from "expo-router";
import BannerAdSlot from "@/components/ads/BannerAdSlot";
import type { BannerPlacement } from "@/lib/ads/config";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

type Props = {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  /** Low-engagement docs only — omit to skip ads. */
  bannerPlacement?: BannerPlacement;
};

/**
 * Shared chrome for stack-mounted info screens (legal, FAQ) — matches notifications header pattern.
 */
export default function StackDocsScreen({ title, subtitle, children, bannerPlacement }: Props) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  return (
    <SafeAreaView style={s.container} edges={["top", "bottom"]}>
      <View style={s.header}>
        <View style={s.headerAccent} />
        <View style={s.headerRow}>
          <TouchableOpacity style={s.backBtn} onPress={() => router.back()} hitSlop={10}>
            <ArrowLeft size={18} color={colors.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
          <View style={s.headerText}>
            <Text style={s.appLabel}>STYLESENSE AI</Text>
            <Text style={s.headerTitle}>{title}</Text>
            {subtitle ? <Text style={s.headerSub}>{subtitle}</Text> : null}
          </View>
        </View>
      </View>

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollInner}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      {bannerPlacement ? <BannerAdSlot placement={bannerPlacement} /> : null}
    </SafeAreaView>
  );
}

export function DocSection({
  heading,
  children,
}: {
  heading: string;
  children: string;
}) {
  const s = useThemedStyles(createsStyles);
  return (
    <View style={s.section}>
      <Text style={s.sectionHeading}>{heading}</Text>
      <Text style={s.sectionBody}>{children}</Text>
    </View>
  );
}

export function DocBullet({ items }: { items: string[] }) {
  const s = useThemedStyles(createsStyles);
  return (
    <View style={s.bulletBlock}>
      {items.map((line, i) => (
        <View key={i} style={s.bulletRow}>
          <Text style={s.bulletGlyph}>•</Text>
          <Text style={s.bulletText}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

export function FAQItem({ question, answer }: { question: string; answer: string }) {
  const s = useThemedStyles(createsStyles);
  return (
    <View style={s.faq}>
      <Text style={s.faqQ}>{question}</Text>
      <Text style={s.faqA}>{answer}</Text>
    </View>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  header: { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.separator, paddingBottom: 10 },
  headerAccent: { height: 2, width: 40, backgroundColor: colors.primary, marginLeft: 20, marginBottom: 10, borderRadius: 2, opacity: 0.7 },
  headerRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 12 },
  backBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  headerText: { flex: 1, gap: 1 },
  appLabel: { fontSize: 10, fontWeight: "700" as const, color: colors.primary, letterSpacing: 1.2 },
  headerTitle: { fontSize: 18, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.4 },
  headerSub: { fontSize: 11, color: colors.textMuted, marginTop: 1 },

  scroll: { flex: 1 },
  scrollInner: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 44 },

  section: { marginBottom: 22 },
  sectionHeading: { fontSize: 14, fontWeight: "800" as const, color: colors.textPrimary, marginBottom: 10, letterSpacing: -0.2 },
  sectionBody: { fontSize: 14, color: colors.textSecondary, lineHeight: 22 },

  bulletBlock: { gap: 8, marginTop: 4 },
  bulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingRight: 4 },
  bulletGlyph: { fontSize: 14, color: colors.primary, lineHeight: 22, marginTop: 0 },
  bulletText: { flex: 1, fontSize: 14, color: colors.textSecondary, lineHeight: 22 },

  faq: {
    marginBottom: 18,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
  },
  faqQ: { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary, marginBottom: 8, lineHeight: 20 },
  faqA: { fontSize: 13, color: colors.textMuted, lineHeight: 21 },
});
}