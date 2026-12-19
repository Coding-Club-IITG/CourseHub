import path from "node:path";

export function inlineFormat(name, prefix) {
  const ext = path.extname(name).toLowerCase();
  const starts = (hex) =>
    prefix.subarray(0, hex.length / 2).toString("hex") === hex;
  if (ext === ".pdf" && /^%PDF-[12]\.\d/.test(prefix.toString("latin1", 0, 8)))
    return "application/pdf";
  if ([".jpg", ".jpeg"].includes(ext) && starts("ffd8ff")) return "image/jpeg";
  if (ext === ".png" && starts("89504e470d0a1a0a")) return "image/png";
  if (
    ext === ".webp" &&
    starts("52494646") &&
    prefix.toString("latin1", 8, 12) === "WEBP"
  )
    return "image/webp";
  return null;
}
