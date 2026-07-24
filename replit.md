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
- Tap avatar to change profile photo — AES-256 encrypted and saved to Supabase Storage (`profile-photos` bucket)
- Profile photo shared with the Celebrity Try-On tab
- Inline name editing with tap-to-edit and Save confirmation
- Member since date
- Stats row: Wardrobe items count, Analyses, Celeb Matches
- Style progress chart (monthly view toggle)
- Preferences menu: Notifications, Style Preferences, Privacy
- Support menu: Help & FAQ, Rate the App
- Sign Out button

### Skin Analysis & Consultation (Premium)
- Upload a clear front-facing portrait photo
- AI dermatologist-grade analysis generating a full visual consultation sheet:
  - **Facial Map**: annotated photo with colour-coded zone dots (Forehead, Under-Eye, Cheeks, Nose/T-Zone, Chin/Jawline) and per-zone observations
  - **At a Glance**: Skin Type, Overall Condition, Undertone, Hydration %, Barrier Health %
  - **Concerns**: up to 5 concern badges with icons (Texture, Redness, Dehydration, Fine Lines, Pores, etc.)
  - **Skin Metrics**: colour-coded sliders for Texture, Pores, and Sensitivity (1–10)
  - **Current vs Target Balance**: side-by-side photo thumbnails with current issues and target goals
  - **Personalised Routine**: AM (5 steps) and PM (4 steps) scrollable product sequences with step-type badges (CLEANSE, HYDRATE, BALANCE, BARRIER SUPPORT, PROTECT, RENEW, SOOTHE)
  - **Avoid / Caution**: 4 ingredients or habits to avoid for the detected skin type
  - **Expert Notes**: 4 professional skincare tips
- Premium-gated with paywall; accessible via Premium hub → `app/skin-analysis.tsx`

### Hair Try-On (inside Profile Tab)
- Requires a profile photo to be set
- Gender toggle (Female / Male) — switches the style presets accordingly and persists choice across sessions via AsyncStorage
- Female presets (12): Lob, Bob Cut, Beach Waves, Curly Natural, Sleek Straight, Pixie Cut, Long Layers, Box Braids, High Bun, Curtain Bangs, Elegant Updo, Shag Cut
- Male presets (12): Crew Cut, Buzz Cut, Undercut, Pompadour, Skin Fade, Side Part, Slicked Back, Textured Quiff, French Crop, Man Bun, Curly Top, Ivy League
- Custom text input for any style not in the presets
- AI applies the selected hairstyle to your photo while preserving face, skin tone, and background
- Before / After side-by-side comparison with a "Try another style" reset button

### Style Preferences (inside Profile Tab)
- Full-screen modal with 5 preference sections:
  - **Style Vibes** (multi-select): Casual, Streetwear, Formal, Bohemian, Minimalist, Classic Elegance, Dark Academia, Sporty, Y2K/Retro, Maximalist
  - **Favourite Colours** (multi-select with colour dots): Black, White, Navy, Beige, Grey, Brown, Red, Pink, Green, Blue, Purple, Gold
  - **Occasions** (multi-select): Everyday, Work/Office, Date Night, Weekend, Formal Events, Gym/Active
  - **Budget** (single-select): Budget-Friendly, Mid-Range, High-End, Luxury
  - **Fit Preference** (single-select): Fitted, Relaxed/Oversized, Tailored, Flowy, Streetwear/Baggy
- Preferences persisted via AsyncStorage (`style_preferences_v1`)
- Injected into every AI prompt in the Analyze tab and Celebrity Try-On tab
- Displayed as a "Your Preferences" card in the Style DNA tab

### Analyze Tab
- Upload or take a photo of any outfit
- Get detailed AI style analysis: rating (1–10), category, strengths, areas for improvement, color palette, and fit assessment
- Analysis is personalised using saved Style Preferences
- Prompt-based outfit editing: type "add green shirt" and AI reworks only the outfit while preserving the face
- AI Style Enhancements: generate enhanced looks with accessory and style suggestions
- Download and share generated looks
- Shopping links to ASOS, Zara, H&M, Amazon Fashion, and Google Shopping

