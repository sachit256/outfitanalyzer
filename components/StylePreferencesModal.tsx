import React, { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, StatusBar, Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X, Check, SlidersHorizontal } from "lucide-react-native";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { ThemedStatusBarOverride } from "@/components/ThemedStatusBar";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";
import {
  StylePreferences, DEFAULT_PREFS,
  STYLE_VIBES, COLOUR_OPTIONS, OCCASION_OPTIONS, BUDGET_OPTIONS, FIT_OPTIONS,
  loadStylePreferences, saveStylePreferences,
} from "@/lib/stylePreferences";

type Props = {
  visible: boolean;
  onClose: () => void;
};

function toggle(arr: string[], val: string): string[] {
  return arr.includes(val) ? arr.filter(v => v !== val) : [...arr, val];
}

export default function StylePreferencesModal({ visible, onClose }: Props) {
  const st = useThemedStyles(createstStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [prefs, setPrefs] = useState<StylePreferences>({ ...DEFAULT_PREFS });
  const [saving, setSaving] = useState(false);

  // Modal + statusBarTranslucent often reports 0 via SafeAreaView alone — pad explicitly.
  const topPad = Math.max(insets.top, Platform.OS === "android" ? (StatusBar.currentHeight ?? 24) : 12);
  const bottomPad = Math.max(insets.bottom, 12);

  useEffect(() => {
    if (visible) {
      loadStylePreferences().then(setPrefs);
    }
  }, [visible]);

  const handleSave = async () => {
    setSaving(true);
    await saveStylePreferences(prefs);
    setSaving(false);
    onClose();
  };

  const SectionHeader = ({ title, subtitle }: { title: string; subtitle: string }) => (
    <View style={st.sectionHead}>
      <Text style={st.sectionTitle}>{title}</Text>
      <Text style={st.sectionSub}>{subtitle}</Text>
    </View>
  );

  const setVibe    = (v: string) => setPrefs(p => ({ ...p, styleVibes:      toggle(p.styleVibes,      v) }));
  const setColor   = (v: string) => setPrefs(p => ({ ...p, favouriteColors: toggle(p.favouriteColors, v) }));
  const setOcc     = (v: string) => setPrefs(p => ({ ...p, occasions:        toggle(p.occasions,        v) }));
  const setBudget  = (v: string) => setPrefs(p => ({ ...p, budget:           p.budget === v ? "" : v }));
  const setFit     = (v: string) => setPrefs(p => ({ ...p, fitPreference:    p.fitPreference === v ? "" : v }));

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={[st.root, { paddingTop: topPad, paddingBottom: bottomPad }]}>
        <ThemedStatusBarOverride />

        {/* ── Header ── */}
        <View style={st.header}>
          <TouchableOpacity style={st.closeBtn} onPress={onClose} activeOpacity={0.7}>
            <X size={18} color={colors.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
          <View style={st.headerCenter}>
            <Text style={st.headerTitle}>Style Preferences</Text>
            <Text style={st.headerSub}>Personalises all AI feedback</Text>
          </View>
          <TouchableOpacity
            style={[st.saveBtn, saving && { opacity: 0.6 }]}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.8}
          >
            <Check size={14} color={colors.bg} strokeWidth={2.5} />
            <Text style={st.saveBtnTxt}>Save</Text>
          </TouchableOpacity>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={st.scroll}>

          {/* ── AI Personalization Banner ── */}
          <View style={st.banner}>
            <SlidersHorizontal size={14} color={colors.primary} strokeWidth={2} />
            <Text style={st.bannerTxt}>
              These preferences are sent to the AI during Outfit Analysis, Celebrity Try-On, and Style DNA — making every result specific to you.
            </Text>
          </View>

          {/* ── Style Vibes ── */}
          <SectionHeader title="Style Vibes" subtitle="Pick all that resonate with you (multi-select)" />
          <View style={st.chipsWrap}>
            {STYLE_VIBES.map(v => {
              const active = prefs.styleVibes.includes(v);
              return (
                <TouchableOpacity
                  key={v}
                  style={[st.chip, active && st.chipActive]}
                  onPress={() => setVibe(v)}
                  activeOpacity={0.75}
                >
                  <Text style={[st.chipTxt, active && st.chipTxtActive]}>{v}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ── Favourite Colours ── */}
          <SectionHeader title="Favourite Colours" subtitle="Colors you reach for most (multi-select)" />
          <View style={st.colorsWrap}>
            {COLOUR_OPTIONS.map(({ label, hex }) => {
              const active = prefs.favouriteColors.includes(label);
              return (
                <TouchableOpacity
                  key={label}
                  style={st.colorItem}
                  onPress={() => setColor(label)}
                  activeOpacity={0.8}
                >
                  <View style={[
                    st.colorDot,
                    { backgroundColor: hex },
                    active && st.colorDotActive,
                  ]}>
                    {active && <Check size={12} color={label === "White" ? "#333" : "#fff"} strokeWidth={3} />}
                  </View>
                  <Text style={[st.colorLabel, active && st.colorLabelActive]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ── Occasions ── */}
          <SectionHeader title="Usual Occasions" subtitle="What you typically dress for (multi-select)" />
          <View style={st.chipsWrap}>
            {OCCASION_OPTIONS.map(v => {
              const active = prefs.occasions.includes(v);
              return (
                <TouchableOpacity
                  key={v}
                  style={[st.chip, active && st.chipActive]}
                  onPress={() => setOcc(v)}
                  activeOpacity={0.75}
                >
                  <Text style={[st.chipTxt, active && st.chipTxtActive]}>{v}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ── Budget ── */}
          <SectionHeader title="Budget Range" subtitle="For shopping suggestions (single-select)" />
          <View style={st.segmentRow}>
            {BUDGET_OPTIONS.map(v => {
              const active = prefs.budget === v;
              return (
                <TouchableOpacity
                  key={v}
                  style={[st.segment, active && st.segmentActive]}
                  onPress={() => setBudget(v)}
                  activeOpacity={0.8}
                >
                  <Text style={[st.segmentTxt, active && st.segmentTxtActive]}>{v}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ── Fit Preference ── */}
          <SectionHeader title="Fit Preference" subtitle="How you like your clothes to sit (single-select)" />
          <View style={st.segmentRow}>
            {FIT_OPTIONS.map(v => {
              const active = prefs.fitPreference === v;
              return (
                <TouchableOpacity
                  key={v}
                  style={[st.segment, active && st.segmentActive]}
                  onPress={() => setFit(v)}
                  activeOpacity={0.8}
                >
                  <Text style={[st.segmentTxt, active && st.segmentTxtActive]}>{v}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ── Bottom save button ── */}
          <TouchableOpacity
            style={[st.bottomSave, saving && { opacity: 0.6 }]}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.85}
          >
            <Check size={16} color={colors.bg} strokeWidth={2.5} />
            <Text style={st.bottomSaveTxt}>{saving ? "Saving…" : "Save Preferences"}</Text>
          </TouchableOpacity>

          <View style={{ height: 32 }} />
        </ScrollView>
      </View>
    </Modal>
  );
}

function createstStyles(colors: AppColors) {
  return StyleSheet.create({
  root:   { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingHorizontal: 18, paddingTop: 8, gap: 6 },

  header:       { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.separator, gap: 12 },
  headerCenter: { flex: 1, alignItems: "center" },
  headerTitle:  { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.3 },
  headerSub:    { fontSize: 11, color: colors.textMuted, marginTop: 1 },
  closeBtn:     { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  saveBtn:      { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  saveBtnTxt:   { fontSize: 13, fontWeight: "700" as const, color: colors.bg },

  banner:    { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: colors.primary + "12", borderRadius: 14, borderWidth: 1, borderColor: colors.primary + "28", padding: 13, marginTop: 8, marginBottom: 6 },
  bannerTxt: { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 18 },

  sectionHead:  { marginTop: 20, marginBottom: 10 },
  sectionTitle: { fontSize: 14, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: 0.4, textTransform: "uppercase" },
  sectionSub:   { fontSize: 12, color: colors.textMuted, marginTop: 2 },

  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip:      { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  chipActive:{ backgroundColor: colors.primary + "22", borderColor: colors.primary },
  chipTxt:   { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary },
  chipTxtActive: { color: colors.primary, fontWeight: "700" as const },

  colorsWrap:      { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  colorItem:       { alignItems: "center", gap: 6, width: 52 },
  colorDot:        { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "transparent" },
  colorDotActive:  { borderColor: colors.primary, transform: [{ scale: 1.12 }] },
  colorLabel:      { fontSize: 10, color: colors.textMuted, fontWeight: "600" as const, textAlign: "center" },
  colorLabelActive:{ color: colors.primary },

  segmentRow:       { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  segment:          { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  segmentActive:    { backgroundColor: colors.primary + "22", borderColor: colors.primary },
  segmentTxt:       { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary },
  segmentTxtActive: { color: colors.primary, fontWeight: "700" as const },

  bottomSave:    { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16, marginTop: 24 },
  bottomSaveTxt: { fontSize: 15, fontWeight: "800" as const, color: colors.bg, letterSpacing: 0.2 },
});
}