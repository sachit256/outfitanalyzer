import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  /**
   * Reuse existing screenshot assets from root/attached_assets
   * so mobile and web can stay in one monorepo without duplicating files.
   */
  publicDir: "../../attached_assets",
});
