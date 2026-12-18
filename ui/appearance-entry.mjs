import { readFileSync } from "node:fs";

// Inline the same theme script in both apps to avoid an extra request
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
