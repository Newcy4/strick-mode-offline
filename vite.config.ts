import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/strick-mode-offline/",
  plugins: [tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    rolldownOptions: {
      onwarn(warning, warn) {
        // Radix and Lucide mark client modules for RSC. This app runs entirely in the browser.
        if (warning.code === "MODULE_LEVEL_DIRECTIVE" && warning.message.includes('"use client" in "node_modules/')) return;
        warn(warning);
      },
    },
  },
});
