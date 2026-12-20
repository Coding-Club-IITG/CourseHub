import { atomic, operation, person, record } from "../operations/record.js";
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

export async function feedbackFor(file, reason, session) {
  const submissions = await Contribution.find({ files: file._id })
    .session(session)
    .select("uploadedBy courseCode parentFolder")
    .lean();
  const first = submissions[0];
  const owner = first?.uploadedBy;
  // Skip feedback if we can't identify a single owner
  if (
    !objectId.test(owner) ||
    submissions.some((row) => row.uploadedBy !== owner)
  )
    return;
  const feedback = {
    owner,
    submission: submissions.length === 1 ? first : undefined,
    reason,
    at: new Date(),
    name: visibleFilename(file),
  };
  // Retry needs exactly one destination folder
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

export async function recordRejection(id, feedback, session) {
  if (!feedback?.owner || Date.now() - feedback.at.getTime() >= lifetime)
    return;
  const { owner, reason, at, name, courseCode, parentFolder } = feedback;
  return Rejection.updateOne(
    { _id: id },
    { $setOnInsert: { owner, reason, at, name, courseCode, parentFolder } },
    { session, upsert: true },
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
  // Keep the ID until expiry so a retry can't restore dismissed feedback
  await atomic(async (session) => {
    const result = await Rejection.updateOne(
      { _id: id, owner: String(req.user._id) },
      { $unset: clearDetails },
      { session },
    );
    if (result.modifiedCount)
      await record(
        session,
        operation(person(req.user), "Feedback dismissed", req.user.name, {
          affected: person(req.user),
        }),
      );
  });
  res.status(204).end();
}
