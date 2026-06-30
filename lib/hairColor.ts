import { uriToDataUrl } from "@/lib/imageBase64";
import { requestImageEdit } from "@/lib/imageEdit";

export type HairColorFamily = "natural" | "fashion";

export type HairColor = {
  id: string;
  label: string;
  /** Hex used for the swatch UI. */
  swatch: string;
  /** Natural-language description fed into the AI prompt. */
  desc: string;
  family: HairColorFamily;
};

/**
 * Curated color presets. Swatches are approximations of the prompt description —
 * the actual rendered result depends on the user's base hair tone and lighting.
 */
export const HAIR_COLORS: HairColor[] = [
  // Natural
  { id: "jet-black",      label: "Jet Black",       swatch: "#0E0E10", family: "natural", desc: "rich jet black with a soft natural sheen, no blue or grey cast" },
  { id: "dark-brown",     label: "Dark Brown",      swatch: "#3A2218", family: "natural", desc: "deep dark brown with subtle warm espresso undertones" },
  { id: "chestnut",       label: "Chestnut",        swatch: "#6B3A1F", family: "natural", desc: "warm chestnut brown with golden-amber highlights" },
  { id: "caramel",        label: "Caramel",         swatch: "#9B6A3B", family: "natural", desc: "soft caramel brown with sun-kissed honey highlights" },
  { id: "honey-blonde",   label: "Honey Blonde",    swatch: "#C49A57", family: "natural", desc: "warm honey blonde with golden multidimensional tones" },
  { id: "platinum",       label: "Platinum Blonde", swatch: "#E6DBB8", family: "natural", desc: "icy platinum blonde, pale and cool-toned with no brassiness" },
  { id: "ash-blonde",     label: "Ash Blonde",      swatch: "#B6AC8C", family: "natural", desc: "cool ash blonde with neutral beige undertones" },
  { id: "auburn",         label: "Auburn",          swatch: "#7B2E1F", family: "natural", desc: "rich auburn with deep red-brown warmth" },
  { id: "copper",         label: "Copper Red",      swatch: "#B5471B", family: "natural", desc: "vibrant copper red with luminous metallic shine" },
  { id: "salt-pepper",    label: "Salt & Pepper",   swatch: "#7F7B78", family: "natural", desc: "distinguished salt-and-pepper grey blended with dark base, natural variation" },

  // Fashion
  { id: "rose-gold",      label: "Rose Gold",       swatch: "#D49AA0", family: "fashion", desc: "soft rose gold with pink-blonde blend and pearlescent shine" },
  { id: "burgundy",       label: "Burgundy",        swatch: "#5C1B2E", family: "fashion", desc: "deep burgundy wine with rich plum-red depth" },
  { id: "pastel-pink",    label: "Pastel Pink",     swatch: "#F3B4C7", family: "fashion", desc: "soft pastel pink, milky and even from roots to ends" },
  { id: "lavender",       label: "Lavender",        swatch: "#BFA8E0", family: "fashion", desc: "dreamy pastel lavender purple with cool silvery sheen" },
  { id: "icy-blue",       label: "Icy Blue",        swatch: "#A6CCE0", family: "fashion", desc: "icy pale blue with silvery platinum undertones" },
  { id: "silver",         label: "Silver",          swatch: "#C9C9CF", family: "fashion", desc: "metallic silver grey with cool tone and reflective shine" },
  { id: "sunset-ombre",   label: "Sunset Ombre",    swatch: "#E27D3A", family: "fashion", desc: "sunset ombre transitioning from deep red at roots to golden orange tips" },
  { id: "emerald",        label: "Emerald Green",   swatch: "#1E5B4C", family: "fashion", desc: "deep emerald green with glossy jewel-tone richness" },
];

export const HAIR_COLOR_FAMILY_KEY = "hair_color_family";

/** Copy shown on the studio hero loader while a shade is generating. */
export const HAIR_COLOR_LOADER = {
  label: "COLORING HAIR",
  steps: [
    "Reading undertones",
    "Blending the shade",
    "Adding dimension",
    "Almost ready",
  ],
} as const;

export function colorsForFamily(family: HairColorFamily): HairColor[] {
  return HAIR_COLORS.filter((c) => c.family === family);
}

export function hairColorCacheKey(family: HairColorFamily, colorId: string): string {
  return `${family}:${colorId}`;
}

export type HairColorResultCache = Record<string, string>;

export function getCachedHairColor(
  cache: HairColorResultCache,
  family: HairColorFamily,
  colorId: string,
): string | undefined {
  return cache[hairColorCacheKey(family, colorId)];
}

/**
 * Builds the AI prompt for a hair COLOR change.
 *
 * Identity, expression, and existing hairstyle / haircut are all locked —
 * only the pigmentation of the hair is allowed to change.
 */
export function buildHairColorPrompt(colorDesc: string): string {
  return (
    `STRICT IDENTITY LOCK — DO NOT EDIT THE FACE.\n\n` +
    `The attached photo is a portrait of one specific real person. The output must be unmistakably the same individual — only the hair COLOR changes. The hairstyle, hair length, cut, parting, volume, curl pattern, and styling stay exactly the same.\n\n` +
    `THE ONLY ALLOWED EDIT:\n` +
    `Recolor the hair to: ${colorDesc}.\n` +
    `Render it as a photorealistic, salon-quality dye job with natural strand variation, root-to-tip gradient consistency, realistic shine, and lighting that matches the original photo. Eyebrows and facial hair stay in their original color unless they are clearly hair.\n\n` +
    `LOCKED (do not change): face shape, skin tone, eyes, eyebrows, nose, lips, teeth, expression, ears, neck, clothing, jewelry, background, lighting, camera angle, hairstyle, haircut, hair length, volume, and curl pattern.\n` +
    `If the requested color conflicts with face preservation in any way: ALWAYS preserve the face and expression first.\n\n` +
    `OUTPUT: Same person, same hairstyle, new hair color only.`
  );
}

export async function generateHairColor(
  photoUri: string,
  colorDesc: string,
): Promise<string> {
  const base64 = await uriToDataUrl(photoUri);
  const prompt = buildHairColorPrompt(colorDesc);
  return requestImageEdit(prompt, [
    { type: "image", image: base64 },
    { type: "image", image: base64 },
  ]);
}
