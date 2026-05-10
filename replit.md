# StyleSense AI

An AI-powered outfit analyzer and personal stylist app built with React Native (Expo). Dark luxury design theme targeting the 2025 fashion market.

## Features

### Login / Sign Up
- Full-screen auth screen with dark luxury theme matching the app
- Toggle between Sign In and Create Account modes
- Email + password fields with show/hide password toggle
- Authentication backed by Supabase (email + password)
- Auth guard: unauthenticated users are redirected to the auth screen automatically
- Session persisted across app restarts via Supabase `onAuthStateChange`

### Profile Tab
- Gold avatar circle showing your initials (or your uploaded photo)
- Tap avatar to change profile photo — saved encrypted to Supabase Storage
- Profile photo shared with the Celebrity Try-On tab
- Inline name editing with tap-to-edit and Save confirmation
- Member since date
- Stats row: Wardrobe items count, Analyses, Celeb Matches
- Style progress chart (monthly view toggle)
- Preferences menu: Notifications, Style Preferences, Privacy
- Support menu: Help & FAQ, Rate the App
- Sign Out button

### Hair Try-On (inside Profile Tab)
- Requires a profile photo to be set
- Gender toggle (Female / Male) — switches the style presets accordingly and persists choice across sessions
- Female presets (12): Lob, Bob Cut, Beach Waves, Curly Natural, Sleek Straight, Pixie Cut, Long Layers, Box Braids, High Bun, Curtain Bangs, Elegant Updo, Shag Cut
- Male presets (12): Crew Cut, Buzz Cut, Undercut, Pompadour, Skin Fade, Side Part, Slicked Back, Textured Quiff, French Crop, Man Bun, Curly Top, Ivy League
- Custom text input for any style not in the presets
- AI applies the selected hairstyle to your photo while preserving face, skin tone, and background
- Before / After side-by-side comparison with a "Try another style" reset button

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
- Profile photo saved persistently across sessions via Supabase Storage

## Project Structure

```
app/
  (tabs)/
    _layout.tsx        — 4-tab custom bottom navigation
    analyze.tsx        — Outfit analysis + prompt editor
    dna.tsx            — Style DNA profile
    wardrobe.tsx       — Personal wardrobe
    celebrity.tsx      — Celebrity match + try-on comparison
    profile.tsx        — Profile, stats, hair try-on
  auth.tsx             — Supabase login / sign-up screen
  index.tsx            — Landing / home screen
  onboarding.tsx       — Multi-step onboarding flow
  results.tsx          — Full analysis results screen
  _layout.tsx          — Root layout with auth guard + QueryClient provider

components/
  ActionBar.tsx        — Shared header bar component
  BottomNav.tsx        — Standalone bottom nav (used on results screen)
  MagicalLoader.tsx    — Animated full-screen loading overlay
  Accordion.tsx        — Collapsible section component
  StyleProgressChart.tsx — Monthly style score chart

constants/
  colors.ts            — Dark luxury color palette

supabase/
  client.ts            — Supabase client initialisation
  photoStorage.ts      — AES-256 encrypted profile photo upload / download
  index.ts             — Barrel export (supabase, saveProfilePhoto, loadProfilePhoto, deleteProfilePhoto)
  config.toml          — Supabase CLI project config
  seed.sql             — Seed data placeholder
  migrations/
    20260510120000_storage_rls_policies.sql — RLS policies for profile-photos bucket
```

## Design Theme

Dark luxury: near-black background `#080808`, gold accent `#C9A84C`, hot-red secondary `#FF3A5C`, clean sans-serif typography.

## Technical Notes

- Built with Expo SDK 54, React Native, TypeScript
- AI powered by `@rork-ai/toolkit-sdk` (`generateObject`, `generateText`) and the Rork image-edit endpoint (`https://toolkit.rork.com/images/edit/`)
- Image-to-base64 on web uses canvas `toDataURL` (bypasses browser extension fetch interception)
- State management via TanStack Query (`useMutation`)
- Auth and cloud storage via Supabase (email/password auth, private Storage bucket)
- Profile photo encrypted client-side with AES-256 (crypto-js) before upload; key derived from `SHA256(userId + APP_SALT)`
- Local persistence via AsyncStorage (wardrobe items, style DNA history, hair gender preference)
- Navigation via Expo Router (file-based)
- All Supabase code lives under `supabase/` following official Supabase CLI conventions; app imports use the single barrel `@/supabase`

## Environment Variables

| Variable | Description |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous (public) key |
| `EXPO_PUBLIC_APP_SALT` | Salt used for client-side photo encryption key derivation |

## User Preferences
- Production-ready dark luxury UI matching 2025 fashion market trends
- Real retailer shopping links (ASOS, Zara, H&M, Amazon)
- Images displayed with `contain` mode — no cropping, no stretching, full image always visible
- Analytics sections collapsed by default with animated expand/collapse
