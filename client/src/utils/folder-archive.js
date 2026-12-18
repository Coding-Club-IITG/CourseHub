import { visibleFilename, filenameKey } from "./format-file";
import { archiveManifest } from "../api/folder";
import { fileUrl } from "../api/file";

const limit = 128 * 1024 * 1024;
const unsafe =
  /[\\/:*?"<>|\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const reserved = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

export function safePart(name) {
  if (typeof name !== "string") return;
  const part = name.trim().normalize("NFC");
  if (
    !part ||
    part.startsWith(".") ||
    part.endsWith(".") ||
    unsafe.test(part) ||
    reserved.test(part) ||
    part.length > 240
  )
    return;
  return part;
}

// Stop reading at the verified length, including when the provider sends
// no Content-Length. A short or oversized body cannot become a valid entry.
async function download({ id, size }, signal) {
  const response = await fetch(fileUrl(id, "archive"), {
    credentials: "include",
    signal,
  });
  if (response.status !== 200 || !response.body)
    throw new Error("Unavailable file");
  const reader = response.body.getReader();
  const data = new Uint8Array(size);
  let used = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (used + value.length > size) throw new Error("Oversized file");
      data.set(value, used);
      used += value.length;
    }
    if (used !== size) throw new Error("Incomplete file");
    return data;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function buildArchive(folder, course, signal) {
  const entries = await archiveManifest(folder, course, signal);
  const paths = new Set(),
    items = [];
  let failed = 0,
    bytes = 0;
  for (const { path, file } of entries) {
    const parts = [...path, visibleFilename(file)].map(safePart);
    const name = parts.join("/"),
      key = filenameKey(name),
      size = Number(file.size);
    if (
      !parts.every(Boolean) ||
      name.length > 1024 ||
      paths.has(key) ||
      !Number.isSafeInteger(size) ||
      size <= 0
    ) {
      failed++;
      continue;
    }
    paths.add(key);
    bytes += size;
    if (bytes > limit) return { tooLarge: true };
    items.push({ name, size, id: file._id });
  }
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  let saved = 0,
    index = 0;
  async function worker() {
    while (index < items.length) {
      signal.throwIfAborted();
      const item = items[index++];
      try {
        const data = await download(item, signal);
        zip.file(item.name, data, { createFolders: false });
        saved++;
      } catch {
        signal.throwIfAborted();
        failed++;
      }
    }
  }
  await Promise.all([worker(), worker()]);
  signal.throwIfAborted();
  const blob = saved
    ? await zip.generateAsync({ type: "blob", compression: "STORE" })
    : null;
  signal.throwIfAborted();
  return { blob, saved, failed };
}
