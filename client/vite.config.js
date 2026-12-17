import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { appearanceEntry } from "../ui/appearance-entry.mjs";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [appearanceEntry(), react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
