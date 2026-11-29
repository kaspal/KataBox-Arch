/// <reference types="vitest/config" />
// The web viewer (M13): the desktop's UI by path alias, with the one module that talks to Rust
// (`@/lib/api`) swapped for `src/webApi.ts`, which drives the simulator compiled to wasm. No
// desktop file moves; nothing from @tauri-apps reaches this bundle (scripts/check-bundle.mjs).
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const desktop = path.resolve(import.meta.dirname, "../desktop/src");

export default defineConfig(() => ({
  // Relative asset URLs: the viewer is served from a sub-path (GitHub Pages).
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      // Order matters: the exact API module first, then the rest of the desktop sources.
      { find: /^@\/lib\/api$/, replacement: path.resolve(import.meta.dirname, "src/webApi.ts") },
      { find: /^@web\//, replacement: `${path.resolve(import.meta.dirname, "src")}/` },
      { find: /^@\//, replacement: `${desktop}/` },
    ],
    dedupe: ["react", "react-dom", "i18next", "react-i18next", "zustand", "@tanstack/react-query"],
  },
  server: { port: 1430, strictPort: true, fs: { allow: [path.resolve(import.meta.dirname, "../..")] } },
  build: { chunkSizeWarningLimit: 1600 },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    testTimeout: 20_000,
  },
}));
