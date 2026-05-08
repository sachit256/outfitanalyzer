# StyleSense AI

An AI-powered outfit analyzer and personal stylist app built with React Native (Expo).

## Features
- Upload or take a photo of any outfit
- Get detailed AI style analysis (rating, category, strengths, improvements, color, fit)
- Prompt-based outfit change: type "add green shirt" and AI edits only the outfit (face preserved)
- AI Style Enhancements: generate enhanced looks with accessories and style suggestions
- Shopping links: buy recommended items from ASOS, Zara, H&M, Amazon Fashion, and Google Shopping
- Download and share generated looks

## Project Structure
- `app/index.tsx` — Home screen (upload/capture photo)
- `app/onboarding.tsx` — Multi-step onboarding flow
- `app/results.tsx` — Style analysis + prompt editor + shopping
- `app/_layout.tsx` — Root layout with QueryClient
- `components/MagicalLoader.tsx` — Animated loading overlay
- `components/Accordion.tsx` — Collapsible section component
- `constants/colors.ts` — Dark luxury color palette

## Design Theme
Dark luxury: near-black background (#080808), gold accent (#C9A84C), hot-red secondary (#FF3A5C), clean typography.

## User Preferences
- Production-ready dark luxury UI matching 2025 fashion market trends
- Prompt-based outfit editing that preserves the person's face
- Real retailer shopping links (ASOS, Zara, H&M, Amazon)
