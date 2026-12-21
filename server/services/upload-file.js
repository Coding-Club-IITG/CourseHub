import {
  atomic,
  person,
  record,
  operation,
} from "../modules/operations/record.js";
import { createHash, randomUUID } from "node:crypto";
import { model, Schema, Types } from "mongoose";
import { validateUpload } from "../utils/upload-format.js";
import { uploadRanges, completedItem } from "./upload-ranges.js";
import { driveItem } from "./graph.js";
import { createWorker, jobFields } from "./durable-worker.js";
import { FileModel, FolderModel } from "../modules/course/course.model.js";
import { authorizeDestination } from "../modules/contribution/draft.js";
import Contribution from "../modules/contribution/contribution.model.js";
import User from "../modules/user/user.model.js";
import logger from "../utils/logger.js";
import AppError from "../utils/app-error.js";
import { queueImages } from "./thumbnail-repair.js";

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
      attached: Boolean,
      created: Boolean,
      done: Boolean,
      released: Boolean,
      blockedAt: Date,
      reason: String,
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
  // A committed upload only needs its receipt if the worker restarts
  if (row.attached) return;
  if (!row.remoteId) {
    const item = await lookup(row, signal);
    // After repeated misses, only the browser can resend the file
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
  const courses = [],
    paths = new Set();
  const direct = await authorizeDestination(
    user,
    draft.parentFolder,
    draft.courseCode,
    courses,
    paths,
  );
  const verified = row.verified && direct;
  signal.throwIfAborted();
  const id = { _id: row.file, fileId: row.remoteId };
  await atomic(async (session) => {
    const key = { _id: row._id, claim: row.claim };
    const held = await Upload.findOne(key).session(session).lean();
    if (!held) throw conflict();
    if (held.attached) return;
    // Older uploads may have created the file before linking it
    if (!held.created) {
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
        { session, upsert: true },
      );
    } else {
      if (!(await FileModel.exists(id).session(session))) throw conflict();
      if (
        row.verified &&
        !direct &&
        !(await FolderModel.exists({
          _id: row.folder,
          children: row.file,
        }).session(session))
      ) {
        await FileModel.updateOne(
          id,
          { $set: { isVerified: false } },
          { session },
        );
      }
    }
    const current = await Contribution.findOne({
      _id: row.draft,
      uploadedBy: draft.uploadedBy,
      parentFolder: row.folder,
    })
      .select("+expectedFiles +firstAttachment")
      .session(session)
      .lean();
    if (!current) throw conflict();
    const first = current.firstAttachment ?? new Date();
    const update = { $addToSet: { files: row.file } };
    if (current.expectedFiles && !current.firstAttachment)
      update.$set = { firstAttachment: first };
    const added = await Contribution.updateOne({ _id: row.draft }, update, {
      session,
    });
    if (!added.matchedCount) throw conflict();
    const folder = await FolderModel.findOneAndUpdate(
      { _id: row.folder, childType: "File" },
      { $addToSet: { children: row.file } },
      { session },
    )
      .select("name")
      .lean();
    if (!folder) throw conflict();
    const saved = await Upload.updateOne(
      key,
      { $set: { created: true, attached: true } },
      { session },
    );
    if (!saved.matchedCount) throw conflict();
    if (current.expectedFiles) {
      const actor = person(user, verified ? "BR" : "Student");
      const op = operation(actor, "Files uploaded", folder.name, {
        _id: row.draft,
        targetId: row.folder,
        at: first,
        courses,
        names: [folder.name],
        paths,
      });
      const result = verified ? "Published" : "Pending";
      await record(session, op, {
        file: {
          id: String(row.file),
          name: row.name,
          result,
          role: actor.role,
        },
        counts: { [verified ? "published" : "pending"]: 1 },
        fields: { expected: current.expectedFiles },
      });
    }
  });
}

