import path from "node:path";
import AppError from "./app-error.js";

const invalid =
  /[\\/:*?"<>|\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufffd]/u;
const reserved = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

export function cleanFileName(value) {
  const name = typeof value === "string" ? value.trim().normalize("NFC") : "";
  if (
    !name ||
    !name.isWellFormed() ||
    name.startsWith(".") ||
    name.endsWith(".") ||
    invalid.test(name) ||
    reserved.test(name) ||
    Buffer.byteLength(name) > 240
  )
    throw new AppError(400, "Invalid filename");
  return name;
}

export function uploadName(value) {
  const name = cleanFileName(value);
  const extension = path.extname(name).toLowerCase();
  if (!/^\.[a-z0-9]{1,12}$/.test(extension))
    throw new AppError(400, "Invalid file extension");
  return { name, extension };
}

export function renamedFile(file, value) {
  const stem = cleanFileName(value);
  const extension = path.extname(file.name);
  const tilde = file.name.lastIndexOf("~");
  // Only old rows encode attribution in the name. Preserve the original suffix.
  const legacy = file.contributor == null;
  if (legacy && stem.includes("~")) throw new AppError(400, "Invalid filename");
  const suffix = legacy && tilde >= 0 ? file.name.slice(tilde) : extension;
  return cleanFileName(stem + suffix);
}
