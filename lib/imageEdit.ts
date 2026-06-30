import { stripRorkWatermark } from "@/lib/rorkWatermark";

const IMAGE_EDIT_URL = "https://toolkit.rork.com/images/edit/";

type EditImageInput = { type: "image"; image: string };

export async function requestImageEdit(
  prompt: string,
  images: EditImageInput[],
  aspectRatio = "3:4",
): Promise<string> {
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
  return stripRorkWatermark(rawUri);
}
