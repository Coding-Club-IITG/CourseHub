import { thumbnailsConfigured } from "../config/runtime.js";
import { Schema, model } from "mongoose";
import { FileModel } from "../modules/course/course.model.js";
import { coursesForTarget } from "../modules/course/membership.js";
import { discardThumbnail } from "../modules/file/removal.js";
import { createWorker, jobFields } from "./durable-worker.js";
import { driveItem } from "./graph.js";
import { uploadThumbnail } from "./imagekit.js";
import {
  invalidateImage,
  pathFor,
  signedImage,
  readImage,
} from "./thumbnail.js";
import logger from "../utils/logger.js";

const Repair = model(
  "ThumbnailRepair",
  new Schema(
    {
      ...jobFields,
      state: { type: String, default: "queued" },
      expires: { type: Date, expires: 0 },
    },
    { versionKey: false },
  ),
);

// Use the file ID to queue one repair per file
export async function queueImages(ids) {
  if (!ids.length || !thumbnailsConfigured()) return;
  try {
    const result = await Repair.bulkWrite(
      ids.map((_id) => ({
        updateOne: {
          filter: { _id },
          update: {
            $setOnInsert: { due: new Date(), state: "queued", attempts: 0 },
          },
          upsert: true,
        },
      })),
      { ordered: false },
    );
    if (result.upsertedCount) thumbnailWorker.wake();
  } catch {
    // The next missing thumbnail can trigger another attempt
    logger.warn("Thumbnail work deferred", {
      attributes: {
        operation: "queue-thumbnail",
        outcome: "failure",
        retryable: true,
      },
    });
  }
}

async function reachable(id) {
  return (await coursesForTarget(id, { files: true })).size > 0;
}

async function needsRepair(file, signal) {
  if (!pathFor(file)) return true;
  const src = signedImage(file);
  if (!src) throw new Error("Cannot sign thumbnail");
  try {
    return !(await readImage(src, signal));
  } catch (error) {
    if (error.status === 404) return true;
    throw error;
  }
}

async function repair(row, signal) {
  const { _id, attempts } = row;
  if (!thumbnailsConfigured()) return "removed";
  if (attempts > 3) return "deferred";
  const file = await FileModel.findOne({ _id, isVerified: true })
    .select("fileId thumbnail")
    .lean();
  if (!file || !(await reachable(_id))) return "removed";
  const { fileId } = file;
  if (
    !fileId ||
    !/^[a-zA-Z0-9!_.-]+$/.test(fileId) ||
    fileId === process.env.ONEDRIVE_FOLDER_ID
  )
    return "unsupported";
  if (!(await needsRepair(file, signal))) return "ready";
  const { data } = await driveItem(fileId, { action: "thumbnails", signal });
  const url = data?.value?.[0]?.medium?.url;
  if (!url) {
    if (attempts >= 3) return "unsupported";
    throw new Error("Thumbnail not ready");
  }
  const image = await readImage(url, signal);
  if (!image) throw new Error("Invalid thumbnail");
  const match = {
    _id,
    fileId,
    isVerified: true,
    "thumbnail.url": file.thumbnail?.url ?? null,
  };
  if (!(await FileModel.exists(match)) || !(await reachable(_id)))
    return "removed";
  const thumbnail = await uploadThumbnail(fileId, image.bytes, signal);
  if (!thumbnail.fileId || !pathFor({ fileId, thumbnail })) {
    await discardThumbnail(thumbnail.fileId);
    throw new Error("Unexpected image response");
  }
  if (await reachable(_id)) {
    const linked = await FileModel.updateOne(match, { $set: { thumbnail } });
    if (linked.matchedCount) {
      invalidateImage(_id);
      return "ready";
    }
  }
  await discardThumbnail(thumbnail.fileId);
  return "removed";
}

export const thumbnailWorker = createWorker(
  Repair,
  async (row, checkpoint, signal) => {
    row.state = await repair(row, signal);
  },
  async (key, row) => {
    if (row.state === "removed") return Repair.deleteOne(key);
    const update = { state: row.state, due: null };
    // Skip repeat repairs for unsupported files
    if (row.state !== "unsupported")
      update.expires = new Date(
        Date.now() + (row.state === "ready" ? 300000 : 86400000),
      );
    return Repair.updateOne(key, { $set: update, $unset: { claim: 1 } });
  },
);
