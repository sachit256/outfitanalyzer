# StyleSense AI

An AI-powered outfit analyzer and personal stylist built with React Native (Expo). Upload looks, build a digital wardrobe, try styles on your photo, and chat with **Muse** — your in-app stylist.

**Tagline:** Your AI-powered personal stylist.

---

## Features

### Analyze (home tab)

- **Outfit photo analysis** — capture or upload a photo for an instant AI style report
- **Style score** — overall rating out of 10 plus style category
- **Detailed breakdown** — strengths, improvements, color analysis, fit notes, and hairstyle suggestions
- **Alternative looks** — AI-generated outfit direction ideas
- **Style enhancements** — accessory and styling upgrade suggestions with shoppable items
- **Animated scan loader** — full-screen analysis experience while the report generates
- **Style preferences** — vibes, colours, occasions, budget, and fit prefs shape analysis (Profile → Style Preferences)
- **Saved to cloud** — analyses sync to your account for later review (Profile → Saved Analyses)

### Results & outfit editor

- **Full style report** — tabbed insights (works, improve, colour, fit, hair)
- **Prompt-based outfit editing** — e.g. “add a leather jacket”; face preserved, outfit only
- **AI enhancement looks** — generate and browse enhanced before/after previews
- **Download & share** — save or share generated looks to your gallery
- **Shop the look** — retailer search links (Myntra, Ajio, Amazon India, Flipkart, Zara IN, H&M IN, Google Shopping)

### Style DNA

- **Style tribe** — inferred aesthetic identity (Quiet Luxury, Streetcore, Classic Elegance, etc.)
- **Analysis history** — tracks looks analysed, average score, and top style category
- **Signature colours** — palette extracted from your past analyses
- **Style trait radar** — visual breakdown of your style personality
- **Confidence meter** — grows as you analyse more outfits

### Wardrobe (digital closet)

- **Add pieces** — photograph individual items or scan a pile/outfit photo
- **AI item detection** — multi-item scan identifies clothing in one photo
- **Categories & filters** — Tops, Bottoms, Dresses, Outerwear, Shoes, Accessories, and more
- **Pieces vs. photos view** — grid of items or photo stacks from multi-item scans
- **Stack / orbit view** — explore all pieces detected in a single photo
- **Cloud sync** — wardrobe backed up to Supabase when signed in
- **Per-item AI insight** — personal style breakdown and suggested outfit pairings
- **You in this piece** — AI preview of you wearing a wardrobe item (face preserved, uses Profile reference photo)
- **Studio shortcut** — “Outfit on You” in Studio opens Wardrobe and the look preview flow

### Studio (try-ons & analysis tools)

- **AI reference photo** — separate from avatar; used across Studio tools (set in Profile)
- **Hair try-on** — preset or custom hairstyles on your reference photo
- **Hair colour** — try new shades on your photo
- **Outfit on you** — links to Wardrobe “You in this piece” preview
- **Celebrity look** — red-carpet style dupes and try-on (see below)
- **Facial aesthetics report** *(Premium)* — 11-point face analysis
- **Skin analysis** *(Premium)* — skin type, texture, and personalised skincare routine

### Celebrity look

- **Celebrity outfit breakdown** — AI identifies look name, vibe, era, and every piece
- **Shop the look** — per-item dupes with India-focused retailer links and styling notes
- **Try this look on you** — generate an AI outfit preview on your photo
- **Compatibility analysis** — score, verdict, colour/fit advice, and confidence tips
- **Before / after toggle** — compare your original photo with the AI look
- **Download result** — save the generated look to your gallery

### Muse (AI stylist chat)

- **Floating chat** — accessible from the centre tab bar button on every main screen
- **Context-aware** — knows your wardrobe, analysis history, and style preferences
- **Starter prompts** — quick chips for outfit ideas, date night looks, wardrobe gaps, and more
- **Conversational advice** — outfit planning, styling tips, and occasion guidance (text only)

### Profile & account

- **Sign up / sign in** — Supabase auth (email + password)
- **Avatar & AI reference photos** — separate images for profile display vs. try-on tools; swap supported
- **Photo crop** — in-app crop when setting profile photos
- **Stats** — analyses run, wardrobe count
- **Saved analyses library** — reopen past outfit reports with photo and scores
- **Style preferences** — customise how AI analyses and recommendations behave
- **Notifications** — in-app alerts (style tips, promos, features, system)
- **Premium subscription** — upgrade via Razorpay (UPI, cards, wallets)
- **Support** — Help & FAQ, feedback modal, privacy policy, terms of use, onboarding replay
- **Sign out** — clears local session data

### Premium

- **Facial aesthetics report** — symmetry, proportions, skin, jawline, and more
- **Skin analysis & consultation** — assessment plus custom routine
- **Coming soon** (shown in-app) — colour season, body type, style archetype, wardrobe stylist, occasion planner, shopping report, posture coach
- **Coupon codes** — discount support at checkout

### Onboarding & design

- **Multi-step walkthrough** — introduces analysis, wardrobe, and Muse
- **Dark luxury UI** — near-black `#080808`, gold accent `#C9A84C`, clean typography
- **Flat functional icons** — Lucide icon set throughout

