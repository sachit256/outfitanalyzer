import { DARK_COLORS } from "./themes";

/** Default marketing / legacy reference palette (dark). */
export const APP_COLORS = DARK_COLORS;

export const APP_BRAND = {
  name: "StyleSense AI",
  tagline: "Your AI-powered personal stylist",
  description:
    "Analyze outfits, try on new looks, build your digital wardrobe, and get confident style recommendations.",
} as const;

export const APP_FEATURES = [
  {
    id: "analysis",
    title: "AI Outfit Analysis",
    body: "Instant ratings, strengths, improvement areas, and practical styling suggestions.",
  },
  {
    id: "wardrobe",
    title: "Digital Wardrobe",
    body: "Scan piles or single pieces and organize your clothes into a cloud wardrobe.",
  },
  {
    id: "hair",
    title: "Hair & Style Try-On",
    body: "Generate realistic before/after looks from your Profile photo in seconds.",
  },
  {
    id: "edits",
    title: "Face-Preserved Edits",
    body: "Apply outfit changes while keeping your face and expression natural.",
  },
] as const;
