export function formatFileSize(bytes) {
  if (typeof bytes === "string" && /^\d+$/.test(bytes.trim()))
    bytes = Number(bytes);
  if (!Number.isSafeInteger(bytes) || bytes < 0) return "Size unavailable";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const filenameKey = (name) => name.trim().normalize("NFC").toLowerCase();

export {
  splitFilename,
  visibleFilename,
  fileDetails,
} from "../../../ui/filename.js";
