import { isUtf8 } from "node:buffer";
import { open } from "node:fs/promises";
import yauzl from "yauzl";
import AppError from "./app-error.js";
import { inlineFormat } from "./inline-format.js";

const packages = new Map([
  [".docx", "word/document.xml"],
  [".xlsx", "xl/workbook.xml"],
  [".pptx", "ppt/presentation.xml"],
]);

async function validArchive(file, extension) {
  const zip = await yauzl.openPromise(file, {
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

async function read(handle, offset, length) {
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await handle.read(buffer, 0, length, offset);
  if (bytesRead !== length) throw new Error("Incomplete upload");
  return buffer;
}
async function matches(file, handle, name, extension, size) {
  if (extension === ".txt" || extension === ".csv") {
    // Leave up to one UTF-8 sequence across each bounded read. The final
    // pass checks the last sequence, including a truncated character.
    const buffer = Buffer.allocUnsafe(Math.min(size, 2 * 1024 * 1024) + 4);
    let offset = 0,
      carry = 0;
    while (offset < size) {
      const { bytesRead } = await handle.read(
        buffer,
        carry,
        Math.min(size - offset, buffer.length - carry),
        offset,
      );
      if (!bytesRead) return false;
      offset += bytesRead;
      const end = bytesRead + carry;
      let boundary = end;
      if (offset < size) {
        boundary--;
        while (
          boundary > 0 &&
          end - boundary < 4 &&
          (buffer[boundary] & 0xc0) === 0x80
        )
          boundary--;
      }
      const block = buffer.subarray(0, boundary);
      if (!isUtf8(block) || block.includes(0)) return false;
      carry = end - boundary;
      buffer.copy(buffer, 0, boundary, end);
    }
    return true;
  }
  const header = await read(handle, 0, Math.min(32, size));
  if (extension === ".zip" || packages.has(extension))
    return (
      header.length >= 4 &&
      header.readUInt32LE() === 0x04034b50 &&
      validArchive(file, extension)
    );

  const type = inlineFormat(name, header);
  if (!type) return false;
  const length = Math.min(1024, size);
  const tail = await read(handle, size - length, length);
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
  const handle = await open(file, "r");
  try {
    const { size } = await handle.stat();
    if (size > 0 && (await matches(file, handle, name, extension, size)))
      return size;
  } catch {
    // Do not return parser diagnostics for malformed files.
  } finally {
    await handle.close();
  }
  throw new AppError(415, "Unsupported or invalid file format");
}
