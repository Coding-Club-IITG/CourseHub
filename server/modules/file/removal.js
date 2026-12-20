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
const shared = async (driveId, imageId, except, session) => {
  const identities = [];
  if (driveId) identities.push({ fileId: driveId });
  if (imageId)
    identities.push(
      { "thumbnail.fileId": imageId },
      { imagekitFileId: imageId },
    );
  return FileModel.exists({
    ...(except && { _id: { $ne: except } }),
    $or: identities,
  }).session(session ?? null);
};

async function detach(id, feedback, session) {
  const saved = await recordRejection(id, feedback, session);
  if (saved?.upsertedCount && feedback.submission)
    await uploadUpdate(id, "rejected", session, feedback.submission);
  await FolderModel.updateMany(
    { childType: "File", children: id },
    { $pull: { children: id } },
    { session },
  );
  // Other uploads may still need this draft
  await Contribution.updateMany(
    { files: id },
    { $pull: { files: id } },
    { session },
  );
  return !!(saved?.upsertedCount && feedback.reason);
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

// Save the storage job and detach the file in one commit
export async function removeFile(expected, reason, op) {
  const { _id, fileId, name, isVerified } = expected;
  if (!fileId || fileId === process.env.ONEDRIVE_FOLDER_ID) throw conflict();
  const match = {
    _id,
    fileId,
    name,
    isVerified: isVerified === true ? true : { $ne: true },
  };
  try {
    await atomic(async (session) => {
      const current = await FileModel.findOne(match)
        .select("thumbnail.fileId imagekitFileId name contributor")
        .session(session)
        .lean();
      if (!current) throw conflict();
      const imageId = current.thumbnail?.fileId || current.imagekitFileId;
      if (await shared(fileId, imageId, _id, session)) throw conflict();
      const feedback =
        !isVerified && reason !== undefined
          ? await feedbackFor(current, reason, session)
          : undefined;
      await Removal.create(
        [{ _id, driveId: fileId, imageId, detached: true, operation: op._id }],
        { session },
      );
      const gone = await FileModel.deleteOne(
        { ...match, "thumbnail.fileId": current.thumbnail?.fileId ?? null },
        { session },
      );
      if (!gone.deletedCount) throw conflict();
      const provided = await detach(_id, feedback, session);
      const visible = visibleFilename(current);
      const single = op.single;
      const file = op.bulk
        ? undefined
        : {
            id: String(_id),
            name: visible,
            result: reason === undefined ? "Deleted" : "Rejected",
            ...(reason !== undefined && { feedback: provided }),
          };
      await record(session, single ? { ...op, target: visible } : op, {
        file,
        counts: { removed: 1 },
      });
    });
  } catch (error) {
    if (error.code === 11000 && error.message.includes("removals"))
      throw conflict();
    throw error;
  }
  removalWorker.wake();
}
