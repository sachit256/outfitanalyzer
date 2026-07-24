export const APP_COLORS = {
  bg: "#080808",
  surface: "#111111",
  card: "#181818",
  cardBorder: "#272727",
  primary: "#C9A84C",
  primaryLight: "#E8CB7A",
  primaryDark: "#A07830",
  accent: "#FF3A5C",
  accentSoft: "#FF3A5C22",
  success: "#3DDC84",
  successSoft: "#3DDC8422",
  warning: "#FF9F0A",
  warningSoft: "#FF9F0A22",
  purple: "#BF5AF2",
  purpleSoft: "#BF5AF222",
  textPrimary: "#F2F2F2",
  textSecondary: "#BDBDBD",
  textMuted: "#9A9A9A",
  white: "#FFFFFF",
  black: "#000000",
  separator: "#1E1E1E",
} as const;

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
    body: "Generate realistic before/after looks from your reference photo in seconds.",
  },
  {
    id: "edits",
    title: "Face-Preserved Edits",
    body: "Apply outfit changes while keeping your face and expression natural.",
  },
] as const;
