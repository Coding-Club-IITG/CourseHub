import { uploadUpdate } from "../notifications/updates.js";
import { atomic, Operation, record } from "../operations/record.js";
import { visibleFilename } from "../../../ui/visible-filename.mjs";
import {
  feedbackFields,
  feedbackFor,
  recordRejection,
} from "../contribution/feedback.js";
import { model, Schema } from "mongoose";
import { FileModel, FolderModel } from "../course/course.model.js";
import Contribution from "../contribution/contribution.model.js";
import { driveItem } from "../../services/graph.js";
import { deleteThumbnail } from "../../services/imagekit.js";
import { createWorker, jobFields } from "../../services/durable-worker.js";
import AppError from "../../utils/app-error.js";

const Removal = model(
  "Removal",
  new Schema({
    ...jobFields,
    operation: Schema.Types.ObjectId,
    feedback: feedbackFields,
    driveId: String,
    imageId: String,
    version: String,
    detached: Boolean,
    driveDone: Boolean,
  }),
);
const conflict = () =>
  new AppError(409, "File changed or storage identity is ambiguous");
const shared = async (driveId, imageId, exceptIds, session) => {
  const identities = [];
  if (driveId) identities.push({ fileId: driveId });
  if (imageId)
    identities.push(
      { "thumbnail.fileId": imageId },
      { imagekitFileId: imageId },
    );
  return FileModel.exists({
    ...(exceptIds && { _id: { $nin: exceptIds } }),
    $or: identities,
  }).session(session ?? null);
};

async function detach(id, feedback, session) {
  const saved = await recordRejection(id, feedback, session);
  if (saved?.upsertedCount && feedback.submission)
    await uploadUpdate(id, "rejected", session, feedback.submission);
  await unlinkFiles([id], session);
  return !!(saved?.upsertedCount && feedback.reason);
}

async function unlinkFiles(ids, session) {
  const match = { $in: ids };
  await FolderModel.updateMany(
    { childType: "File", children: match },
    { $pull: { children: match } },
    { session },
  );
  // Other uploads may still need this draft
  await Contribution.updateMany(
    { files: match },
    { $pull: { files: match } },
    { session },
  );
}

async function purgeDrive(row, checkpoint, signal) {
  const { driveId } = row;
  if (!driveId || driveId === process.env.ONEDRIVE_FOLDER_ID) throw conflict();
  let data;
  try {
    ({ data } = await driveItem(driveId, {
      signal,
      params: { $select: "id,eTag,file,folder,remoteItem,package,root" },
    }));
  } catch (error) {
    // A 404 counts as success only if we already saved the file's ETag
    if (row.version && error.status === 404) return;
    throw error;
  }
  if (
    data?.id !== driveId ||
    !data.file ||
    !data.eTag ||
    data.folder ||
    data.remoteItem ||
    data.package ||
    data.root ||
    (row.version && row.version !== data.eTag)
  )
    throw conflict();
  if (!row.version) await checkpoint({ version: data.eTag });
  await driveItem(driveId, { signal, method: "delete", etag: data.eTag });
}

export const removalWorker = createWorker(
  Removal,
  async (row, checkpoint, signal) => {
    // Confirm local deletion before removing the OneDrive copy
    if (!row.detached) {
      if (await FileModel.exists({ _id: row._id })) return;
      await atomic(async (session) => {
        const held = await Removal.updateOne(
          { _id: row._id, claim: row.claim },
          { $set: { detached: true, feedback: null } },
          { session },
        );
        if (!held.matchedCount) throw conflict();
        await detach(row._id, row.feedback, session);
      });
    }
    if (await shared(row.driveId, row.imageId)) throw conflict();
    if (!row.driveDone) {
      await purgeDrive(row, checkpoint, signal);
      await checkpoint({ driveDone: true });
    }
    if (row.imageId) await deleteThumbnail(row.imageId, signal);
  },
  async (key, row) => {
    if (!row.operation) return Removal.deleteOne(key);
    await atomic(async (session) => {
      const done = await Removal.deleteOne(key, { session });
      if (!done.deletedCount) throw conflict();
      const now = new Date();
      await Operation.updateOne(
        { _id: row.operation, expires: { $gt: now } },
        { $inc: { "counts.cleaned": 1 }, $set: { cleaned: now } },
        { session },
      );
    });
  },
);

export async function discardThumbnail(imageId) {
  if (!imageId) return;
  await Removal.create({ imageId, detached: true, driveDone: true });
  removalWorker.wake();
}

// The reviewed tree, its storage jobs and the operation record share a commit
export async function commitRemoval(work) {
  try {
    const result = await atomic(work);
    removalWorker.wake();
    return result;
  } catch (error) {
    if (error.code === 11000 && error.message.includes("removals"))
      throw conflict();
    throw error;
  }
}

export const removalFields =
  "fileId name isVerified contributor thumbnail.fileId imagekitFileId";

export async function removeFiles(records, op, session, reason) {
  if (!records.length) return;
  if (!op.bulk && records.length !== 1) throw conflict();
  const drives = new Set(),
    images = new Set();
  const jobs = records.map(({ _id, fileId, thumbnail, imagekitFileId }) => {
    const imageId = thumbnail?.fileId || imagekitFileId;
    if (
      !fileId ||
      fileId === process.env.ONEDRIVE_FOLDER_ID ||
      drives.has(fileId) ||
      (imageId && images.has(imageId)) ||
      (imagekitFileId && imagekitFileId !== imageId)
    )
      throw conflict();
    drives.add(fileId);
    if (imageId) images.add(imageId);
    return { _id, driveId: fileId, imageId, detached: true, operation: op._id };
  });
  const ids = jobs.map((j) => j._id);
  if (
    await shared(
      { $in: [...drives] },
      images.size ? { $in: [...images] } : null,
      ids,
      session,
    )
  )
    throw conflict();

  const file = records[0];
  const feedback =
    !op.bulk && !file.isVerified && reason !== undefined
      ? await feedbackFor(file, reason, session)
      : undefined;
  await Removal.insertMany(jobs, { session, ordered: true });
  const gone = await FileModel.deleteMany({ _id: { $in: ids } }, { session });
  if (gone.deletedCount !== ids.length) throw conflict();
  if (op.bulk) return unlinkFiles(ids, session);

  const provided = await detach(file._id, feedback, session);
  const visible = visibleFilename(file);
  await record(session, op.single ? { ...op, target: visible } : op, {
    file: {
      id: String(file._id),
      name: visible,
      result: reason === undefined ? "Deleted" : "Rejected",
      ...(reason !== undefined && { feedback: provided }),
    },
    counts: { removed: 1 },
  });
}

// Submission review accepts independent decisions for individual files
export function removeFile(expected, reason, op) {
  return commitRemoval(async (session) => {
    const { _id, fileId, name, isVerified } = expected;
    const file = await FileModel.findOne({
      _id,
      fileId,
      name,
      isVerified: isVerified === true ? true : { $ne: true },
    })
      .select(removalFields)
      .session(session)
      .lean();
    if (!file) throw conflict();
    await removeFiles([file], op, session, reason);
  });
}
