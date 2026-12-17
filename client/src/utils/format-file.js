export function formatFileSize(bytes) {
  if (typeof bytes === "string" && /^\d+$/.test(bytes.trim()))
    bytes = Number(bytes);
  if (!Number.isSafeInteger(bytes) || bytes < 0) return "Size unavailable";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const splitFilename = (name) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
};

export const filenameKey = (name) => name.trim().normalize("NFC").toLowerCase();

// Stored names include the uploader between the last tilde and the extension.
export const visibleFilename = (name) => {
  const tilde = name.lastIndexOf("~");
  if (tilde < 0) return name;
  const dot = name.lastIndexOf(".");
  return name.slice(0, tilde) + (dot > tilde ? name.slice(dot) : "");
};

export function fileDetails(name) {
  const [stem, extension] = splitFilename(visibleFilename(name));
  const tilde = name.lastIndexOf("~");
  const contributor =
    tilde < 0
      ? ""
      : name.slice(tilde + 1, extension ? -extension.length : undefined);
  return { stem, extension, contributor: contributor || "Anonymous" };
}
