import React, { useEffect, useMemo, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Palette, Wand2 } from "lucide-react-native";
import colors from "@/constants/colors";
import { useProfile } from "@/context/ProfileContext";
import MagicalLoader from "@/components/MagicalLoader";
import AiLookResultCard from "@/components/AiLookResultCard";
import HairResult3DViewerModal from "@/components/HairResult3DViewerModal";
import ScreenHeader from "@/components/ScreenHeader";
import {
  colorsForFamily,
  generateHairColor,
  type HairColorFamily,
} from "@/lib/hairColor";

const FAMILY_KEY = "hair_color_family";

export default function HairColorScreen() {
  const { referencePhoto } = useProfile();
  const [family, setFamilyState] = useState<HairColorFamily>("natural");
  const [colorId, setColorId] = useState<string | null>(null);
  const [customColor, setCustomColor] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [open3d, setOpen3d] = useState(false);

  const activeColors = useMemo(() => colorsForFamily(family), [family]);

  useEffect(() => {
    void AsyncStorage.getItem(FAMILY_KEY).then((f) => {
      if (f === "natural" || f === "fashion") setFamilyState(f);
    });
  }, []);

  useEffect(() => {
    if (colorId && !activeColors.some((c) => c.id === colorId)) {
      setColorId(null);
      setResult(null);
    }
  }, [family, colorId, activeColors]);

  const setFamily = async (f: HairColorFamily) => {
    setFamilyState(f);
    setColorId(null);
    setResult(null);
    setCustomColor("");
    await AsyncStorage.setItem(FAMILY_KEY, f);
  };

  const mutation = useMutation({
    mutationFn: ({ colorDesc, photoUri }: { colorDesc: string; photoUri: string }) =>
      generateHairColor(photoUri, colorDesc),
    onSuccess: (uri) => setResult(uri),
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Generation failed";
      Alert.alert("Hair Color", msg.length > 120 ? "Generation failed — try again." : msg);
    },
  });

  const runGenerate = () => {
    if (!referencePhoto) {
      Alert.alert("Reference photo needed", "Add your AI Reference photo in Profile first.");
      return;
    }
    const found = colorId ? activeColors.find((c) => c.id === colorId) : undefined;
    if (colorId && !found) {
      setColorId(null);
      Alert.alert("Hair Color", "Pick a color for the selected palette.");
      return;
    }
    const desc = found ? found.desc : customColor.trim();
    if (!desc) return;
    setResult(null);
    mutation.mutate({ colorDesc: desc, photoUri: referencePhoto });
  };

  return (
    <SafeAreaView style={s.container} edges={["top", "bottom"]}>
      <ScreenHeader
        kicker="STUDIO"
        title="Hair Color"
        subtitle="Try new shades on your reference photo"
      />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {!referencePhoto ? (
          <View style={s.emptyCard}>
            <Palette size={28} color={colors.primary} strokeWidth={1.5} />
            <Text style={s.emptyTitle}>Add your AI Reference photo</Text>
            <Text style={s.emptySub}>
              Profile → My Photos → AI Reference. We use that image for color try-on — not your avatar.
            </Text>
            <TouchableOpacity style={s.emptyBtn} onPress={() => router.push("/(tabs)/profile" as never)}>
              <Text style={s.emptyBtnTxt}>Go to Profile</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={s.familyRow}>
              {(["natural", "fashion"] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  style={[s.familyBtn, family === f && s.familyBtnOn]}
                  onPress={() => setFamily(f)}
                >
                  <Text style={[s.familyTxt, family === f && s.familyTxtOn]}>
                    {f === "natural" ? "Natural" : "Fashion"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.swatches}>
              {activeColors.map((color) => {
                const on = colorId === color.id;
                return (
                  <TouchableOpacity
                    key={color.id}
                    style={[s.swatch, on && s.swatchOn]}
                    onPress={() => {
                      setColorId(on ? null : color.id);
                      setCustomColor("");
                      setResult(null);
                    }}
                    activeOpacity={0.85}
                  >
                    <View style={[s.swatchDot, { backgroundColor: color.swatch }]} />
                    <Text style={[s.swatchTxt, on && s.swatchTxtOn]} numberOfLines={1}>
                      {color.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* When a result is showing, hide the input + hint + Generate row so
                the hero card and its Save / Regenerate actions fit without scroll.
                Picking a different swatch above clears the result and brings the
                controls back automatically. */}
            {!result ? (
              <>
                <View style={s.inputRow}>
                  <TextInput
                    style={s.input}
                    placeholder="Or describe a custom color…"
                    placeholderTextColor={colors.textMuted}
                    value={customColor}
                    onChangeText={(v) => {
                      setCustomColor(v);
                      setColorId(null);
                      setResult(null);
                    }}
                  />
                </View>

                <Text style={s.hint}>
                  We preserve your face, expression, and current hairstyle — only the color changes.
                </Text>

                <TouchableOpacity
                  style={[s.genBtn, (!colorId && !customColor.trim()) && s.genBtnOff]}
                  onPress={runGenerate}
                  disabled={(!colorId && !customColor.trim()) || mutation.isPending}
                >
                  {mutation.isPending ? (
                    <ActivityIndicator size="small" color={colors.bg} />
                  ) : (
                    <>
                      <Wand2 size={16} color={colors.bg} strokeWidth={2.2} />
                      <Text style={s.genBtnTxt}>Generate color</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            ) : null}

            {result && referencePhoto ? (
              <AiLookResultCard
                beforeUri={referencePhoto}
                afterUri={result}
                onOpen3d={() => setOpen3d(true)}
                onRegenerate={runGenerate}
                regenerating={mutation.isPending}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      <MagicalLoader fullScreen visible={mutation.isPending} text="Coloring your hair…" />
      <HairResult3DViewerModal
        visible={open3d && !!result}
        imageUri={result ?? ""}
        onClose={() => setOpen3d(false)}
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
  familyRow: { flexDirection: "row", gap: 8 },
  familyBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  familyBtnOn: { backgroundColor: colors.primary + "22", borderColor: colors.primary },
  familyTxt: { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary },
  familyTxtOn: { color: colors.primary, fontWeight: "700" as const },
  swatches: { gap: 10, paddingVertical: 4, paddingRight: 4 },
  swatch: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  swatchOn: { backgroundColor: colors.primary + "1A", borderColor: colors.primary },
  swatchDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#00000055",
  },
  swatchTxt: { fontSize: 12, fontWeight: "600" as const, color: colors.textSecondary, maxWidth: 110 },
  swatchTxtOn: { color: colors.primary, fontWeight: "700" as const },
  inputRow: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  input: { fontSize: 14, color: colors.textPrimary },
  hint: { fontSize: 11, color: colors.textMuted, lineHeight: 15, paddingHorizontal: 2 },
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
