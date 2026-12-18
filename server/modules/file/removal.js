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
import {
  createWorker,
  jobFields,
  lease,
} from "../../services/durable-worker.js";
import AppError from "../../utils/app-error.js";

const Removal = model(
  "Removal",
  new Schema({
    ...jobFields,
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
const shared = async (driveId, imageId, except) => {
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
  });
};

async function detach(id, feedback) {
  await recordRejection(id, feedback);
  await Promise.all([
    FolderModel.updateMany(
      { childType: "File", children: id },
      { $pull: { children: id } },
    ),
    // Keep the draft for later files still in flight.
    Contribution.updateMany({ files: id }, { $pull: { files: id } }),
  ]);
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
    // Only a previously checked operation may have already removed the item.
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
    // An interrupted preparation may not have won the conditional removal.
    // Never delete a stored file while the corresponding local file exists.
    if (!row.detached) {
      if (await FileModel.exists({ _id: row._id })) return;
      await detach(row._id, row.feedback);
      await checkpoint({ detached: true, feedback: null });
    }
    if (await shared(row.driveId, row.imageId)) throw conflict();
    if (!row.driveDone) {
      await purgeDrive(row, checkpoint, signal);
      await checkpoint({ driveDone: true });
    }
    if (row.imageId) await deleteThumbnail(row.imageId, signal);
  },
);

export async function discardThumbnail(imageId) {
  if (!imageId) return;
  await Removal.create({ imageId, detached: true, driveDone: true });
  removalWorker.wake();
}

// Persist provider identities first. The pending record is held by this
// request until the exact reviewed file is no longer accessible.
export async function removeFile(expected, reason) {
  const { _id, fileId, name, isVerified } = expected;
  if (!fileId || fileId === process.env.ONEDRIVE_FOLDER_ID) throw conflict();
  const match = {
    _id,
    fileId,
    name,
    isVerified: isVerified === true ? true : { $ne: true },
  };
  const current = await FileModel.findOne(match)
    .select("thumbnail.fileId imagekitFileId name contributor")
    .lean();
  if (!current) throw conflict();
  const imageId = current.thumbnail?.fileId || current.imagekitFileId;
  if (await shared(fileId, imageId, _id)) throw conflict();
  const feedback =
    !isVerified && reason !== undefined
      ? await feedbackFor(current, reason)
      : undefined;
  const held = lease();
  try {
    await Removal.create({ _id, driveId: fileId, imageId, feedback, ...held });
  } catch (error) {
    if (error.code === 11000) throw conflict();
    throw error;
  }
  const key = { _id, claim: held.claim };
  const gone = await FileModel.deleteOne({
    ...match,
    "thumbnail.fileId": current.thumbnail?.fileId ?? null,
  });
  if (!gone.deletedCount) {
    await Removal.deleteOne(key);
    throw conflict();
  }
  await detach(_id, feedback);
  await Removal.updateOne(key, {
    $set: { detached: true, feedback: null, due: new Date() },
    $unset: { claim: 1 },
  });
  removalWorker.wake();
}
