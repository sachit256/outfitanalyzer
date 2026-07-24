import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
} from "react-native";
import { router } from "expo-router";
import {
  User,
  ImagePlus,
  ChevronRight,
  Sun,
  ScanFace,
  Camera,
  Sparkles,
  ArrowRight,
} from "lucide-react-native";
import colors from "@/constants/colors";

type Props = {
  /** Feature name shown in the title, e.g. "Hair Try-On". */
  feature?: string;
  /** Smaller layout for modals or inline sections. */
  compact?: boolean;
};

const STEPS = [
  {
    n: "1",
    title: "Open Profile",
    desc: "Tap Profile in the bottom tab bar",
  },
  {
    n: "2",
    title: "Find My Photos",
    desc: 'Tap the "AI Reference" tile not Avatar',
  },
  {
    n: "3",
    title: "Add your portrait",
    desc: "Take or pick a clear front-facing photo",
  },
] as const;

const TIPS = [
  { Icon: Sun, label: "Good lighting" },
  { Icon: ScanFace, label: "Face forward" },
  { Icon: User, label: "Neutral look" },
  { Icon: Camera, label: "Shoulders up" },
] as const;

function FlowInfographic() {
  return (
    <View style={st.flowCard}>
      <Text style={st.flowKicker}>SETUP FLOW</Text>

      <View style={st.flowRow}>
        <View style={st.flowNode}>
          <View style={st.flowIconWrap}>
            <User size={18} color={colors.primary} strokeWidth={1.8} />
          </View>
          <Text style={st.flowNodeLabel}>Profile</Text>
          <Text style={st.flowNodeSub}>tab</Text>
        </View>

        <View style={st.flowArrow}>
          <View style={st.flowArrowLine} />
          <ArrowRight size={14} color={colors.primary} strokeWidth={2.2} />
        </View>

        <View style={st.flowNode}>
          <View style={[st.flowIconWrap, st.flowIconWrapMuted]}>
            <ImagePlus size={18} color={colors.textSecondary} strokeWidth={1.8} />
          </View>
          <Text style={st.flowNodeLabel}>My Photos</Text>
          <Text style={st.flowNodeSub}>section</Text>
        </View>

        <View style={st.flowArrow}>
          <View style={st.flowArrowLine} />
          <ArrowRight size={14} color={colors.primary} strokeWidth={2.2} />
        </View>

        <View style={st.flowNode}>
          <View style={[st.flowIconWrap, st.flowIconWrapHighlight]}>
            <Sparkles size={18} color={colors.primary} strokeWidth={1.8} />
          </View>
          <Text style={[st.flowNodeLabel, st.flowNodeLabelHighlight]}>AI Reference</Text>
          <Text style={st.flowNodeSub}>tap here</Text>
        </View>
      </View>

      <View style={st.mockCard}>
        <View style={st.mockHeader}>
          <View style={st.mockDot} />
          <Text style={st.mockHeaderTxt}>MY PHOTOS</Text>
        </View>
        <View style={st.mockTiles}>
          <View style={st.mockTile}>
            <View style={st.mockThumbEmpty}>
              <User size={14} color={colors.textMuted} strokeWidth={1.6} />
            </View>
            <Text style={st.mockTileLabel}>Avatar</Text>
          </View>
          <View style={[st.mockTile, st.mockTileActive]}>
            <View style={[st.mockThumbEmpty, st.mockThumbHighlight]}>
              <ImagePlus size={14} color={colors.primary} strokeWidth={1.8} />
            </View>
            <Text style={[st.mockTileLabel, st.mockTileLabelActive]}>AI Reference</Text>
            <View style={st.mockTapBadge}>
              <Text style={st.mockTapBadgeTxt}>TAP</Text>
            </View>
          </View>
        </View>
      </View>

      <Text style={st.flowNote}>
        One photo powers Hair Try-On, Outfit on You, and wardrobe previews. Your face stays identical in every result.
      </Text>
    </View>
  );
}

