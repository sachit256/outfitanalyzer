import React, { useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  Image, Platform, KeyboardAvoidingView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { generateObject } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import {
  Link2, Shirt, ImageOff, RotateCcw, Sparkles, Wand2, Crown,
} from "lucide-react-native";
import { useProfile } from "@/context/ProfileContext";
import { useAiCredits } from "@/context/CreditsContext";
import ScreenHeader from "@/components/ScreenHeader";
import ReferencePhotoGuide from "@/components/ReferencePhotoGuide";
import OutfitApplyTransition from "@/components/OutfitApplyTransition";
import AiLookResultCard from "@/components/AiLookResultCard";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import { resolveOutfitImageUrl } from "@/lib/outfitUrlImage";
import { uriToDataUrl } from "@/lib/imageBase64";
import { requestImageEdit } from "@/lib/imageEdit";
import { loadStylePreferences, buildPrefsPromptSnippet, type StylePreferences } from "@/lib/stylePreferences";
import { loadStyleDnaHistory, type StyleDnaEntry } from "@/lib/styleDna";
import { useMaybeShowInterstitial } from "@/lib/ads/useMaybeShowInterstitial";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

const FACE_LOCK =
  `ABSOLUTE PRIORITY: The person's face must remain 100% IDENTICAL. ` +
  `DO NOT change facial features, skin tone, face structure, or facial expression in ANY way.\n\n` +
  `Apply ONLY clothing, outfit, and styling changes. The person must look exactly the same from the neck up — ` +
  `same expression, eyes, nose, lips, and skin. Keep hair unchanged unless the outfit clearly requires a visible accessory.\n` +
  `Photorealistic three-quarter or full-body fashion photo, flattering natural lighting, simple clean background.\n\n` +
  `RULES: Zero face modifications. Only change outfit and styling as described.`;

async function generateOutfitOnYouFromBase64(outfitBase64: string, myBase64: string): Promise<string> {
  const dualPrompt =
    `${FACE_LOCK}\n\n` +
    `TWO reference images: FIRST = an outfit photo found online (it may show someone else wearing it — ` +
    `ignore their face, identity, and body; focus only on the clothing). SECOND = the person who will wear it.\n\n` +
    `Dress the person (second image) in the outfit shown in the first image, matching the garments, colors, ` +
    `and styling as closely as possible.`;

  try {
    return await requestImageEdit(dualPrompt, [
      { type: "image", image: outfitBase64 },
      { type: "image", image: myBase64 },
    ]);
  } catch (dualErr) {
    console.warn("[OutfitURL] Dual-image edit failed, describing outfit as fallback:", dualErr);
    const described = await generateObject({
      messages: [{
        role: "user",
        content: [
          { type: "image", image: outfitBase64 },
          {
            type: "text",
            text:
              "Describe ONLY the clothing/outfit visible in this photo in one concise sentence " +
              "(garment types, colors, style) so it can be recreated on someone else. " +
              "Ignore any person's identity, face, or body.",
          },
        ],
      }],
      schema: z.object({ description: z.string() }),
    });
    const singlePrompt = `${FACE_LOCK}\n\nDress this person in this outfit: ${described.description}.`;
    return requestImageEdit(singlePrompt, [{ type: "image", image: myBase64 }]);
  }
}

const styleFitSchema = z.object({
  headline: z.string(),
  description: z.string(),
  why_it_works: z.array(z.string()).min(2).max(4),
});
type StyleFit = z.infer<typeof styleFitSchema>;

function buildDnaSnippet(entries: StyleDnaEntry[]): string {
  if (!entries.length) {
    return "They don't have any Style DNA history yet — infer safe, broadly flattering defaults.";
  }
  const ratings = entries.map((e) => e.rating).filter((r) => r > 0);
  const avg = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : "n/a";
  const recentCategories = [...new Set(entries.slice(-5).map((e) => e.category).filter(Boolean))];
  const strengths = [...new Set(entries.flatMap((e) => e.strengths))].slice(0, 5);
  return (
    `Their Style DNA shows ${entries.length} past outfit analyses, average rating ${avg}/10. ` +
    `Recent style categories: ${recentCategories.join(", ") || "varied"}. ` +
    `Recurring strengths AI has noticed on them: ${strengths.join("; ") || "none logged yet"}.`
  );
}

async function describeStyleFit(
  outfitBase64: string,
  prefs: StylePreferences,
  dna: StyleDnaEntry[],
): Promise<StyleFit> {
  const prefsSnippet = buildPrefsPromptSnippet(prefs);
  const dnaSnippet = buildDnaSnippet(dna);
  return generateObject({
    messages: [{
      role: "user",
      content: [
        { type: "image", image: outfitBase64 },
        {
          type: "text",
          text:
            `The user found this outfit online and is trying it on virtually. Using their style preferences ` +
            `and Style DNA history below, explain how well THIS outfit fits them personally — specific, warm, ` +
            `credible, never generic.\n\n${prefsSnippet}\n\n${dnaSnippet}\n\n` +
            `Respond with:\nheadline — a punchy 4-7 word title capturing the fit.\n` +
            `description — 3-5 sentences, direct and personal, referencing their preferences/DNA patterns where relevant.\n` +
            `why_it_works — 2-4 short, concrete reasons tied to their own tastes or history.`,
        },
      ],
    }],
    schema: styleFitSchema,
  });
}

export default function OutfitFromUrlScreen() {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const { referencePhoto } = useProfile();
  const {
    balance,
    unlimited,
    ensureCreditsForGeneration,
    commitGenerationCredit,
    refundGenerationCredit,
  } = useAiCredits();
  const maybeShowInterstitial = useMaybeShowInterstitial();

  const [url, setUrl] = useState("");
  const [outfitImageUri, setOutfitImageUri] = useState<string | null>(null);
  const [outfitBase64, setOutfitBase64] = useState<string | null>(null);
  const [myBase64, setMyBase64] = useState<string | null>(null);
  const [resultUri, setResultUri] = useState<string | null>(null);
  const [styleFit, setStyleFit] = useState<StyleFit | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);

  const onLookSuccess = ({ resultImg, fit }: { resultImg: string; fit: StyleFit }) => {
    setResultUri(resultImg);
    setStyleFit(fit);
    interstitialAdService.endGeneration();
    commitGenerationCredit();
    void maybeShowInterstitial("ai_image_generation");
  };

  // Single-step pipeline: resolve the link, then generate the look + the
  // personalized style write-up together. Runs as one continuous mutation so
  // the transition animation never has to hand off between separate steps.
  const pipelineMutation = useMutation({
    mutationFn: async (rawUrl: string) => {
      interstitialAdService.beginGeneration();
      const resolved = await resolveOutfitImageUrl(rawUrl);
      setOutfitImageUri(resolved);

      const [outB64, myB64] = await Promise.all([
        uriToDataUrl(resolved),
        uriToDataUrl(referencePhoto!),
      ]);
      setOutfitBase64(outB64);
      setMyBase64(myB64);

      const [prefs, dna] = await Promise.all([loadStylePreferences(), loadStyleDnaHistory()]);
      const resultImg = await generateOutfitOnYouFromBase64(outB64, myB64);
      let fit: StyleFit;
      try {
        fit = await describeStyleFit(outB64, prefs, dna);
      } catch (fitErr) {
        console.warn("[OutfitURL] style fit failed:", fitErr);
        fit = {
          headline: "A look worth trying",
          description:
            "Your try-on is ready above. We couldn't generate a personalized write-up this time — regenerate for another take.",
          why_it_works: [
            "The try-on image shows how this outfit sits on you",
            "Compare colors and silhouette with looks you already love",
          ],
        };
      }
      return { resultImg, fit };
    },
    onSuccess: onLookSuccess,
    onError: () => {
      void refundGenerationCredit();
    },
    onSettled: () => interstitialAdService.endGeneration(),
  });

  // Regenerate reuses the already-resolved outfit + reference photo — no
  // need to re-fetch the link or re-download images.
  const regenerateMutation = useMutation({
    mutationFn: async () => {
      interstitialAdService.beginGeneration();
      const [prefs, dna] = await Promise.all([loadStylePreferences(), loadStyleDnaHistory()]);
      const resultImg = await generateOutfitOnYouFromBase64(outfitBase64!, myBase64!);
      let fit: StyleFit;
      try {
        fit = await describeStyleFit(outfitBase64!, prefs, dna);
      } catch (fitErr) {
        console.warn("[OutfitURL] style fit failed:", fitErr);
        fit = {
          headline: "A look worth trying",
          description:
            "Your try-on is ready above. We couldn't generate a personalized write-up this time — regenerate for another take.",
          why_it_works: [
            "The try-on image shows how this outfit sits on you",
            "Compare colors and silhouette with looks you already love",
          ],
        };
      }
      return { resultImg, fit };
    },
    onSuccess: onLookSuccess,
    onError: () => {
      void refundGenerationCredit();
    },
    onSettled: () => interstitialAdService.endGeneration(),
  });

  const isBusy = pipelineMutation.isPending || regenerateMutation.isPending;

  const handleSubmit = async () => {
    if (!url.trim() || isBusy) return;
    if (!(await ensureCreditsForGeneration())) return;
    setOutfitImageUri(null);
    setOutfitBase64(null);
    setMyBase64(null);
    setResultUri(null);
    setStyleFit(null);
    regenerateMutation.reset();
    pipelineMutation.mutate(url);
  };

  const handleReset = () => {
    setUrl("");
    setOutfitImageUri(null);
    setOutfitBase64(null);
    setMyBase64(null);
    setResultUri(null);
    setStyleFit(null);
    pipelineMutation.reset();
    regenerateMutation.reset();
  };

  if (!referencePhoto) {
    return (
      <SafeAreaView style={s.container} edges={["bottom"]}>
        <ScreenHeader kicker="STUDIO" title="Outfit on You" dense />
        <View style={s.guideWrap}>
          <ReferencePhotoGuide feature="Outfit on You" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      <ScreenHeader
        kicker="STUDIO"
        title="Outfit on You"
        subtitle="Paste a link, see it on you"
        dense
        rightContent={
          resultUri ? (
            <TouchableOpacity style={s.resetBtn} onPress={handleReset} activeOpacity={0.8}>
              <RotateCcw size={15} color={colors.primary} strokeWidth={2} />
            </TouchableOpacity>
          ) : null
        }
      />

      {!unlimited && (
        <View style={s.creditBanner}>
          <Sparkles size={13} color={colors.primary} strokeWidth={2} />
          <Text style={s.creditBannerTxt}>
            {balance} AI credit{balance === 1 ? "" : "s"} left today
          </Text>
          <TouchableOpacity onPress={() => setShowPaywall(true)} hitSlop={8}>
            <Crown size={13} color={colors.primary} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      )}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
          <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {!resultUri ? (
              <>
                <View style={s.urlCard}>
                  <View style={s.urlInputRow}>
                    <Link2 size={16} color={colors.primary} strokeWidth={2} />
                    <TextInput
                      style={s.urlInput}
                      value={url}
                      onChangeText={setUrl}
                      placeholder="Paste an outfit link Pinterest, Instagram, a product page…"
                      placeholderTextColor={colors.textMuted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      returnKeyType="go"
                      editable={!isBusy}
                      onSubmitEditing={handleSubmit}
                    />
                  </View>
                  <TouchableOpacity
                    style={[s.findBtn, (!url.trim() || isBusy) && s.findBtnOff]}
                    onPress={handleSubmit}
                    disabled={!url.trim() || isBusy}
                    activeOpacity={0.85}
                  >
                    <Wand2 size={16} color={colors.bg} strokeWidth={2.2} />
                    <Text style={s.findBtnTxt}>See It On Me</Text>
                  </TouchableOpacity>
                  {pipelineMutation.isError ? (
                    <View style={s.errorRow}>
                      <ImageOff size={13} color={colors.accent} strokeWidth={2} />
                      <Text style={s.errorTxt}>
                        {pipelineMutation.error instanceof Error
                          ? pipelineMutation.error.message
                          : "Something went wrong — check the link and try again."}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={s.howCard}>
                  <Text style={s.howTitle}>HOW IT WORKS</Text>
                  {[
                    { n: "1", t: "Paste any outfit link", d: "From Pinterest, Instagram, a blog, or a store page" },
                    { n: "2", t: "AI reads the photo", d: "Finds the outfit picture, even on regular web pages" },
                    { n: "3", t: "See it on you", d: "Generated using your Profile photo, face untouched" },
                  ].map((step) => (
                    <View key={step.n} style={s.howRow}>
                      <View style={s.howNum}><Text style={s.howNumTxt}>{step.n}</Text></View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.howStep}>{step.t}</Text>
                        <Text style={s.howDesc}>{step.d}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <>
                <AiLookResultCard
                  beforeUri={referencePhoto}
                  afterUri={resultUri}
                  onRegenerate={async () => {
                    if (!(await ensureCreditsForGeneration())) return;
                    regenerateMutation.mutate();
                  }}
                  regenerating={regenerateMutation.isPending}
                />

                {styleFit ? (
                  <View style={s.fitCard}>
                    <View style={s.fitHeaderRow}>
                      <Sparkles size={14} color={colors.primary} strokeWidth={2.2} />
                      <Text style={s.fitHeading}>Why This Works For You</Text>
                    </View>
                    <Text style={s.fitHeadline}>{styleFit.headline}</Text>
                    <Text style={s.fitDescription}>{styleFit.description}</Text>
                    <View style={s.fitBullets}>
                      {styleFit.why_it_works.map((reason, i) => (
                        <View key={i} style={s.fitBulletRow}>
                          <View style={s.fitBulletDot} />
                          <Text style={s.fitBulletTxt}>{reason}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                {regenerateMutation.isError ? (
                  <View style={s.errorRow}>
                    <ImageOff size={13} color={colors.accent} strokeWidth={2} />
                    <Text style={s.errorTxt}>Couldn&apos;t regenerate — please try again.</Text>
                  </View>
                ) : null}

                <View style={s.sourceRow}>
                  <Image source={{ uri: outfitImageUri ?? undefined }} style={s.sourceThumb} resizeMode="cover" />
                  <Text style={s.sourceTxt} numberOfLines={2}>Outfit sourced from your pasted link</Text>
                </View>
                <TouchableOpacity style={s.tryAnotherBtn} onPress={handleReset} activeOpacity={0.85}>
                  <Link2 size={14} color={colors.textSecondary} strokeWidth={2} />
                  <Text style={s.tryAnotherTxt}>Try Another Link</Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>

      <OutfitApplyTransition
        visible={isBusy && !resultUri}
        personUri={referencePhoto}
        outfitUri={outfitImageUri}
      />

      <PremiumPaywallModal
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onSuccess={() => setShowPaywall(false)}
      />
    </SafeAreaView>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  resetBtn: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder,
    alignItems: "center", justifyContent: "center",
  },
  scroll: { padding: 16, paddingBottom: 40, gap: 16 },

  guideWrap: { flex: 1, paddingHorizontal: 16 },

  creditBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 5,
    marginHorizontal: 16,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.primary + "12",
    borderWidth: 1,
    borderColor: colors.primary + "28",
  },
  creditBannerTxt: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600" as const,
    color: colors.textSecondary,
  },

  urlCard: {
    backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder,
    padding: 14, gap: 12,
  },
  urlInputRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: colors.bg, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder,
    paddingHorizontal: 12, paddingVertical: Platform.OS === "ios" ? 12 : 4,
  },
  urlInput: { flex: 1, fontSize: 14, color: colors.textPrimary, paddingVertical: Platform.OS === "android" ? 8 : 0 },
  findBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 13,
  },
  findBtnOff: { opacity: 0.55 },
  findBtnTxt: { fontSize: 14, fontWeight: "800" as const, color: colors.bg },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  errorTxt: { flex: 1, fontSize: 12, color: colors.accent, lineHeight: 16 },

  howCard: {
    backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder,
    padding: 16, gap: 14,
  },
  howTitle: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1.6 },
  howRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  howNum: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary + "18",
    alignItems: "center", justifyContent: "center",
  },
  howNumTxt: { fontSize: 12, fontWeight: "800" as const, color: colors.primary },
  howStep: { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary },
  howDesc: { fontSize: 12, color: colors.textMuted, lineHeight: 17, marginTop: 1 },

  fitCard: {
    backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.primary + "33",
    padding: 16, gap: 10,
  },
  fitHeaderRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  fitHeading: { fontSize: 11, fontWeight: "800" as const, color: colors.primary, letterSpacing: 1.2 },
  fitHeadline: { fontSize: 16, fontWeight: "800" as const, color: colors.textPrimary },
  fitDescription: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
  fitBullets: { gap: 8, marginTop: 2 },
  fitBulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 9 },
  fitBulletDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 7, flexShrink: 0 },
  fitBulletTxt: { flex: 1, fontSize: 12.5, color: colors.textSecondary, lineHeight: 18 },

  sourceRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder,
    padding: 10,
  },
  sourceThumb: { width: 36, height: 36, borderRadius: 8, backgroundColor: colors.surface },
  sourceTxt: { flex: 1, fontSize: 11, color: colors.textMuted },
  tryAnotherBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    borderRadius: 12, paddingVertical: 13, borderWidth: 1, borderColor: colors.cardBorder,
  },
  tryAnotherTxt: { fontSize: 13, fontWeight: "700" as const, color: colors.textSecondary },
});
}