# StyleSense AI

An AI-powered outfit analyzer and personal stylist app built with React Native (Expo). Dark luxury design theme targeting the 2025 fashion market.

## Features

### Login / Sign Up
- Full-screen auth screen with dark luxury theme matching the app
- Toggle between Sign In and Create Account modes
- Email + password fields with show/hide password toggle
- Local auth stored on-device via AsyncStorage (no external backend)
- Auth guard: unauthenticated users are redirected to the auth screen automatically

### Profile Tab
- Gold avatar circle showing your initials (or your uploaded photo)
- Tap avatar to change profile photo (shared with Celebrity try-on)
- Inline name editing with tap-to-edit and Save confirmation
- Member since date
- Stats row: Wardrobe items count, Analyses, Celeb Matches
- Preferences menu: Notifications, Style Preferences, Privacy
- Support menu: Help & FAQ, Rate the App
- Sign Out button

### Analyze Tab
- Upload or take a photo of any outfit
- Get detailed AI style analysis: rating (1–10), category, strengths, areas for improvement, color palette, and fit assessment
- Prompt-based outfit editing: type "add green shirt" and AI reworks only the outfit while preserving the face
- AI Style Enhancements: generate enhanced looks with accessory and style suggestions
- Download and share generated looks
- Shopping links to ASOS, Zara, H&M, Amazon Fashion, and Google Shopping

### Style DNA Tab
- Build and view your personal style profile
- AI-generated style archetype based on your uploaded outfits

### Wardrobe Tab
- Save and organize your outfit photos
- AI tags each item automatically

### Celebrity Match Tab
- Upload any celebrity or influencer outfit photo
- AI identifies every clothing and accessory item with detailed descriptions
- Per-item affordable dupe suggestions with direct links to ASOS, Zara, H&M, Amazon, and Google Shopping
- "Try This Look On You" — side-by-side comparison of the celebrity look vs. your photo
- AI compatibility analysis (score 1–10, verdict, what works, fit advice, colour compatibility, confidence boost)
- Collapsible AI analysis accordion — collapsed by default, expands on tap
- Your profile photo is saved persistently across sessions

## Project Structure

```
app/
  (tabs)/
    _layout.tsx        — 4-tab custom bottom navigation
    analyze.tsx        — Outfit analysis + prompt editor
    dna.tsx            — Style DNA profile
    wardrobe.tsx       — Personal wardrobe
    celebrity.tsx      — Celebrity match + try-on comparison
  index.tsx            — Landing / home screen
  onboarding.tsx       — Multi-step onboarding flow
  results.tsx          — Full analysis results screen
  _layout.tsx          — Root layout with QueryClient provider

components/
  ActionBar.tsx        — Shared header bar component
  BottomNav.tsx        — Standalone bottom nav (used on results screen)
  MagicalLoader.tsx    — Animated full-screen loading overlay
  Accordion.tsx        — Collapsible section component

constants/
  colors.ts            — Dark luxury color palette
```

## Design Theme

Dark luxury: near-black background `#080808`, gold accent `#C9A84C`, hot-red secondary `#FF3A5C`, clean sans-serif typography.

## Technical Notes

- Built with Expo SDK 54, React Native, TypeScript
- AI powered by `@rork-ai/toolkit-sdk` (`generateObject`, `generateText`)
- SDK supports text and structured data generation only — no image generation endpoint
- Image-to-base64 on web uses canvas `toDataURL` (bypasses browser extension fetch interception)
- State management via TanStack Query (`useMutation`)
- Persistent storage via AsyncStorage (user profile photo, wardrobe items)
- Navigation via Expo Router (file-based)

## User Preferences
- Production-ready dark luxury UI matching 2025 fashion market trends
- Real retailer shopping links (ASOS, Zara, H&M, Amazon)
- Images displayed with `contain` mode — no cropping, no stretching, full image always visible
- Analytics sections collapsed by default with animated expand/collapse
