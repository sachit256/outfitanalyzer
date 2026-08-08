import { generateObject } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import { IDENTITY_LOCK_RULES, WEAR_RULES, requestImageEdit } from "@/lib/imageEdit";

export const shopItemSchema = z.object({
  name: z.string(),
  description: z.string(),
  color: z.string(),
  price_range: z.string(),
  search_query: z.string(),
  dupe_tip: z.string(),
});

export const sourceQualitySchema = z.object({
  usable: z.boolean(),
  reason: z.string(),
  pose: z.enum(["front", "three_quarter", "side", "unclear"]),
  visibility_score: z.number().min(1).max(10),
  occlusion_risk: z.enum(["low", "medium", "high"]),
});

export const scanLookSchema = z.object({
  look_name: z.string(),
  vibe: z.string(),
  silhouette_summary: z.string(),
  quality: sourceQualitySchema,
  items: z.array(shopItemSchema).min(2).max(6),
  exactness_watchouts: z.array(z.string()).max(3),
});

export const scanTryOnFeedbackSchema = z.object({
  match_label: z.enum(["Exact Match Likely", "Close Match", "Inspired Match"]),
  match_score: z.number().min(1).max(10),
  verdict: z.string(),
  what_matched: z.array(z.string()).max(2),
  what_may_differ: z.array(z.string()).max(2),
});

export type ShopItem = z.infer<typeof shopItemSchema>;
export type SourceQuality = z.infer<typeof sourceQualitySchema>;
export type ScanLook = z.infer<typeof scanLookSchema>;
export type ScanTryOnFeedback = z.infer<typeof scanTryOnFeedbackSchema>;

function fallbackConfidence(look: ScanLook, usedFallback: boolean): ScanTryOnFeedback {
  const base =
    look.quality.visibility_score -
    (look.quality.occlusion_risk === "high" ? 3 : look.quality.occlusion_risk === "medium" ? 1 : 0) -
    (usedFallback ? 2 : 0);
  const score = Math.max(4, Math.min(9, base));
  const match_label =
    score >= 8 ? "Exact Match Likely" : score >= 6 ? "Close Match" : "Inspired Match";
  return {
    match_label,
    match_score: score,
    verdict:
      match_label === "Exact Match Likely"
        ? "The source image is clear enough for a faithful transfer."
        : match_label === "Close Match"
          ? "Most of the look should transfer well, with some detail drift possible."
          : "Use this as inspiration — some garment details may shift in generation.",
    what_matched: [
      `Source visibility ${look.quality.visibility_score}/10`,
      look.silhouette_summary,
    ].slice(0, 2),
    what_may_differ: look.exactness_watchouts.slice(0, 2),
  };
}

export function shouldShowShopping(look: ScanLook): boolean {
  return (
    look.quality.usable &&
    look.quality.visibility_score >= 6 &&
    look.quality.occlusion_risk !== "high"
  );
}

export async function analyzeScanLook(referenceBase64: string): Promise<ScanLook> {
  return generateObject({
    messages: [{
      role: "user",
      content: [
        { type: "image", image: referenceBase64 },
        {
          type: "text",
          text:
            "This image is a look the user wants to recreate on themselves. Analyze ONLY the visible outfit in the image.\n\n" +
            "Return JSON with:\n" +
            "1) look_name — 2-4 words\n" +
            "2) vibe — 2-4 words\n" +
            "3) silhouette_summary — one short sentence describing the visible silhouette and body coverage\n" +
            "4) quality:\n" +
            "   - usable: true only if the outfit is visible enough for a good try-on\n" +
            "   - reason: short explanation\n" +
            "   - pose: front, three_quarter, side, or unclear\n" +
            "   - visibility_score: 1-10\n" +
            "   - occlusion_risk: low, medium, high\n" +
            "5) items — 2-6 visible outfit pieces or accessories. For EACH item include:\n" +
            "   - name\n" +
            "   - description (must mention cut, fabric feel, length/coverage, key detail)\n" +
            "   - color\n" +
            "   - price_range in Indian tiers: Budget: ₹500–₹1,500 / Mid: ₹1,500–₹4,000 / Premium: ₹4,000–₹10,000 / Designer: ₹10,000+\n" +
            "   - search_query — 4-7 lowercase words, specific to the visible silhouette\n" +
            "   - dupe_tip — one short shopping hint\n" +
            "6) exactness_watchouts — 1-3 short notes about what may be hard to transfer exactly (for example sheer fabric, hidden hem, heavy embroidery).\n\n" +
            "Rules:\n" +
            "- Be literal to the image.\n" +
            "- If the top covers the midriff/stomach, NEVER call it a crop top or choli.\n" +
            "- State length/coverage accurately.\n" +
            "- Reject poor inputs with usable=false if the outfit is too cropped, blurry, or occluded.",
        },
      ],
    }],
    schema: scanLookSchema,
  });
}

