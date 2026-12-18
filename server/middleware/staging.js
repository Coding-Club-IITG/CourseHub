import { mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import multer from "multer";
import AppError from "../utils/app-error.js";
import logger from "../utils/logger.js";

const root = path.resolve("external", "uploads");
const active = new Set();
const day = 24 * 60 * 60 * 1000;
let nextSweep = 0;

async function cleanup(directory) {
  try {
    await rm(directory, { recursive: true, force: true });
  } catch {
    logger.warn("Upload cleanup deferred");
  } finally {
    active.delete(directory);
  }
}

// Restrict cleanup to private directories created here. Legacy files and
// unrelated entries must never be swept.
async function sweep() {
  const entries = await readdir(root, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^incoming-[A-Za-z0-9]{6}$/.test(entry.name))
      continue;
    const directory = path.join(root, entry.name);
    if (active.has(directory)) continue;
    const info = await stat(directory).catch(() => null);
    if (info && Date.now() - info.mtimeMs > day) await cleanup(directory);
  }
}

export function stagedFile(maxBytes) {
  const upload = multer({
    defParamCharset: "utf8",
    preservePath: true,
    storage: multer.diskStorage({
      destination: (req, file, done) => done(null, req.stagingDirectory),
    }),
    limits: {
      fileSize: maxBytes,
      files: 1,
      parts: 3,
      fields: 2,
      fieldNameSize: 64,
      fieldSize: 4096,
    },
  }).single("file");

  return async function receive(req, res, handle) {
    if (!req.is("multipart/form-data"))
      throw new AppError(400, "Expected a multipart file");
    await mkdir(root, { recursive: true, mode: 0o700 });
    if (Date.now() >= nextSweep) {
      nextSweep = Date.now() + 60 * 60 * 1000;
      void sweep().catch(() => logger.warn("Upload sweep deferred"));
    }
    const directory = await mkdtemp(path.join(root, "incoming-"));
    active.add(directory);
    req.stagingDirectory = directory;
    try {
      await new Promise((resolve, reject) => {
        upload(req, res, (error) => (error ? reject(error) : resolve()));
      });
      if (req.aborted || !req.file?.size)
        throw new AppError(400, "A nonempty file is required");
      return await handle(req, res);
    } catch (error) {
      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE")
          throw new AppError(413, "File too large");
        throw new AppError(400, "Invalid multipart upload");
      }
      throw error;
    } finally {
      await cleanup(directory);
    }
  };
}
