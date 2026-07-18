# StyleSense AI — Store Asset Design Spec

Design brief for **app icons** and **store screenshots**. Build **separate decks and sizes** for Google Play (Android) and Apple App Store (iOS). Do not reuse one platform’s exports for the other.

**Canonical Play icon (selected):** `play-icon-geometric-s-512.png`

**Screenshot editor:** `apps/screenshots` (Next.js) — switch platform tab, then export the sizes listed below.

---

## Brand

| Token | Value |
|-------|--------|
| App name | StyleSense AI |
| Tagline | Your AI-powered personal stylist |
| Background | `#080808` |
| Surface | `#111111` |
| Gold / primary | `#C9A84C` |
| Gold light | `#E8CB7A` |
| Gold dark | `#A07830` |
| Text primary | `#F2F2F2` |
| Text secondary | `#888888` |
| Accent (sparingly) | `#FF3A5C` |

**Look:** dark luxury fashion-tech. Gold on near-black. No purple gradients, no cream editorial, no neon glow spam.

**Tone for screenshot copy:** outcome-first ads (confidence, clarity, try-before-you-buy) — not UI documentation.

---

## App icons

### Creative direction (locked)

- **Mark:** geometric champagne-gold capital **S** (ribbon / angular luxury monogram).
- **Optional frame:** thin gold circular “scan / lens” ring — AI analysis cue.
- **Background:** solid `#080808`, full-bleed square.
- **No:** app name text, photoreal people, hanger clutter, purple, soft white squircle baked into the file (stores apply their own mask).

### Google Play — listing icon

| Asset | Size | Format | Max size | Notes |
|-------|------|--------|----------|--------|
| High-res icon | **512 × 512** | PNG (32-bit) or JPEG | 1 MB | Full square, no rounded corners |
| Canonical file | — | — | — | `assets/store/play-icon-geometric-s-512.png` |
| Alias | — | — | — | `assets/store/play-icon-512.png` (same art) |

### Android in-app adaptive icon (Expo)

Generate from the same mark; keep the **S + optional ring** inside the **safe zone** (~66% center) so circular / squircle masks don’t clip.

| Layer | Size | Path / role |
|-------|------|-------------|
| Foreground | 1024 × 1024 | Mark on transparent; safe margin |
| Background | 1024 × 1024 | Solid `#080808` |
| Legacy / Expo | see `app.json` | `assets/images/icon.png`, `assets/images/adaptive-icon.png` |

When updating the in-app icon, replace Expo assets from this Play mark — do not ship the old black-circle placeholder.

### Apple App Store — listing icon (other platform)

| Asset | Size | Format | Notes |
|-------|------|--------|--------|
| App Store icon | **1024 × 1024** | PNG | No alpha, no rounded corners |
| Source | — | — | Same geometric S mark, scaled up; do **not** stretch the 512 Play file poorly — export a native 1024 master |

**Master workflow:** design once at **1024 × 1024**, then downscale to **512 × 512** for Play. Keep both files in `assets/store/`.

Filenames (generated):

```
assets/store/icon-master-1024.png           # Apple + source of truth
assets/store/app-store-icon-1024.png        # App Store Connect upload
assets/store/play-icon-512.png              # Google Play listing
assets/store/play-icon-geometric-s-512.png  # same Play art
assets/store/android/icon-*-{48..192}.png   # density set
assets/images/icon.png                      # Expo app icon (1024)
assets/images/adaptive-icon.png             # Android adaptive FG (safe-zone inset)
assets/images/splash-icon.png               # Splash contain image
assets/images/favicon.png                   # Web favicon (48)
```

---

## Screenshots — platform split

Use **different canvas sizes and separate slide decks**. Android phone is **1080×1920**; iPhone is taller (**1320×2868** design canvas). Recrop or redesign layouts — do not letterbox one into the other.

### Google Play

| Device | Orientation | Design / export (px) | Required? |
|--------|-------------|----------------------|-----------|
| Phone | Portrait | **1080 × 1920** | Yes (min 2 screenshots) |
| 7" tablet | Portrait | **1200 × 1920** | Optional |
| 7" tablet | Landscape | **1920 × 1200** | Optional |
| 10" tablet | Portrait | **1600 × 2560** | Optional |
| 10" tablet | Landscape | **2560 × 1600** | Optional |
| Feature graphic | Landscape banner | **1024 × 500** | **Yes** for store listing |

**Play rules (practical):**

- Phone screenshots: JPEG or 24-bit PNG; keep under store limits.
- Min **2**, max **8** phone screenshots.
- Feature graphic is mandatory for the listing header — not a phone screenshot.

