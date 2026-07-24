const APP_STORE_RAW = (import.meta.env.VITE_APP_STORE_URL ?? "").trim();
const PLAY_STORE_DEFAULT =
  "https://play.google.com/store/apps/details?id=app.stylesenseai";

/** True when a real App Store listing URL is configured (not empty / Apple root). */
export const hasAppStoreUrl =
  APP_STORE_RAW.length > 0 &&
  APP_STORE_RAW !== "https://apps.apple.com/" &&
  APP_STORE_RAW !== "https://apps.apple.com";

export const APP_STORE_URL = hasAppStoreUrl ? APP_STORE_RAW : "";

export const PLAY_STORE_URL =
  (import.meta.env.VITE_PLAY_STORE_URL ?? "").trim() || PLAY_STORE_DEFAULT;

export const SUPPORT_EMAIL =
  (import.meta.env.VITE_SUPPORT_EMAIL ?? "").trim() || "info.codersachit@gmail.com";

import { PRODUCTION_SITE_URL } from "../../../shared/site";

/** Public marketing site URL (Netlify). */
export const SITE_URL =
  (import.meta.env.VITE_SITE_URL ?? "").trim() || PRODUCTION_SITE_URL;
