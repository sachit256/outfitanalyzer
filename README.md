# StyleSense AI

An AI-powered outfit analyzer and personal stylist app built with React Native (Expo).

## Features

- Upload or take a photo of any outfit
- Get a detailed AI style analysis — score, category, strengths, improvements, color, fit, and hair
- Prompt-based outfit editing — type "add green shirt" and AI edits only the outfit (face preserved)
- AI Style Enhancements — generate enhanced looks with accessories and style suggestions
- Shopping links — buy recommended items from ASOS, Zara, H&M, and Amazon Fashion
- Download and share generated looks

---

## Prerequisites

Make sure you have the following installed before running the app:

- [Node.js](https://nodejs.org/) v18 or later
- [Bun](https://bun.sh/) — package manager and runtime (`npm install -g bun`)
- [Expo Go](https://expo.dev/go) app on your phone (for mobile device testing)

---

## Running Locally

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd stylesense-ai
```

### 2. Install dependencies

```bash
bun install
```

### 3. Start the app

**In the browser (quickest):**

```bash
bun run start-web
```

Open [http://localhost:8081](http://localhost:8081) in your browser.

**On a physical device (iOS or Android):**

```bash
bun run start
```

Scan the QR code shown in the terminal with:
- **iOS** — the built-in Camera app
- **Android** — the Expo Go app

**iOS Simulator (requires Xcode):**

```bash
bun run start
# Then press "i" in the terminal
```

**Android Emulator (requires Android Studio):**

```bash
bun run start
# Then press "a" in the terminal
```

---

## Available Scripts

| Command | Description |
|---|---|
| `bun run start` | Start Metro with tunnel for Expo Go on a device |
| `bun run start-web` | Start Metro for web preview in the browser |
| `bun run lint` | Run ESLint |

---

## Project Structure

```
app/
  _layout.tsx         Root layout (navigation + QueryClient)
  index.tsx           Home screen — upload or capture a photo
  onboarding.tsx      Multi-step onboarding flow
  results.tsx         Style analysis, outfit editor, and shopping links
  enhancements.tsx    AI enhancement cards with before/after previews

components/
  MagicalLoader.tsx   Animated loading overlay
  Accordion.tsx       Collapsible section component

constants/
  colors.ts           Dark luxury color palette
```

---

## Design Theme

Dark luxury — near-black background `#080808`, gold accent `#C9A84C`, clean typography.

---

## Troubleshooting

**App not loading on your device?**
- Make sure your phone and computer are on the same Wi-Fi network
- Try tunnel mode: `bun run start -- --tunnel`
- Check that your firewall isn't blocking the Metro bundler port (8081)

**Dependency or build errors?**

```bash
# Clear Metro cache
bunx expo start --clear

# Or reinstall all packages
rm -rf node_modules && bun install
```

**TypeScript errors?**

```bash
bunx tsc --noEmit --skipLibCheck
```

---

## Tech Stack

- **React Native** + **Expo** — cross-platform mobile framework
- **Expo Router** — file-based navigation
- **TypeScript** — type-safe development
- **TanStack Query** — server state and API calls
- **Lucide React Native** — icon library

---

## Web Marketing Site (Monorepo)

This repo now includes a separate web app at `apps/web` for product marketing:
- Feature overview
- Animated screenshot sections
- App Store + Play Store download links

### Run web app locally

```bash
bun install
bun run web:dev
```

### Build web app

```bash
bun run web:build
```

### Netlify deploy

`netlify.toml` is preconfigured at repo root:
- Build command: `bun run web:build`
- Publish directory: `apps/web/dist`
- SPA redirect to `index.html`

Set these Netlify environment variables for your real store links:
- `VITE_APP_STORE_URL`
- `VITE_PLAY_STORE_URL`
