import { uriToDataUrl } from "@/lib/imageBase64";
import { requestImageEdit } from "@/lib/imageEdit";

export type HairGender = "female" | "male";

export type HairStyle = { id: string; label: string; desc: string };

export const FEMALE_STYLES: HairStyle[] = [
  { id: "lob", label: "Lob", desc: "a collarbone-length lob (long bob) with soft ends and face-framing layers" },
  { id: "bob", label: "Bob Cut", desc: "a sleek chin-length bob cut with clean blunt ends" },
  { id: "waves", label: "Beach Waves", desc: "loose natural beach waves with tousled sun-kissed texture" },
  { id: "natural-curls", label: "Curly Natural", desc: "voluminous natural curls with a defined curl pattern and frizz-free finish" },
  { id: "straight", label: "Sleek Straight", desc: "pin-straight glossy smooth hair falling perfectly sleek" },
  { id: "pixie", label: "Pixie Cut", desc: "a chic feminine pixie cut with textured top layers and soft sides" },
  { id: "layers", label: "Long Layers", desc: "long hair with soft cascading layers, feathered ends and volume at the crown" },
  { id: "braids", label: "Box Braids", desc: "neat protective box braids styled down past the shoulders" },
  { id: "bun", label: "High Bun", desc: "an elegant sleek high bun with smooth pulled-back hair and baby hairs" },
  { id: "bangs", label: "Curtain Bangs", desc: "trendy curtain bangs parted softly in the middle, framing the face" },
  { id: "updo", label: "Elegant Updo", desc: "a sophisticated updo with loose romantic curls and face-framing tendrils" },
  { id: "shag", label: "Shag Cut", desc: "a textured shag with choppy layers, curtain bangs and effortless lived-in look" },
];

export const MALE_STYLES: HairStyle[] = [
  { id: "crew", label: "Crew Cut", desc: "a clean short crew cut with tapered sides and a neat finish" },
  { id: "buzz", label: "Buzz Cut", desc: "a uniform close-cropped buzz cut all over the head" },
  { id: "undercut", label: "Undercut", desc: "a sharp undercut with closely shaved sides and longer textured hair on top" },
  { id: "pompadour", label: "Pompadour", desc: "a classic men's pompadour swept back with volume at the front and tapered sides" },
  { id: "fade", label: "Skin Fade", desc: "a high skin fade with short textured hair on top blending seamlessly" },
  { id: "sidepart", label: "Side Part", desc: "a clean side part with combed hair, classic and polished" },
  { id: "slicked", label: "Slicked Back", desc: "slicked-back hair combed away from the face with a natural sheen" },
  { id: "quiff", label: "Textured Quiff", desc: "a textured quiff with lifted volume at the front and tapered sides" },
  { id: "crop", label: "French Crop", desc: "a neat French crop with a short textured fringe across the forehead" },
  { id: "manbun", label: "Man Bun", desc: "a tidy half-up man bun with loose sides and natural texture" },
  { id: "curly-top", label: "Curly Top", desc: "natural curls on top with close-cropped sides for a modern look" },
  { id: "ivy", label: "Ivy League", desc: "an Ivy League cut, slightly longer than a crew cut, neatly combed to the side" },
];

export const HAIR_GENDER_KEY = "hair_tryon_gender";

export function stylesForGender(gender: HairGender): HairStyle[] {
  return gender === "female" ? FEMALE_STYLES : MALE_STYLES;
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
