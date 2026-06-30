import { uriToDataUrl } from "@/lib/imageBase64";
import { requestImageEdit } from "@/lib/imageEdit";

export type HairGender = "female" | "male";

export type HairStyle = { id: string; label: string; desc: string; tagline?: string };

export const FEMALE_STYLES: HairStyle[] = [
  { id: "lob", label: "Lob", tagline: "Soft collarbone-length bob", desc: "a collarbone-length lob (long bob) with soft ends and face-framing layers" },
  { id: "bob", label: "Bob Cut", tagline: "Chic chin-length classic", desc: "a sleek chin-length bob cut with clean blunt ends" },
  { id: "waves", label: "Beach Waves", tagline: "Effortless sun-kissed texture", desc: "loose natural beach waves with tousled sun-kissed texture" },
  { id: "natural-curls", label: "Curly Natural", tagline: "Defined volume & curls", desc: "voluminous natural curls with a defined curl pattern and frizz-free finish" },
  { id: "straight", label: "Sleek Straight", tagline: "Glossy pin-straight finish", desc: "pin-straight glossy smooth hair falling perfectly sleek" },
  { id: "pixie", label: "Pixie Cut", tagline: "Short textured crop", desc: "a chic feminine pixie cut with textured top layers and soft sides" },
  { id: "layers", label: "Long Layers", tagline: "Feathered volume", desc: "long hair with soft cascading layers, feathered ends and volume at the crown" },
  { id: "braids", label: "Box Braids", tagline: "Protective braided look", desc: "neat protective box braids styled down past the shoulders" },
  { id: "bun", label: "High Bun", tagline: "Polished updo", desc: "an elegant sleek high bun with smooth pulled-back hair and baby hairs" },
  { id: "bangs", label: "Curtain Bangs", tagline: "Face-framing fringe", desc: "trendy curtain bangs parted softly in the middle, framing the face" },
  { id: "updo", label: "Elegant Updo", tagline: "Romantic evening style", desc: "a sophisticated updo with loose romantic curls and face-framing tendrils" },
  { id: "shag", label: "Shag Cut", tagline: "Lived-in texture", desc: "a textured shag with choppy layers, curtain bangs and effortless lived-in look" },
  { id: "butterfly", label: "Butterfly Cut", tagline: "Face-framing layers", desc: "a chic butterfly cut with face-framing layers and voluminous ends" },
  { id: "wolf", label: "Wolf Cut", tagline: "Edgy layered shag", desc: "a wolf cut with choppy layers, curtain fringe and edgy volume" },
];

export const MALE_STYLES: HairStyle[] = [
  { id: "crew", label: "Crew Cut", tagline: "Clean & neat", desc: "a clean short crew cut with tapered sides and a neat finish" },
  { id: "buzz", label: "Buzz Cut", tagline: "Ultra-low maintenance", desc: "a uniform close-cropped buzz cut all over the head" },
  { id: "undercut", label: "Undercut", tagline: "Sharp contrast", desc: "a sharp undercut with closely shaved sides and longer textured hair on top" },
  { id: "pompadour", label: "Pompadour", tagline: "Classic volume front", desc: "a classic men's pompadour swept back with volume at the front and tapered sides" },
  { id: "fade", label: "Skin Fade", tagline: "Modern barber fade", desc: "a high skin fade with short textured hair on top blending seamlessly" },
  { id: "sidepart", label: "Side Part", tagline: "Timeless polished", desc: "a clean side part with combed hair, classic and polished" },
  { id: "slicked", label: "Slicked Back", tagline: "Sleek & sharp", desc: "slicked-back hair combed away from the face with a natural sheen" },
  { id: "quiff", label: "Textured Quiff", tagline: "Lifted front volume", desc: "a textured quiff with lifted volume at the front and tapered sides" },
  { id: "crop", label: "French Crop", tagline: "Short textured fringe", desc: "a neat French crop with a short textured fringe across the forehead" },
  { id: "manbun", label: "Man Bun", tagline: "Casual tied-back", desc: "a tidy half-up man bun with loose sides and natural texture" },
  { id: "curly-top", label: "Curly Top", tagline: "Curls on top", desc: "natural curls on top with close-cropped sides for a modern look" },
  { id: "ivy", label: "Ivy League", tagline: "Preppy classic", desc: "an Ivy League cut, slightly longer than a crew cut, neatly combed to the side" },
  { id: "messy", label: "Messy Style", tagline: "Relaxed texture", desc: "a messy textured style with natural movement and effortless volume" },
  { id: "mohawk", label: "Mohawk", tagline: "Bold center strip", desc: "a modern mohawk with shaved sides and textured length through the center" },
  { id: "mod", label: "Mod Cut", tagline: "Retro sharp lines", desc: "a mod cut with precise lines, short sides and forward-swept top" },
  { id: "spike", label: "Spike Cut", tagline: "Spiked texture", desc: "a spiked cut with short sides and textured spikes on top" },
  { id: "italian", label: "Italian Cut", tagline: "Thick textured top", desc: "an Italian cut with thick textured hair on top and tapered sides" },
  { id: "mullet", label: "Modern Mullet", tagline: "Short front, longer back", desc: "a modern mullet with textured top, faded sides and subtle length at the back" },
];

export const HAIR_GENDER_KEY = "hair_tryon_gender";

/** Copy shown on the studio hero loader while a cut is generating. */
export const HAIR_TRYON_LOADER = {
  label: "STYLING HAIR",
  steps: [
    "Mapping face shape",
    "Styling the cut",
    "Refining texture",
    "Almost ready",
  ],
} as const;

export function stylesForGender(gender: HairGender): HairStyle[] {
  return gender === "female" ? FEMALE_STYLES : MALE_STYLES;
}

export function hairTryOnCacheKey(gender: HairGender, styleId: string): string {
  return `${gender}:${styleId}`;
}

export type HairTryOnResultCache = Record<string, string>;

export function getCachedHairResult(
  cache: HairTryOnResultCache,
  gender: HairGender,
  styleId: string,
): string | undefined {
  return cache[hairTryOnCacheKey(gender, styleId)];
}

export function buildHairTryOnPrompt(styleDesc: string, gender: HairGender): string {
  const styleTone = gender === "female" ? "feminine" : "masculine";
  return (
    `STRICT IDENTITY LOCK — THE FACE IS NOT TO BE EDITED.\n\n` +
    `The attached photo is a portrait of one specific real person. The output must be unmistakably the same individual — only the hair changes.\n\n` +
    `THE ONLY ALLOWED EDIT:\n` +
    `Restyle the hair to: ${styleDesc}.\n` +
    `Render it as a ${styleTone}, photorealistic hairstyle.\n\n` +
    `LOCKED (do not change): face shape, skin tone, eyes, nose, lips, expression, ears, neck, clothing, background, lighting.\n` +
    `If hairstyle conflicts with face preservation: ALWAYS preserve the face.\n\n` +
    `OUTPUT: Same person, new hair only.`
  );
}

export async function generateHairTryOn(
  photoUri: string,
  styleDesc: string,
  gender: HairGender,
): Promise<string> {
  const base64 = await uriToDataUrl(photoUri);
  const prompt = buildHairTryOnPrompt(styleDesc, gender);
  return requestImageEdit(prompt, [
    { type: "image", image: base64 },
    { type: "image", image: base64 },
  ]);
}
