import { defineConfig } from "vite";

// Main process bundle. Node built-ins and electron stay external (handled by the Forge Vite plugin).
export default defineConfig({
  build: { sourcemap: true },
});
