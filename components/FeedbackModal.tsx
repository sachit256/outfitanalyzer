import React, { useState } from "react";
import {
  View, Text, StyleSheet, Modal, TouchableOpacity,
  TextInput, ScrollView, KeyboardAvoidingView, Platform,
  ActivityIndicator,
} from "react-native";
import { X, Lightbulb, PlusCircle, Bug, MessageSquare, CheckCircle2, Send } from "lucide-react-native";
import { supabase } from "@/supabase";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

type FeedbackType = "suggestion" | "feature_request" | "bug_report" | "other";

const TYPES: { key: FeedbackType; label: string; hint: string; Icon: any }[] = [
  { key: "suggestion",      label: "Suggestion",       hint: "General idea to improve the app",   Icon: Lightbulb },
  { key: "feature_request", label: "Feature Request",  hint: "Something new you'd love to see",   Icon: PlusCircle },
  { key: "bug_report",      label: "Bug Report",       hint: "Something isn't working right",     Icon: Bug },
  { key: "other",           label: "Other",            hint: "Anything else on your mind",        Icon: MessageSquare },
];

const MAX = 1000;

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function FeedbackModal({ visible, onClose }: Props) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const [type,     setType]     = useState<FeedbackType>("suggestion");
  const [message,  setMessage]  = useState("");
  const [loading,  setLoading]  = useState(false);
  const [success,  setSuccess]  = useState(false);
  const [error,    setError]    = useState<string | null>(null);

  const remaining = MAX - message.length;
  const canSubmit = message.trim().length >= 10 && !loading;

  const handleClose = () => {
    if (loading) return;
    setMessage(""); setType("suggestion"); setSuccess(false); setError(null);
    onClose();
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setLoading(true); setError(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { error: dbErr } = await supabase
        .from("feedback")
        .insert({ user_id: user?.id ?? null, type, message: message.trim() });
      if (dbErr) throw dbErr;
      setSuccess(true);
      setMessage("");
    } catch (e: any) {
      setError(e?.message ?? "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={s.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TouchableOpacity style={s.backdrop} activeOpacity={1} onPress={handleClose} />
        <View style={s.sheet}>
          <View style={s.handle} />

          {/* Header */}
          <View style={s.header}>
            <View style={s.headerLeft}>
              <View style={s.headerIcon}>
                <MessageSquare size={18} color={colors.primary} strokeWidth={1.8} />
              </View>
              <View>
                <Text style={s.title}>Share Feedback</Text>
                <Text style={s.subtitle}>Help us make StyleSense better</Text>
              </View>
            </View>
            <TouchableOpacity style={s.closeBtn} onPress={handleClose} activeOpacity={0.7}>
              <X size={18} color={colors.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

            {success ? (
              <View style={s.successWrap}>
                <View style={s.successIcon}>
                  <CheckCircle2 size={40} color={colors.primary} strokeWidth={1.5} />
                </View>
                <Text style={s.successTitle}>Thank you!</Text>
                <Text style={s.successMsg}>Your feedback has been received. We read every single submission and use them to shape what we build next.</Text>
                <TouchableOpacity style={s.doneBtn} onPress={handleClose} activeOpacity={0.85}>
                  <Text style={s.doneBtnTxt}>Done</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={s.body}>

                {/* Type selector */}
                <Text style={s.fieldLabel}>WHAT KIND OF FEEDBACK?</Text>
                <View style={s.typeGrid}>
                  {TYPES.map(({ key, label, hint, Icon }) => {
                    const active = type === key;
                    const iconColor = active ? colors.primary : colors.textSecondary;
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[s.typeCard, active && s.typeCardActive]}
                        onPress={() => setType(key)}
                        activeOpacity={0.75}
                      >
                        <Icon size={18} color={iconColor} strokeWidth={1.8} />
                        <Text style={[s.typeLabel, active && s.typeLabelActive]}>{label}</Text>
                        <Text style={s.typeHint} numberOfLines={2}>{hint}</Text>
                        {active && <View style={s.typeActiveDot} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Message */}
                <Text style={[s.fieldLabel, { marginTop: 20 }]}>YOUR MESSAGE</Text>
                <View style={s.textAreaWrap}>
                  <TextInput
                    style={s.textArea}
                    multiline
                    numberOfLines={6}
                    placeholder="Tell us what's on your mind the more detail, the better…"
                    placeholderTextColor={colors.textMuted}
                    value={message}
                    onChangeText={(v) => v.length <= MAX && setMessage(v)}
                    textAlignVertical="top"
                    returnKeyType="default"
                  />
                  <View style={s.counterRow}>
                    {message.trim().length < 10 && message.length > 0 && (
                      <Text style={s.minHint}>At least 10 characters needed</Text>
                    )}
                    {message.trim().length === 0 && (
                      <Text style={s.minHint} />
                    )}
                    {message.trim().length >= 10 && (
                      <Text style={s.minHintGood}>✓ Looks good</Text>
                    )}
                    <Text style={[s.counter, remaining < 100 && { color: colors.warning }, remaining < 20 && { color: colors.accent }]}>
                      {remaining}
                    </Text>
                  </View>
                </View>

                {error && (
                  <View style={s.errorBox}>
                    <Text style={s.errorTxt}>{error}</Text>
                  </View>
                )}

                {/* Submit */}
                <TouchableOpacity
                  style={[s.submitBtn, !canSubmit && s.submitBtnOff]}
                  onPress={handleSubmit}
                  disabled={!canSubmit}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color={colors.bg} />
                  ) : (
                    <>
                      <Send size={16} color={colors.bg} strokeWidth={2} />
                      <Text style={s.submitTxt}>Send Feedback</Text>
                    </>
                  )}
                </TouchableOpacity>

                <Text style={s.privacyNote}>✦ Submissions are linked to your account so we can follow up</Text>

              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  overlay:     { flex: 1, justifyContent: "flex-end" },
  backdrop:    { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.65)" },
  sheet:       { backgroundColor: colors.modalSheet, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: colors.cardBorder, maxHeight: "92%", paddingBottom: 32 },
  handle:      { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.separator, alignSelf: "center", marginTop: 10, marginBottom: 4 },

  header:      { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.separator },
  headerLeft:  { flexDirection: "row", alignItems: "center", gap: 12 },
  headerIcon:  { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary + "14", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center" },
  title:       { fontSize: 17, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.3 },
  subtitle:    { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  closeBtn:    { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },

  body:        { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8, gap: 0 },

  fieldLabel:  { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2, marginBottom: 12 },

  typeGrid:    { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  typeCard:    { width: "47%", backgroundColor: colors.card, borderRadius: 14, borderWidth: 1.5, borderColor: colors.cardBorder, padding: 12, gap: 8, position: "relative" as const, overflow: "hidden" as const },
  typeCardActive:{ borderColor: colors.primary, backgroundColor: colors.primary + "12" },
  typeLabel:   { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary },
  typeLabelActive:{ color: colors.primary },
  typeHint:    { fontSize: 11, color: colors.textMuted, lineHeight: 16 },
  typeActiveDot:{ position: "absolute" as const, top: 10, right: 10, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },

  textAreaWrap:{ backgroundColor: colors.card, borderRadius: 16, borderWidth: 1.5, borderColor: colors.cardBorder, padding: 14, gap: 8 },
  textArea:    { fontSize: 14, color: colors.textPrimary, lineHeight: 22, minHeight: 120 },
  counterRow:  { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  counter:     { fontSize: 11, color: colors.textMuted, fontWeight: "600" as const },
  minHint:     { fontSize: 11, color: colors.textMuted },
  minHintGood: { fontSize: 11, color: colors.success, fontWeight: "600" as const },

  errorBox:    { backgroundColor: "#2A0A0A", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: "#5C1A1A", marginTop: 12 },
  errorTxt:    { fontSize: 13, color: colors.accent },

  submitBtn:   { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16, marginTop: 20 },
  submitBtnOff:{ opacity: 0.38 },
  submitTxt:   { fontSize: 15, fontWeight: "800" as const, color: colors.bg, letterSpacing: 0.2 },

  privacyNote: { fontSize: 11, color: colors.textMuted, textAlign: "center", marginTop: 12, marginBottom: 4 },

  successWrap: { alignItems: "center", paddingHorizontal: 32, paddingVertical: 40, gap: 14 },
  successIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primary + "14", borderWidth: 1.5, borderColor: colors.primary + "35", alignItems: "center", justifyContent: "center" },
  successTitle:{ fontSize: 24, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.5 },
  successMsg:  { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 22 },
  doneBtn:     { backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  doneBtnTxt:  { fontSize: 15, fontWeight: "800" as const, color: colors.bg },
});
}