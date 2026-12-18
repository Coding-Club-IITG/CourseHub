import { model, Schema } from "mongoose";
import AppError from "../../utils/app-error.js";
import Contribution from "./contribution.model.js";

const lifetime = 30 * 24 * 60 * 60 * 1000;
export const feedbackFields = { owner: String, reason: String, at: Date };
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

export async function feedbackFor(id, reason) {
  const owners = await Contribution.distinct("uploadedBy", { files: id });
  // Legacy ownership conflicts need manual resolution.
  if (owners.length !== 1 || !/^[a-f0-9]{24}$/.test(owners[0])) return;
  return { owner: owners[0], reason, at: new Date() };
}

export async function recordRejection(id, feedback) {
  if (!feedback?.owner || Date.now() - feedback.at.getTime() >= lifetime)
    return;
  const { owner, reason, at } = feedback;
  await Rejection.updateOne(
    { _id: id },
    { $setOnInsert: { owner, reason, at } },
    { upsert: true },
  );
}

export async function rejections(req, res) {
  const rows = await Rejection.find({
    owner: String(req.user._id),
    at: { $gt: new Date(Date.now() - lifetime) },
  })
    .select("reason at -_id")
    .sort({ at: -1 })
    .lean();
  res.set("Cache-Control", "private, no-store").json(rows);
}
