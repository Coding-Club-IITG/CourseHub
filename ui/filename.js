export const splitFilename = (name) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
};

// Legacy stored names include the uploader between the last tilde and the extension.
export const visibleFilename = (file) => {
  if (file?.contributor != null) return file.name;
  const name = typeof file === "string" ? file : file.name;
  const tilde = name.lastIndexOf("~");
  if (tilde < 0) return name;
  const dot = name.lastIndexOf(".");
  return name.slice(0, tilde) + (dot > tilde ? name.slice(dot) : "");
};

export function fileDetails(file) {
  const [stem, extension] = splitFilename(visibleFilename(file));
  if (file?.contributor != null)
    return { stem, extension, contributor: file.contributor || "Anonymous" };
  const name = typeof file === "string" ? file : file.name;
  const tilde = name.lastIndexOf("~");
  const contributor =
    tilde < 0
      ? ""
      : name.slice(tilde + 1, extension ? -extension.length : undefined);
  return { stem, extension, contributor: contributor || "Anonymous" };
}
