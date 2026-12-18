import { model, Schema } from "mongoose";
import { visibleFilename } from "../../../ui/visible-filename.mjs";
import { coursePattern } from "../../utils/content-fields.js";
import AppError from "../../utils/app-error.js";
import Contribution from "./contribution.model.js";

const lifetime = 30 * 24 * 60 * 60 * 1000;
const objectId = /^[a-f0-9]{24}$/;
const details = {
  owner: String,
  reason: String,
  name: String,
  courseCode: String,
  parentFolder: Schema.Types.ObjectId,
};
export const feedbackFields = { ...details, at: Date };
const clearDetails = Object.fromEntries(
  Object.keys(details).map((key) => [key, 1]),
);
const schema = new Schema(feedbackFields, { versionKey: false });
schema.index({ owner: 1, at: -1 });
schema.index({ at: 1 }, { expireAfterSeconds: lifetime / 1000 });
const Rejection = model("Rejection", schema);

export function rejectionReason(value = "") {
  if (
    typeof value !== "string" ||
    value.length > 500 ||
    /https?:\/\//i.test(value)
  )
    throw new AppError(400, "Use at most 500 characters and omit links.");
  return value.trim();
}

export async function feedbackFor(file, reason) {
  const submissions = await Contribution.find({ files: file._id })
    .select("uploadedBy courseCode parentFolder -_id")
    .lean();
  const first = submissions[0];
  const owner = first?.uploadedBy;
  // Legacy ownership conflicts need manual resolution.
  if (
    !objectId.test(owner) ||
    submissions.some((row) => row.uploadedBy !== owner)
  )
    return;
  const feedback = {
    owner,
    reason,
    at: new Date(),
    name: visibleFilename(file),
  };
  // Only offer Retry when the submission identifies a single destination.
  if (
    submissions.length === 1 &&
    coursePattern.test(first.courseCode) &&
    objectId.test(first.parentFolder)
  ) {
    feedback.courseCode = first.courseCode;
    feedback.parentFolder = first.parentFolder;
  }
  return feedback;
}

export async function recordRejection(id, feedback) {
  if (!feedback?.owner || Date.now() - feedback.at.getTime() >= lifetime)
    return;
  const { owner, reason, at, name, courseCode, parentFolder } = feedback;
  await Rejection.updateOne(
    { _id: id },
    { $setOnInsert: { owner, reason, at, name, courseCode, parentFolder } },
    { upsert: true },
  );
}

export async function rejections(req, res) {
  const rows = await Rejection.find({
    owner: String(req.user._id),
    at: { $gt: new Date(Date.now() - lifetime) },
  })
    .select("reason at name courseCode parentFolder")
    .sort({ at: -1 })
    .lean();
  res.set("Cache-Control", "private, no-store").json(rows);
}

export async function clearRejection(req, res) {
  const { id } = req.params;
  if (!objectId.test(id)) throw new AppError(400, "Invalid feedback ID");
  // Leave only the ID and TTL date so a retried removal cannot reinsert feedback.
  await Rejection.updateOne(
    { _id: id, owner: String(req.user._id) },
    { $unset: clearDetails },
  );
  res.status(204).end();
}
