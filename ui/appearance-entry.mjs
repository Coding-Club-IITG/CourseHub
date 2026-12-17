import { readFileSync } from "node:fs";

// Both Vite roots embed the same small, synchronous script. No extra request
// or dependency on the other app's output path, including under /admin/.
export function appearanceEntry() {
  const script = readFileSync(
    new URL("./appearance.js", import.meta.url),
    "utf8",
  );
  return {
    name: "coursehub-appearance",
    config() {
      return { resolve: { dedupe: ["react", "react-dom"] } };
    },
    transformIndexHtml(html) {
      return html.replace(
        "<!-- coursehub-appearance -->",
        () => `<script>${script}</script>`,
      );
    },
  };
}
