import React, { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Scissors, Wand2 } from "lucide-react-native";
import colors from "@/constants/colors";
import { useProfile } from "@/context/ProfileContext";
import MagicalLoader from "@/components/MagicalLoader";
import AiLookResultCard from "@/components/AiLookResultCard";
import HairResult3DViewerModal from "@/components/HairResult3DViewerModal";
import ScreenHeader from "@/components/ScreenHeader";
import {
  HAIR_GENDER_KEY,
  stylesForGender,
  generateHairTryOn,
  type HairGender,
} from "@/lib/hairTryOn";

export default function HairTryOnScreen() {
  const { referencePhoto } = useProfile();
  const [hairGender, setHairGenderState] = useState<HairGender>("female");
  const [hairStyleId, setHairStyleId] = useState<string | null>(null);
  const [hairCustom, setHairCustom] = useState("");
  const [hairResult, setHairResult] = useState<string | null>(null);
  const [hair3dOpen, setHair3dOpen] = useState(false);

  const activeStyles = stylesForGender(hairGender);

  useEffect(() => {
    void AsyncStorage.getItem(HAIR_GENDER_KEY).then((g) => {
      if (g === "male" || g === "female") setHairGenderState(g);
    });
  }, []);

  useEffect(() => {
    if (hairStyleId && !activeStyles.some((s) => s.id === hairStyleId)) {
      setHairStyleId(null);
      setHairResult(null);
    }
  }, [hairGender, hairStyleId, activeStyles]);

  const setHairGender = async (g: HairGender) => {
    setHairGenderState(g);
    setHairStyleId(null);
    setHairResult(null);
    setHairCustom("");
    await AsyncStorage.setItem(HAIR_GENDER_KEY, g);
  };

  const hairMutation = useMutation({
    mutationFn: ({
      styleDesc,
      gender,
      photoUri,
    }: {
      styleDesc: string;
      gender: HairGender;
      photoUri: string;
    }) => generateHairTryOn(photoUri, styleDesc, gender),
    onSuccess: (uri) => setHairResult(uri),
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Generation failed";
      Alert.alert("Hair Try-On", msg.length > 120 ? "Generation failed — try again." : msg);
    },
  });

  const runGenerate = () => {
    if (!referencePhoto) {
      Alert.alert("Reference photo needed", "Add your AI Reference photo in Profile first.");
      return;
    }
    const found = hairStyleId ? activeStyles.find((st) => st.id === hairStyleId) : undefined;
    if (hairStyleId && !found) {
      setHairStyleId(null);
      Alert.alert("Hair Try-On", "Pick a style for the selected gender.");
      return;
    }
    const desc = found ? found.desc : hairCustom.trim();
    if (!desc) return;
    setHairResult(null);
    hairMutation.mutate({ styleDesc: desc, gender: hairGender, photoUri: referencePhoto });
  };

  return (
    <SafeAreaView style={s.container} edges={["top", "bottom"]}>
      <ScreenHeader
        kicker="STUDIO"
        title="Hair Try-On"
        subtitle="New cuts & styles on your reference photo"
      />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {!referencePhoto ? (
          <View style={s.emptyCard}>
            <Scissors size={28} color={colors.primary} strokeWidth={1.5} />
            <Text style={s.emptyTitle}>Add your AI Reference photo</Text>
            <Text style={s.emptySub}>
              Profile → My Photos → AI Reference. We use that image for hair styling — not your avatar.
            </Text>
            <TouchableOpacity style={s.emptyBtn} onPress={() => router.push("/(tabs)/profile" as never)}>
              <Text style={s.emptyBtnTxt}>Go to Profile</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={s.genderRow}>
              {(["female", "male"] as const).map((g) => (
                <TouchableOpacity
                  key={g}
                  style={[s.genderBtn, hairGender === g && s.genderBtnOn]}
                  onPress={() => setHairGender(g)}
                >
                  <Text style={[s.genderTxt, hairGender === g && s.genderTxtOn]}>
                    {g === "female" ? "Female" : "Male"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
              {activeStyles.map((style) => {
                const on = hairStyleId === style.id;
                return (
                  <TouchableOpacity
                    key={style.id}
                    style={[s.chip, on && s.chipOn]}
                    onPress={() => {
                      setHairStyleId(on ? null : style.id);
                      setHairCustom("");
                      setHairResult(null);
                    }}
                  >
                    <Text style={[s.chipTxt, on && s.chipTxtOn]}>{style.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Collapse the custom input + Generate button once a result is
                visible so the hero card + Save / Regenerate fit without scroll.
                Tapping a different style chip clears the result and brings them
                back automatically. */}
            {!hairResult ? (
              <>
                <View style={s.inputRow}>
                  <TextInput
                    style={s.input}
                    placeholder="Or describe a custom style…"
                    placeholderTextColor={colors.textMuted}
                    value={hairCustom}
                    onChangeText={(v) => {
                      setHairCustom(v);
                      setHairStyleId(null);
                      setHairResult(null);
                    }}
                  />
                </View>

                <TouchableOpacity
                  style={[s.genBtn, (!hairStyleId && !hairCustom.trim()) && s.genBtnOff]}
                  onPress={runGenerate}
                  disabled={(!hairStyleId && !hairCustom.trim()) || hairMutation.isPending}
                >
                  {hairMutation.isPending ? (
                    <ActivityIndicator size="small" color={colors.bg} />
                  ) : (
                    <>
                      <Wand2 size={16} color={colors.bg} strokeWidth={2.2} />
                      <Text style={s.genBtnTxt}>Generate look</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            ) : null}

            {hairResult && referencePhoto ? (
              <AiLookResultCard
                beforeUri={referencePhoto}
                afterUri={hairResult}
                onOpen3d={() => setHair3dOpen(true)}
                onRegenerate={runGenerate}
                regenerating={hairMutation.isPending}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      <MagicalLoader fullScreen visible={hairMutation.isPending} text="Styling your hair…" />
      <HairResult3DViewerModal
        visible={hair3dOpen && !!hairResult}
        imageUri={hairResult ?? ""}
        onClose={() => setHair3dOpen(false)}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 16, paddingBottom: 24, gap: 12 },
  emptyCard: {
    alignItems: "center",
    gap: 12,
    padding: 24,
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  emptyTitle: { fontSize: 17, fontWeight: "800" as const, color: colors.textPrimary },
  emptySub: { fontSize: 13, color: colors.textMuted, textAlign: "center", lineHeight: 20 },
  emptyBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  emptyBtnTxt: { fontSize: 14, fontWeight: "800" as const, color: colors.bg },
  genderRow: { flexDirection: "row", gap: 8 },
  genderBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  genderBtnOn: { backgroundColor: colors.primary + "22", borderColor: colors.primary },
  genderTxt: { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary },
  genderTxtOn: { color: colors.primary, fontWeight: "700" as const },
  chips: { gap: 8, paddingVertical: 4 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTxt: { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary },
  chipTxtOn: { color: colors.bg, fontWeight: "700" as const },
  inputRow: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  input: { fontSize: 14, color: colors.textPrimary },
  genBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
  },
  genBtnOff: { opacity: 0.4 },
  genBtnTxt: { fontSize: 15, fontWeight: "800" as const, color: colors.bg },
});