export default function ReferencePhotoGuide({ feature, compact = false }: Props) {
  const title = feature
    ? `Set up your photo for ${feature}`
    : "Set up your AI Reference photo";

  const goProfile = () => router.push("/(tabs)/profile" as never);

  const content = (
    <>
      <View style={st.hero}>
        <View style={st.heroIcon}>
          <ImagePlus size={26} color={colors.primary} strokeWidth={1.6} />
        </View>
        <Text style={st.title}>{title}</Text>
        <Text style={st.subtitle}>
          Studio tools need an AI Reference portrait from your Profile. Add it once reuse it everywhere.
        </Text>
      </View>

      {!compact ? <FlowInfographic /> : null}

      <View style={st.stepsCard}>
        <Text style={st.sectionLabel}>{compact ? "QUICK STEPS" : "STEP BY STEP"}</Text>
        {STEPS.map((step, i) => (
          <View
            key={step.n}
            style={[st.stepRow, i < STEPS.length - 1 && st.stepRowBorder]}
          >
            <View style={st.stepNum}>
              <Text style={st.stepNumTxt}>{step.n}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={st.stepTitle}>{step.title}</Text>
              <Text style={st.stepDesc}>{step.desc}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* <View style={st.tipsCard}>
        <Text style={st.sectionLabel}>PHOTO TIPS</Text>
        <View style={st.tipsGrid}>
          {TIPS.map(({ Icon, label }) => (
            <View key={label} style={st.tipChip}>
              <Icon size={13} color={colors.primary} strokeWidth={2} />
              <Text style={st.tipTxt}>{label}</Text>
            </View>
          ))}
        </View>
      </View> */}

      <TouchableOpacity style={st.cta} onPress={goProfile} activeOpacity={0.85}>
        <Text style={st.ctaTxt}>Go to Profile</Text>
        <ChevronRight size={16} color={colors.black} strokeWidth={2.5} />
      </TouchableOpacity>
    </>
  );

  if (compact) {
    return <View style={st.compactWrap}>{content}</View>;
  }

  return (
    <ScrollView
      style={st.scroll}
      contentContainerStyle={st.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {content}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 24, gap: 14 },
  compactWrap: { gap: 12 },

  hero: { alignItems: "center", gap: 8, paddingHorizontal: 8 },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.primary + "14",
    borderWidth: 1,
    borderColor: colors.primary + "33",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 17,
    fontWeight: "800" as const,
    color: colors.textPrimary,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 19,
  },

  flowCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    gap: 12,
  },
  flowKicker: {
    fontSize: 10,
    fontWeight: "800" as const,
    color: colors.textMuted,
    letterSpacing: 1.4,
  },
  flowRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  flowNode: { flex: 1, alignItems: "center", gap: 3 },
  flowIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  flowIconWrapMuted: { opacity: 0.85 },
  flowIconWrapHighlight: {
    borderColor: colors.primary + "66",
    backgroundColor: colors.primary + "12",
  },
  flowNodeLabel: {
    fontSize: 10,
    fontWeight: "700" as const,
    color: colors.textPrimary,
    textAlign: "center",
  },
  flowNodeLabelHighlight: { color: colors.primary },
  flowNodeSub: {
    fontSize: 9,
    color: colors.textMuted,
    textAlign: "center",
  },
  flowArrow: {
    flexDirection: "row",
    alignItems: "center",
    width: 22,
    marginHorizontal: 2,
  },
  flowArrowLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.primary + "44",
    marginRight: -4,
  },

  mockCard: {
    backgroundColor: colors.bg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 10,
    gap: 8,
  },
  mockHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  mockDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  mockHeaderTxt: {
    fontSize: 9,
    fontWeight: "800" as const,
    color: colors.textMuted,
    letterSpacing: 1.2,
  },
  mockTiles: { flexDirection: "row", gap: 8 },
  mockTile: {
    flex: 1,
    alignItems: "center",
    gap: 5,
    padding: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "transparent",
  },
  mockTileActive: {
    borderColor: colors.primary + "55",
    backgroundColor: colors.primary + "0A",
  },
  mockThumbEmpty: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderStyle: "dashed" as const,
    alignItems: "center",
    justifyContent: "center",
  },
  mockThumbHighlight: {
    borderColor: colors.primary + "66",
    borderStyle: "solid" as const,
  },
  mockTileLabel: {
    fontSize: 9,
    fontWeight: "600" as const,
    color: colors.textMuted,
  },
  mockTileLabelActive: { color: colors.primary, fontWeight: "800" as const },
  mockTapBadge: {
    position: "absolute",
    top: 2,
    right: 2,
    backgroundColor: colors.primary,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  mockTapBadgeTxt: {
    fontSize: 7,
    fontWeight: "800" as const,
    color: colors.black,
    letterSpacing: 0.4,
  },
  flowNote: {
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 16,
  },

  stepsCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: "hidden",
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: "800" as const,
    color: colors.textMuted,
    letterSpacing: 1.4,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  stepRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
  },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary + "18",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumTxt: {
    fontSize: 12,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: "700" as const,
    color: colors.textPrimary,
  },
  stepDesc: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 17,
    marginTop: 2,
  },

  tipsCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingBottom: 12,
    gap: 8,
  },
  tipsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 14,
  },
  tipChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  tipTxt: {
    fontSize: 11,
    fontWeight: "600" as const,
    color: colors.textSecondary,
  },

  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: Platform.OS === "ios" ? 14 : 13,
    marginTop: 2,
  },
  ctaTxt: {
    fontSize: 14,
    fontWeight: "800" as const,
    color: colors.black,
  },
});
