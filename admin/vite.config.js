import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { appearanceEntry } from "../ui/appearance-entry.mjs";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { cwd } from "node:process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, cwd(), "");
  const apiBaseUrl = env.VITE_API_BASE_URL || "http://localhost:8080";

  return {
    base: "/admin/",
    plugins: [appearanceEntry(), react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      port: 5174,
      proxy: {
        "/api": {
          target: apiBaseUrl,
          changeOrigin: true,
        },
      },
    },
  };
});
