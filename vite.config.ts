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
      // Cache the React runtime across app updates. Keep all board views
      // available at startup so a new panel never needs a network round trip.
      output: {
        codeSplitting: {
          groups: [{ name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }],
        },
      },
      onwarn(warning, warn) {
        // Radix and Lucide mark client modules for RSC. This app runs entirely in the browser.
        if (warning.code === "MODULE_LEVEL_DIRECTIVE" && warning.message.includes('"use client" in "node_modules/')) return;
        warn(warning);
      },
    },
  },
});