### Style DNA Tab
- Build and view your personal style profile
- AI-generated style archetype based on your uploaded outfits
- "Your Preferences" card shows all saved style preferences at a glance

### Wardrobe Tab
- Camera or gallery picker — no forced crop, so full pile/rack photos are supported
- AI detects up to 8 individual clothing items from a single photo (piled, folded, or layered)
- Multi-item selection sheet: when multiple items are found, a bottom sheet lists every detected piece with name, category badge, colour, style, and AI description — user picks which to save
- Single-item scans add directly with no extra step
- Images are uploaded to Supabase Storage (`wardrobe-images` private bucket) in the background after the item is instantly shown from base64
- All items from the same scan share one uploaded image (uploaded once, not once per item)
- Signed URLs (1-year expiry) are refreshed on every tab focus — no stale image links
- Cloud sync indicator: green cloud icon on tiles and "Cloud / Local only" badge in item detail
- Action bar shows live sync status ("Syncing X items to cloud…")
- Tap any tile to open a full item detail sheet: large image, category, colour, style, AI description, date added, cloud status
- Delete with confirmation; cloud file removed only when the last item sharing that image is deleted
- Items organised in a 2-column grid; filterable by All / Tops / Bottoms / Dresses / Outerwear / Shoes / Accessories
- Graceful fallback: if upload fails (offline / no session), item stays in AsyncStorage with base64 — no crash

### Notifications
- Red badge on the Profile tab icon in the bottom nav whenever there are new notifications
- Bell icon in the Profile screen ActionBar (also shows badge count) — taps open the notifications screen
- Notifications screen: full-screen dark luxury list with type icons, timestamps, "Today / Earlier" grouping, pull-to-refresh, and "Mark all read" button
- Two notification scopes: **personal** (`user_id = <user's UUID>`) and **broadcast** (`user_id IS NULL` — visible to all authenticated users)
- Admin pushes notifications from Supabase Dashboard or via service-role API; no user INSERT policy
- Real-time delivery via Supabase Realtime (INSERT + UPDATE events on the `notifications` table); new notifications appear instantly without a refresh
- Badge count tracks new notifications since last time user opened the screen (`notif_last_seen_v1` AsyncStorage key); clears automatically 1.5 s after the screen mounts
- Personal notifications (`is_read`) are also updated in the DB when marked read
- Notification types: `system`, `style_tip`, `promo`, `ai_update`, `feature` — each with its own icon and colour

### Celebrity Match Tab
- Upload any celebrity or influencer outfit photo
- AI identifies every clothing and accessory item with detailed descriptions
- Per-item affordable dupe suggestions with direct links to ASOS, Zara, H&M, Amazon, and Google Shopping
- "Try This Look On You" — side-by-side comparison of the celebrity look vs. your photo
- AI compatibility analysis personalised with Style Preferences (score 1–10, verdict, what works, fit advice, colour compatibility, confidence boost)
- Collapsible AI analysis accordion — collapsed by default, expands on tap
- Profile photo saved persistently across sessions via Supabase Storage

## Notifications Architecture

| Layer | Detail |
|---|---|
| Context | `context/NotificationsContext.tsx` — `NotificationsProvider` wraps the entire app; exposes `notifications`, `unreadCount`, `lastSeenAt`, `refresh`, `markAllSeen`, `markRead` |
| Screen | `app/notifications.tsx` — stack screen (slides in from right); back button returns to Profile |
| Badge | Bottom nav Profile tab (`app/(tabs)/_layout.tsx`) — red circle with count when `unreadCount > 0` |
| Bell icon | Profile ActionBar right content — gold when unread, muted when none |
| Realtime | `supabase.channel("notifications-live")` — listens for INSERT (personal + broadcast) and UPDATE events |
| Storage | `notif_last_seen_v1` AsyncStorage key — ISO timestamp; used to compute `unreadCount` |