export async function generateScanLookTryOn(
  look: ScanLook,
  referenceBase64: string,
  myBase64: string,
): Promise<{ imageUri: string; usedFallback: boolean }> {
  const dualPrompt =
    `${IDENTITY_LOCK_RULES}\n\n${WEAR_RULES}\n\n` +
    `VIRTUAL TRY-ON / GARMENT TRANSFER — two reference images.\n` +
    `IMAGE 1 is the source look to copy. Ignore the person's identity and focus ONLY on outfit pieces, drape, layering, and accessories.\n` +
    `IMAGE 2 is the wearer. Keep their face, hair, body proportions, pose, and background unchanged.\n\n` +
    `TRANSFER RULES (strict):\n` +
    `- Recreate IMAGE 1's visible outfit on IMAGE 2 as faithfully as possible.\n` +
    `- Preserve silhouette, hem length, body coverage, neckline, sleeve/strap shape, layering, and accessory placement.\n` +
    `- Never shorten tops, expose more skin, or simplify the look into a trendier version.\n` +
    `- If the source top covers the midriff, the output top must also cover the midriff.\n` +
    `- Match colors, fabric sheen, drape, and embroidery detail as closely as possible.\n` +
    `- Do not invent extra garments or omit major visible layers.\n\n` +
    `Visible outfit summary: ${look.silhouette_summary}\n` +
    `Visible garment checklist: ${look.items.map((it) => `${it.name} (${it.color}) ${it.description}`).join("; ")}\n` +
    `Watch out for: ${look.exactness_watchouts.join("; ") || "none"}.`;

  try {
    const imageUri = await requestImageEdit(dualPrompt, [
      { type: "image", image: referenceBase64 },
      { type: "image", image: myBase64 },
    ]);
    return { imageUri, usedFallback: false };
  } catch {
    const singlePrompt =
      `${IDENTITY_LOCK_RULES}\n\n${WEAR_RULES}\n\n` +
      `Dress this person in this exact scanned look:\n` +
      `${look.items.map((it) => `${it.name} (${it.color}): ${it.description}`).join("; ")}.\n` +
      `Preserve the visible silhouette and body coverage exactly: ${look.silhouette_summary}.\n` +
      `Do not reinterpret or simplify.`;
    const imageUri = await requestImageEdit(singlePrompt, [{ type: "image", image: myBase64 }]);
    return { imageUri, usedFallback: true };
  }
}

export async function analyzeScanLookTryOnResult(
  look: ScanLook,
  referenceBase64: string,
  resultBase64: string,
  usedFallback: boolean,
): Promise<ScanTryOnFeedback> {
  try {
    return await generateObject({
      messages: [{
        role: "user",
        content: [
          { type: "image", image: referenceBase64 },
          { type: "image", image: resultBase64 },
          {
            type: "text",
            text:
              "TWO images are shown. FIRST = source outfit reference. SECOND = AI try-on result on the user.\n" +
              "Evaluate how faithfully the SECOND image matches the FIRST outfit visually.\n" +
              "Be strict about silhouette, coverage, layering, neckline, drape, and visible detail.\n" +
              `Generation mode: ${usedFallback ? "description_fallback" : "dual_image_transfer"}.\n` +
              `Source quality: visibility ${look.quality.visibility_score}/10, occlusion ${look.quality.occlusion_risk}.\n` +
              "Return JSON with:\n" +
              "- match_label: Exact Match Likely | Close Match | Inspired Match\n" +
              "- match_score: 1-10\n" +
              "- verdict: one short sentence\n" +
              "- what_matched: exactly 2 short bullets\n" +
              "- what_may_differ: exactly 2 short bullets\n" +
              "Keep every field concise and mobile-friendly.",
          },
        ],
      }],
      schema: scanTryOnFeedbackSchema,
    });
  } catch {
    return fallbackConfidence(look, usedFallback);
  }
}
