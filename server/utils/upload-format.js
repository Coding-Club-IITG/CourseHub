import { isUtf8 } from "node:buffer";
import yauzl from "yauzl";
import AppError from "./app-error.js";
import { inlineFormat } from "./inline-format.js";

const packages = new Map([
  [".docx", "word/document.xml"],
  [".xlsx", "xl/workbook.xml"],
  [".pptx", "ppt/presentation.xml"],
]);

async function validArchive(file, extension) {
  const zip = await yauzl.fromBufferPromise(file, {
    strictFileNames: true,
    autoClose: false,
  });
  try {
    if (!zip.entryCount || zip.entryCount > 4096) return false;
    const office = packages.get(extension);
    const entries = new Set();
    // Check the directory and local headers only. Never inflate or extract
    // user-controlled ZIP data, even for Office packages.
    for await (const entry of zip.eachEntry()) {
      const name = entry.fileName;
      if (
        !name ||
        name.length > 1024 ||
        name.includes("\0") ||
        entries.has(name) ||
        entry.isEncrypted() ||
        (office && /(^|\/)vbaProject\.bin$/i.test(name))
      )
        return false;
      const local = await zip.readLocalFileHeaderPromise(entry);
      if (
        !local.fileName.equals(entry.fileNameRaw) ||
        local.compressionMethod !== entry.compressionMethod ||
        local.generalPurposeBitFlag !== entry.generalPurposeBitFlag
      )
        return false;
      entries.add(name);
    }
    return (
      !office ||
      [office, "[Content_Types].xml", "_rels/.rels"].every((name) =>
        entries.has(name),
      )
    );
  } finally {
    zip.close();
  }
}

async function matches(file, name, extension) {
  if (extension === ".txt" || extension === ".csv")
    return isUtf8(file) && !file.includes(0);
  const size = file.length;
  const header = file.subarray(0, 32);
  if (extension === ".zip" || packages.has(extension))
    return (
      header.length >= 4 &&
      header.readUInt32LE() === 0x04034b50 &&
      validArchive(file, extension)
    );

  const type = inlineFormat(name, header);
  if (!type) return false;
  const tail = file.subarray(-1024);
  switch (type) {
    case "application/pdf":
      return /%%EOF\s*$/.test(tail.toString("latin1"));
    case "image/jpeg":
      return size > 12 && tail.readUInt16BE(tail.length - 2) === 0xffd9;
    case "image/png":
      return (
        size >= 45 &&
        header.toString("latin1", 12, 16) === "IHDR" &&
        tail.toString("hex", tail.length - 12) === "0000000049454e44ae426082"
      );
    case "image/webp":
      return (
        header.readUInt32LE(4) + 8 === size &&
        ["VP8 ", "VP8L", "VP8X"].includes(header.toString("latin1", 12, 16))
      );
    default:
      return false;
  }
}

export async function validateUpload(file, name, extension) {
  try {
    if (await matches(file, name, extension)) return;
  } catch {
    // Malformed input is an upload error. Never return parser diagnostics.
  }
  throw new AppError(415, "Unsupported or invalid file format");
}