## Supabase Architecture

### Authentication
- Email + password via Supabase Auth
- Session persisted to AsyncStorage on native, localStorage on web
- Auth state change listener in root layout drives the auth guard

### Storage Buckets

| Bucket | Access | Used for |
|---|---|---|
| `profile-photos` | Private (RLS) | Profile photo — JPEG, max 5 MB, owner-only |
| `wardrobe-images` | Private (RLS) | Wardrobe item photos — JPEG/PNG/WebP, max 10 MB |

#### Profile Photos (`profile-photos`)
- Path: `{userId}/profile.jpg`
- Content: raw JPEG blob (access controlled by Supabase RLS)
- Max file size: 5 MB (`image/jpeg`, `image/png`, `image/webp`)
- Storage path pinned in Supabase `user_metadata.profile_photo_path` — enables cross-device recovery on fresh login
- Two-phase load: AsyncStorage local cache returned instantly; Supabase download runs in the background and updates the UI when done
- RLS: owner-only INSERT / SELECT / UPDATE / DELETE

#### Wardrobe Images (`wardrobe-images`)
- Path: `{userId}/{scanId}.jpg`
- Content: raw JPEG blob (no encryption — access controlled by signed URLs + RLS)
- Max file size: 10 MB (`image/jpeg`, `image/png`, `image/webp`)
- One file per scan; all items detected in the same photo share the path
- 1-year signed URLs generated at upload time and refreshed on every tab focus
- RLS: owner-only INSERT / SELECT / UPDATE / DELETE

### Row Level Security
All storage policies use `(storage.foldername(name))[1] = auth.uid()::text` — the first path segment must equal the authenticated user's ID. Migrations live in `supabase/migrations/`.

## Project Structure

```
app/
  (tabs)/
    _layout.tsx        — 4-tab custom bottom navigation
    analyze.tsx        — Outfit analysis + prompt editor (style-prefs-aware)
    dna.tsx            — Style DNA profile + preferences card
    wardrobe.tsx       — Wardrobe with multi-item scan + Supabase cloud storage
    celebrity.tsx      — Celebrity match + try-on (style-prefs-aware)
    profile.tsx        — Profile, stats, hair try-on, style preferences
  auth.tsx             — Supabase login / sign-up screen
  index.tsx            — Landing / home screen
  onboarding.tsx       — Multi-step onboarding flow
  results.tsx          — Full analysis results screen
  _layout.tsx          — Root layout with auth guard + QueryClient provider

components/
  ActionBar.tsx           — Shared header bar component
  BottomNav.tsx           — Standalone bottom nav (used on results screen)
  MagicalLoader.tsx       — Animated full-screen loading overlay
  Accordion.tsx           — Collapsible section component
  StyleProgressChart.tsx  — Monthly style score chart
  StylePreferencesModal.tsx — Full-screen style preferences editor

constants/
  colors.ts            — Dark luxury color palette

lib/
  stylePreferences.ts  — Style preferences types, AsyncStorage helpers, AI prompt builder

supabase/
  client.ts            — Supabase client initialisation (AsyncStorage-backed session on native)
  photoStorage.ts      — AES-256 encrypted profile photo upload / download / delete
  wardrobeStorage.ts   — Wardrobe image upload / delete / signed-URL refresh
  index.ts             — Barrel export — import everything from "@/supabase"
  config.toml          — Supabase CLI project config
  seed.sql             — Seed data placeholder
  migrations/
    20260510120000_storage_rls_policies.sql  — RLS policies for profile-photos bucket
    20260511130000_wardrobe_storage.sql      — wardrobe-images bucket + RLS policies
```

## Design Theme

Dark luxury: near-black background `#080808`, gold accent `#C9A84C`, hot-red secondary `#FF3A5C`, clean sans-serif typography.

## Technical Notes