**Feature graphic brief:**

- Full-bleed `#080808` + gold geometric S (small) + short headline (e.g. “Dress by Style.”).
- No tiny UI chrome; readable at banner height.
- Export: `assets/store/feature-graphic-1024x500.png`.

### Apple App Store (other platform)

| Device | Design canvas (px) | Common exports |
|--------|--------------------|----------------|
| iPhone | **1320 × 2868** | 6.9" 1320×2868, 6.5" 1284×2778, 6.3" 1206×2622, 6.1" 1125×2436 |
| iPad | **2064 × 2752** | 13" 2064×2752, 12.9" Pro 2048×2732 |

Export all required iPhone sizes from the iPhone deck via the screenshot editor — do not submit Android 1080×1920 frames to Apple.

---

## Screenshot content plan (shared story, platform-specific layout)

One idea per screen. Suggested order (4–6 slides):

| # | Headline idea | Visual |
|---|---------------|--------|
| 1 | Know your style, instantly | Outfit analysis / score |
| 2 | Fit, colour, confidence | Breakdown / Style DNA |
| 3 | Your wardrobe, digitised | Closet / scan |
| 4 | Try it on you | Face-preserved try-on |
| 5 | Muse — stylist in your pocket | Chat / advice |
| 6 | Celebrity looks & shop | Dupe / shop (optional) |

**Android phone layout notes (1080×1920):**

- Shorter canvas than iPhone — larger type, less vertical padding, one mockup primary.
- Prefer Android device frame in the editor (`android` device), not iPhone bezel.

**iPhone layout notes (1320×2868):**

- More vertical room for headline + mockup + caption.
- Use iPhone mockup frame; keep safe margins for Dynamic Island / home indicator in real captures if raw UI is used.

---

## How to produce assets

### Icons

1. Start from geometric S art (`play-icon-geometric-s-512.png`).
2. Upscale / redraw master at **1024×1024** for Apple + Expo.
3. Downscale master → **512×512** for Play Console.
4. Split adaptive layers for Android builds if replacing `adaptive-icon.png`.

### Screenshots

```bash
cd apps/screenshots
bun install   # or yarn / npm
bun dev       # http://localhost:3000
```

1. Open editor → select **Android** platform → device **Phone**.
2. Build Play deck at **1080×1920**; export phone PNGs.
3. Create **Feature Graphic** device (1024×500); export once.
4. Switch to **iOS** → **iPhone**; rebuild / adjust for tall canvas; export Apple sizes.
5. Save decks in `app-store-screenshots.json` (git-trackable).

Theme hint for StyleSense: dark gold luxury — prefer a dark theme preset or custom theme using `#080808` / `#C9A84C` (add under `apps/screenshots/src/lib/constants.ts` if missing).

---

## Output checklist

### Google Play Console

- [x] App icon 512×512 — geometric S
- [ ] Feature graphic 1024×500
- [ ] Phone screenshots 1080×1920 (2–8)
- [ ] Optional tablet sizes if targeting tablets

### Apple App Store Connect

- [x] App icon 1024×1024 — same mark
- [ ] iPhone screenshots from iPhone deck (required sizes)
- [ ] Optional iPad screenshots

### In-app (Expo)

- [x] `assets/images/icon.png` updated from master
- [x] `assets/images/adaptive-icon.png` + background colour `#080808`
- [x] `assets/images/splash-icon.png` + favicon sizes

---

## File map

```
assets/store/
  Design.md
  icon-master-1024.png               # source of truth
  app-store-icon-1024.png            # Apple listing
  play-icon-512.png                  # Play listing
  play-icon-geometric-s-512.png      # selected Play art
  play-icon-hanger-ai-512.png        # alternate (not selected)
  android/icon-*-{48..192}.png       # density pack
  feature-graphic-1024x500.png       # create in screenshot editor

assets/images/
  icon.png                           # Expo / notifications
  adaptive-icon.png                  # Android adaptive (safe inset)
  splash-icon.png
  favicon.png / favicon-32.png / favicon-16.png
  app-icon-1024.png

apps/screenshots/public/app-icon.png
```

---

## Do / don’t

| Do | Don’t |
|----|--------|
| Separate Android vs iOS decks | Upload iPhone crops as Play phone shots |
| Full-bleed square icons | Bake Android/iOS rounded masks into the PNG |
| Gold S on `#080808` | Reintroduce placeholder black-dot icon |
| One benefit per screenshot | Cram every feature into one frame |
| Export Feature Graphic for Play | Skip 1024×500 banner |
