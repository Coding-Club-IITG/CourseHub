import { createHash, randomUUID } from "node:crypto";
import { model, Schema, Types } from "mongoose";
import { validateUpload } from "../utils/upload-format.js";
import { uploadRanges, completedItem } from "./upload-ranges.js";
import { driveItem, transfer } from "./graph.js";
import { createWorker, jobFields } from "./durable-worker.js";
import { FileModel, FolderModel } from "../modules/course/course.model.js";
import { authorizeDestination } from "../modules/contribution/draft.js";
import Contribution from "../modules/contribution/contribution.model.js";
import User from "../modules/user/user.model.js";
import logger from "../utils/logger.js";
import AppError from "../utils/app-error.js";
import { discardThumbnail } from "../modules/file/removal.js";
import { uploadThumbnail } from "./imagekit.js";

const root = process.env.ONEDRIVE_FOLDER_ID;
const Upload = model(
  "UploadOperation",
  new Schema(
    {
      _id: String,
      ...jobFields,
      draft: Schema.Types.ObjectId,
      folder: Schema.Types.ObjectId,
      file: Schema.Types.ObjectId,
      name: String,
      size: Number,
      remoteName: String,
      remoteId: String,
      verified: Boolean,
      created: Boolean,
      done: Boolean,
      identity: String,
      expires: { type: Date, expires: 0 },
    },
    { versionKey: false },
  ),
);
const digest = (values) =>
  createHash("sha256").update(JSON.stringify(values)).digest("hex");
const conflict = () =>
  new AppError(409, "Upload already in progress or changed");
const missing = () => new AppError(502, "Unable to confirm file creation");