- Built with Expo SDK 54, React Native, TypeScript
- AI powered by `@rork-ai/toolkit-sdk` (`generateObject`, `generateText`) and the Rork image-edit endpoint (`https://toolkit.rork.com/images/edit/`)
- Image-to-base64 on web uses canvas `toDataURL` (bypasses browser extension fetch interception)
- State management via TanStack Query (`useMutation`)
- Auth and cloud storage via Supabase (email/password auth, two private Storage buckets)
- Profile photo uploaded as JPEG to Supabase Storage; path pinned in `user_metadata.profile_photo_path` for cross-device recovery; two-phase load (AsyncStorage cache instant, Supabase download in background)
- Wardrobe images stored as raw JPEG blobs; access controlled by Supabase RLS + signed URLs
- Wardrobe scan: one upload per scan shared across all detected items; signed URLs refreshed on every tab focus
- Optimistic UI pattern: items appear instantly from base64, then imageUri is silently upgraded to the Supabase signed URL after upload completes
- Local persistence via AsyncStorage: wardrobe items (with storagePath for cloud sync), style DNA history, hair gender preference, style preferences, profile photo cache
- Navigation via Expo Router (file-based)
- All Supabase code lives under `supabase/` following official Supabase CLI conventions; app imports use the single barrel `@/supabase`

## Supabase Setup (required after first deploy)

Run each migration SQL file in **Supabase Dashboard → SQL Editor** in order:

1. `supabase/migrations/20260512150000_profile_photo_jpeg.sql` — creates/updates `profile-photos` bucket for JPEG + RLS (**run this first — supersedes the old text/plain bucket**)
2. `supabase/migrations/20260511130000_wardrobe_storage.sql` — creates `wardrobe-images` bucket + RLS
3. `supabase/migrations/20260515120000_premium_orders.sql` — Razorpay order audit table + RLS

### StyleSense Premium (Razorpay)

1. Create a [Razorpay](https://razorpay.com) account and get **Key ID** + **Key Secret** (test mode for development).
2. Deploy edge functions and set secrets (Supabase CLI):
   - `supabase functions deploy create-razorpay-order`
   - `supabase functions deploy verify-razorpay-payment`
   - `supabase secrets set RAZORPAY_KEY_ID=rzp_test_... RAZORPAY_KEY_SECRET=...`
3. Plans (INR): **₹199/month**, **₹1,099/year** (~54% off vs 12× monthly) — configured in `lib/premiumPlans.ts` and `supabase/functions/_shared/razorpay.ts`.
4. After successful payment, `verify-razorpay-payment` sets `user_metadata.is_premium`, `premium_plan`, and `premium_until`.
5. Run `supabase/migrations/20260516120000_premium_coupons.sql` then `20260723120000_premium_coupon_seed.sql` for coupon codes:

| Code | Discount |
|------|----------|
| WELCOME20 | 20% |
| STYLE30 | 30% |
| LAUNCH50 | 50% |
| EARLYBIRD | 40% |

```sql
insert into public.premium_coupons (code, discount_percent, max_uses, notes)
values ('SUMMER50', 50, 50, '50% off — limited');
```

Deploy `validate-premium-coupon` edge function alongside the other payment functions.

## Environment Variables

| Variable | Description |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous (public) key |
| `EXPO_PUBLIC_APP_SALT` | Legacy — no longer used (encryption removed from profile photos) |

**Supabase Edge Function secrets** (Dashboard → Edge Functions → Secrets, not in the app):

| Secret | Description |
|---|---|
| `RAZORPAY_KEY_ID` | Razorpay API Key ID |
| `RAZORPAY_KEY_SECRET` | Razorpay API Key Secret |

## User Preferences
- Production-ready dark luxury UI matching 2025 fashion market trends
- Real retailer shopping links (ASOS, Zara, H&M, Amazon)
- Images displayed with `contain` mode — no cropping, no stretching, full image always visible
- Analytics sections collapsed by default with animated expand/collapse
