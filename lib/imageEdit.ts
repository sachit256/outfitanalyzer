import { stripRorkWatermark } from "@/lib/rorkWatermark";

const IMAGE_EDIT_URL = "https://toolkit.rork.com/images/edit/";

/**
 * Shared guardrails for every outfit-edit prompt.
 * Locks identity and forces items to be worn on the body,
 * not staged next to the person (bed, floor, furniture).
 */
export const IDENTITY_LOCK_RULES =
  `NON-NEGOTIABLE IDENTITY LOCK:\n` +
  `- The person's face, head, and identity must remain 100% IDENTICAL to the input photo.\n` +
  `- Do NOT alter facial features, face shape, skin tone, complexion, expression, eyes, nose, lips, teeth, ears, facial hair, or age.\n` +
  `- Do NOT beautify, smooth, slim, or retouch the face. Treat everything from the neck up as a locked region.\n` +
  `- Keep the same pose, body proportions, camera angle, and background scene.`;

export const WEAR_RULES =
  `HOW TO APPLY ITEMS (STRICT):\n` +
  `- Every clothing item and accessory must be WORN ON THE PERSON'S BODY, replacing or layering over what they currently wear.\n` +
  `- Shoes go ON their feet. Jackets ON their torso. Jewellery, watches, belts, hats, and glasses ON the correct body part.\n` +
  `- NEVER place items next to the person, on the bed, on furniture, on the floor, in their hands (unless it's a bag), or floating in the scene.\n` +
  `- Do NOT add product-style props, flat-lays, or duplicate items into the background.\n` +
  `- If an item cannot be worn plausibly in this pose, adapt it naturally (e.g. a bag held or slung on the shoulder) — never stage it beside them.`;

type EditImageInput = { type: "image"; image: string };

export async function requestImageEdit(
  prompt: string,
  images: EditImageInput[],
  aspectRatio = "3:4",
): Promise<string> {
  // Send originals to the toolkit — stripping inputs to file:// broke native
  // edits (API expects data URLs) and could return a blank “after” image.
  const res = await fetch(IMAGE_EDIT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, images, aspectRatio }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail || `Image edit failed (${res.status})`);
  }
  const data = await res.json();
  if (!data?.image?.base64Data) throw new Error("Invalid image edit response");
  const rawUri = `data:${data.image.mimeType ?? "image/jpeg"};base64,${data.image.base64Data}`;
  // Strip the watermark Rork adds on the output — keep full frame as data URI.
  try {
    return await stripRorkWatermark(rawUri);
  } catch {
    return rawUri;
  }
}