async function lookup(row, signal) {
  try {
    const { data } = await driveItem(root, {
      uploadName: row.remoteName,
      signal,
    });
    if (data.name !== row.remoteName || data.parentReference?.id !== root)
      throw missing();
    return completedItem(data, row.size);
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

async function send(row, path, signal) {
  const { data } = await driveItem(root, {
    method: "post",
    action: "createUploadSession",
    uploadName: row.remoteName,
    signal,
    data: { item: { "@microsoft.graph.conflictBehavior": "fail" } },
  });
  if (!data?.uploadUrl) throw missing();
  try {
    return await uploadRanges(data.uploadUrl, path, row.size, signal);
  } catch (error) {
    const found = await lookup(row, signal);
    if (found) return found;
    throw error;
  }
}

async function attach(row, checkpoint, signal) {
  if (!row.remoteId) {
    const item = await lookup(row, signal);
    // After repeated definitive misses, only the submitting browser can
    // supply the bytes. Park the operation and keep the same remote name.
    if (!item && row.attempts >= 3) return;
    if (!item) throw missing();
    await checkpoint({ remoteId: item.id });
  }
  const draft = await Contribution.findOne({
    _id: row.draft,
    parentFolder: row.folder,
  }).lean();
  if (!draft) throw conflict();
  const user = await User.findOne({ _id: draft.uploadedBy, disabledAt: null })
    .select("name email rollNumber")
    .lean();
  if (!user) throw conflict();
  const direct = await authorizeDestination(
    user,
    draft.parentFolder,
    draft.courseCode,
  );
  const verified = row.verified && direct;
  signal.throwIfAborted();
  const id = { _id: row.file, fileId: row.remoteId };
  if (!row.created) {
    await FileModel.updateOne(
      id,
      {
        $setOnInsert: {
          name: row.name,
          contributor: user.name?.trim() || "Anonymous",
          size: String(row.size),
          isVerified: verified,
        },
      },
      { upsert: true },
    );
    await checkpoint({ created: true });
  }
  if (
    row.verified &&
    !direct &&
    !(await FolderModel.exists({ _id: row.folder, children: row.file }))
  ) {
    await FileModel.updateOne(id, { $set: { isVerified: false } });
  }
  // A retry may finish interrupted links, never re-create a removed file.
  if (!(await FileModel.exists(id))) throw conflict();
  const added = await Contribution.updateOne(
    {
      _id: row.draft,
      uploadedBy: draft.uploadedBy,
      parentFolder: draft.parentFolder,
    },
    { $addToSet: { files: row.file } },
  );
  if (!added.matchedCount) throw conflict();
  const linked = await FolderModel.updateOne(
    { _id: row.folder, childType: "File" },
    { $addToSet: { children: row.file } },
  );
  if (!linked.matchedCount) throw conflict();
}

async function finish(key, row) {
  if (!row.remoteId) {
    await Upload.updateOne(key, {
      $set: { due: null, expires: new Date(Date.now() + 86400000) },
      $unset: { claim: 1 },
    });
    return;
  }
  // Retain a short receipt for a lost HTTP response. No upload URL, filename
  // or provider token survives in a completed receipt.
  const result = await Upload.updateOne(key, {
    $set: { done: true, due: null, expires: new Date(Date.now() + 86400000) },
    $unset: {
      name: 1,
      remoteName: 1,
      remoteId: 1,
      folder: 1,
      draft: 1,
      claim: 1,
      verified: 1,
      size: 1,
    },
  });
  if (!result.matchedCount) throw conflict();
  if (row.verified)
    void enrich({ _id: row.file }, { id: row.remoteId }).catch(() =>
      logger.warn("Thumbnail unavailable"),
    );
}

export const uploadWorker = createWorker(Upload, attach, finish);

async function enrich(fileData, data) {
  if (
    !(await FileModel.exists({
      _id: fileData._id,
      fileId: data.id,
      isVerified: true,
    }))
  )
    return;
  const thumbnail = await driveItem(data.id, { action: "thumbnails" });
  const tempThumbnailUrl = thumbnail.data?.value?.[0]?.medium?.url;
  // Upload thumbnail to ImageKit in the background - don't block the response
  if (tempThumbnailUrl) {
    (async () => {
      try {
        const imgResponse = await transfer(tempThumbnailUrl, {
          responseType: "arraybuffer",
        });
        const {
          url: permanentUrl,
          fileId: imagekitFileId,
          path: imagekitPath,
        } = await uploadThumbnail(data.id, Buffer.from(imgResponse.data));
        const linked = await FileModel.updateOne(
          { _id: fileData._id, fileId: data.id },
          {
            thumbnail: {
              url: permanentUrl,
              fileId: imagekitFileId,
              path: imagekitPath,
            },
          },
        );
        if (!linked.matchedCount) return await discardThumbnail(imagekitFileId);
        logger.info("ImageKit thumbnail stored", {
          attributes: {
            dependency: "imagekit",
            operation: "store-thumbnail",
            outcome: "success",
          },
        });
      } catch (thumbErr) {
        logger.warn("ImageKit thumbnail upload failed", {
          error: thumbErr,
          attributes: {
            dependency: "imagekit",
            operation: "store-thumbnail",
            outcome: "failure",
            retryable: true,
          },
        });
      }
    })();
  }
}

export default async function UploadFile(
  path,
  { draft, verified, name, extension, operation },
) {
  if (
    operation !== undefined &&
    (typeof operation !== "string" || !/^[0-9a-f-]{36}$/.test(operation))
  )
    throw new AppError(400, "Invalid upload reference");
  const size = await validateUpload(path, name, extension);
  const identity = digest([draft.parentFolder, draft.courseCode, name, size]);
  const _id = digest([
    draft.uploadedBy,
    operation ?? [draft.contributionId, identity],
  ]);
  const claim = randomUUID(),
    due = new Date(Date.now() + 5 * 60000);
  const key = { _id, claim };
  let row = await Upload.findOneAndUpdate(
    { _id },
    {
      $setOnInsert: {
        identity,
        claim,
        due,
        draft: draft._id,
        folder: draft.parentFolder,
        verified,
        name,
        size,
        file: new Types.ObjectId(),
        remoteName: randomUUID() + extension,
      },
    },
    { upsert: true, returnDocument: "after" },
  ).lean();
  if (row.identity !== identity) throw conflict();
  if (row.done) {
    if (!(await FileModel.exists({ _id: row.file }))) throw conflict();
    return row.file;
  }
  const resume = row.claim !== claim;
  if (resume) {
    row = await Upload.findOneAndUpdate(
      { _id, done: { $ne: true }, claim: { $exists: false } },
      { $set: { claim, due }, $unset: { expires: 1 } },
      { returnDocument: "after" },
    ).lean();
    if (!row) throw conflict();
  }
  const signal = AbortSignal.timeout(240000);
  const checkpoint = async (fields) => {
    signal.throwIfAborted();
    const result = await Upload.updateOne(key, { $set: fields });
    if (!result.matchedCount) throw conflict();
    Object.assign(row, fields);
  };
  try {
    if (!row.remoteId) {
      const known = resume ? await lookup(row, signal) : null;
      const data = known ?? (await send(row, path, signal));
      await checkpoint({ remoteId: data.id });
    }
    await attach(row, checkpoint, signal);
    await finish(key, row);
    return row.file;
  } catch (error) {
    await Upload.updateOne(key, {
      $set: { due: new Date(Date.now() + 5000) },
      $unset: { claim: 1 },
    });
    if (error instanceof AppError) throw error;
    throw missing();
  }
}
