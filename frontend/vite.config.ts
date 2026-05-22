import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Base relative so the build can be served from any sub-path (GitHub Pages, etc.)
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
  },
});