async function finish(key, row) {
  if (!row.remoteId) {
    // A confirmed miss releases exactly one reservation, even after a restart.
    await atomic(async (session) => {
      const expires = new Date(Date.now() + 86400000);
      const result = await Upload.updateOne(
        { ...key, released: { $ne: true }, remoteId: null },
        { $set: { due: null, released: true, expires }, $unset: { claim: 1 } },
        { session },
      );
      if (!result.modifiedCount) return;
      const draft = await Contribution.findOneAndUpdate(
        { _id: row.draft, remaining: { $lt: 40 } },
        { $inc: { remaining: 1 } },
        { session, returnDocument: "after" },
      )
        .select("+remaining +expectedFiles files")
        .lean();
      if (
        draft &&
        !draft.files.length &&
        draft.remaining === draft.expectedFiles
      )
        await Contribution.updateOne(
          { _id: row.draft },
          { $set: { draftExpires: expires } },
          { session },
        );
    });
    return;
  }
  // Keep a receipt for a day in case the browser missed the response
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
  if (row.verified) void queueImages([row.file]);
}

// Preserve the provider ID and destination for manual reconciliation
async function quarantine(key, row, error) {
  const rejected =
    row.remoteId &&
    error instanceof AppError &&
    [403, 409].includes(error.status);
  if (!rejected && row.attempts < 12) return false;
  const result = await Upload.updateOne(
    { ...key, attached: { $ne: true } },
    {
      $set: {
        due: null,
        blockedAt: new Date(),
        reason: rejected ? "destination" : "retry-limit",
      },
      $unset: { claim: 1, expires: 1 },
    },
  );
  if (result.modifiedCount)
    logger.warn("Upload needs manual reconciliation", {
      attributes: { operation: "upload", outcome: "failure", retryable: false },
    });
  return !!result.modifiedCount;
}

export const uploadWorker = createWorker(Upload, attach, finish, quarantine);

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
  // Keep the destination, name and size fixed across retry drafts
  const identity = digest([draft.parentFolder, draft.courseCode, name, size]);
  const _id = digest([
    draft.uploadedBy,
    operation ?? [draft.contributionId, identity],
  ]);
  const claim = randomUUID(),
    due = new Date(Date.now() + 5 * 60000);
  const key = { _id, claim };
  // Only a new, validated operation spends a slot
  const { row, resume } = await atomic(async (session) => {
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
      { session, upsert: true, returnDocument: "after" },
    ).lean();
    if (row.identity !== identity) throw conflict();
    if (row.done) return { row };
    if (row.blockedAt) throw new AppError(409, "Upload needs manual review");
    const resume = row.claim !== claim;
    if (!resume || row.released) {
      const result = await Contribution.updateOne(
        { _id: draft._id, remaining: { $gt: 0 } },
        { $inc: { remaining: -1 }, $unset: { draftExpires: 1 } },
        { session },
      );
      if (!result.modifiedCount) throw new AppError(409, "Contribution closed");
    }
    if (resume) {
      row = await Upload.findOneAndUpdate(
        { _id, done: { $ne: true }, claim: { $exists: false } },
        {
          $set: {
            claim,
            due,
            ...(row.released && { draft: draft._id, attempts: 0 }),
          },
          $unset: { expires: 1, released: 1 },
        },
        { session, returnDocument: "after" },
      ).lean();
      if (!row) throw conflict();
    }
    return { row, resume };
  });
  if (row.done) {
    if (!(await FileModel.exists({ _id: row.file }))) throw conflict();
    return row.file;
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
      // OneDrive may have saved the file before the last request timed out
      const known = resume ? await lookup(row, signal) : null;
      const data = known ?? (await send(row, path, signal));
      await checkpoint({ remoteId: data.id });
    }
    await attach(row, checkpoint, signal);
    await finish(key, row);
    return row.file;
  } catch (error) {
    if (!(await quarantine(key, row, error)))
      await Upload.updateOne(key, {
        $set: { due: new Date(Date.now() + 5000) },
        $unset: { claim: 1 },
      });
    if (error instanceof AppError) throw error;
    throw missing();
  }
}
