import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Brand icons live in apps/web/public; screenshots are imported from attached_assets.
  publicDir: "public",
});