---

## Prerequisites

- [Node.js](https://nodejs.org/) v18 or later
- [Bun](https://bun.sh/) — package manager and runtime (`npm install -g bun`)
- [Expo Go](https://expo.dev/go) on your phone (for device testing), or Xcode / Android Studio for simulators

---

## Running locally

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd outfitanalyzer
```

### 2. Install dependencies

```bash
bun install
```

### 3. Environment

Configure Supabase and any API keys your build expects (see project env / Supabase dashboard). Auth, wardrobe sync, saved analyses, and profile photos require a working Supabase project.

### 4. Start the app

**Web (quickest):**

```bash
bun run start-web
```

Open [http://localhost:8081](http://localhost:8081).

**Physical device:**

```bash
bun run start
```

Scan the QR code with Camera (iOS) or Expo Go (Android).

**iOS Simulator** — run `bun run start`, then press `i`.

**Android Emulator** — run `bun run start`, then press `a`.

---

## Available scripts

| Command | Description |
|---|---|
| `bun run start` | Start Metro with tunnel for Expo Go |
| `bun run start:lan` | Start Metro on LAN (no tunnel) |
| `bun run start-web` | Web preview in the browser |
| `bun run lint` | Run ESLint |
| `bun run web:dev` | Marketing site dev server (`apps/web`) |
| `bun run web:build` | Build marketing site for production |

---

## Project structure

```
app/
  _layout.tsx           Root layout, auth guard, providers
  auth.tsx              Sign in / sign up
  onboarding.tsx        First-run walkthrough
  index.tsx             Entry redirect
  analyze.tsx           Redirect to Analyze tab
  (tabs)/
    index.tsx           Analyze — upload & run outfit analysis
    dna.tsx             Style DNA — tribe, colours, history
    wardrobe.tsx        Digital wardrobe, scan, look preview
    studio.tsx          Studio tools hub
    profile.tsx         Account, photos, saved analyses, settings
    _layout.tsx         Tab bar + Muse floating button
  results.tsx           Analysis report, editor, enhancements CTA
  enhancements.tsx      AI enhancement cards & before/after
  celebrity.tsx         Celebrity look breakdown & try-on
  facial-report.tsx     Premium facial aesthetics report
  skin-analysis.tsx     Premium skin analysis & routine
  studio/
    hair.tsx            Hair try-on
    hair-color.tsx      Hair colour try-on
  premium.tsx           Premium features & subscription
  notifications.tsx   In-app notifications
  help-faq.tsx          Help & FAQ
  privacy-policy.tsx    Privacy policy
  terms-of-use.tsx      Terms of use

components/
  StyleMuse.tsx         AI stylist chat sheet
  OutfitAnalysisLoader.tsx  Analysis scanning overlay
  ActionBar.tsx         Shared screen header
  ProfilePhotosSection.tsx  Avatar + reference photo tiles
  PremiumPaywallModal.tsx   Subscription paywall
  RazorpayCheckoutModal.tsx Payment checkout
  SavedAnalysisViewerModal.tsx  Reopen saved reports
  WatermarkSafeImage.tsx    Rork watermark handling
  …                     Loaders, modals, cards, etc.

lib/
  imageEdit.ts          Rork image edit API + watermark strip
  retailers.ts          India shopping link helpers
  stylePreferences.ts   User style preference options
  rorkWatermark.ts      Watermark crop utilities
  razorpay.ts           Premium payment helpers

supabase/               Client, storage, edge functions (coupons, payments)
shared/brand.ts         App name, colours, marketing copy
constants/colors.ts     Theme tokens
apps/web/               Marketing / landing site (Vite)
```

---

## Design theme

Dark luxury — background `#080808`, gold primary `#C9A84C`, card surfaces `#181818`, accent `#FF3A5C` for highlights.

---

## Tech stack

- **React Native** + **Expo** (~54) — iOS, Android, and web
- **Expo Router** — file-based navigation
- **TypeScript**
- **TanStack Query** — mutations and async state
- **Supabase** — auth, Postgres, storage, edge functions
- **Rork AI Toolkit** — outfit analysis, image edit, text generation (Muse)
- **Razorpay** — premium subscriptions (India)
- **Lucide React Native** — icons

---

## Web marketing site (monorepo)

A separate Vite app at `apps/web` covers product marketing: feature overview, animated sections, and App Store / Play Store links.

```bash
bun run web:dev      # local dev
bun run web:build    # production build → apps/web/dist
```

**Netlify** (`netlify.toml` at repo root):

- Build: `bun run web:build`
- Publish: `apps/web/dist`

Optional env vars: `VITE_APP_STORE_URL`, `VITE_PLAY_STORE_URL`.

---

## Troubleshooting

**App not loading on device?**

- Same Wi-Fi for phone and computer, or use `bun run start -- --tunnel`
- Allow Metro port 8081 through the firewall

**Dependency or build errors?**

```bash
bunx expo start --clear
# or
rm -rf node_modules && bun install
```

**TypeScript check:**

```bash
bunx tsc --noEmit --skipLibCheck
```
