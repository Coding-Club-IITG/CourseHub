// Legacy stored names include the uploader between the last tilde and the extension.
export function visibleFilename(file) {
  if (file?.contributor != null) return file.name;
  const name = typeof file === "string" ? file : file.name;
  const tilde = name.lastIndexOf("~");
  if (tilde < 0) return name;
  const dot = name.lastIndexOf(".");
  return name.slice(0, tilde) + (dot > tilde ? name.slice(dot) : "");
}
