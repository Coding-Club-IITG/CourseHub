import { queueImages } from "../../services/thumbnail-repair.js";
import { rejectionReason } from "./feedback.js";
import Contribution from "./contribution.model.js";
import { FileModel } from "../course/course.model.js";
import { removeFile } from "../file/removal.js";
import { forEachBatch } from "../../utils/for-each-batch.js";
import AppError from "../../utils/app-error.js";

const objectId = (id) => typeof id === "string" && /^[a-f0-9]{24}$/.test(id);
const changed = () =>
  new AppError(409, "Files changed. Refresh and review again.");

// Uploads always create a fresh File ID. A rename must also invalidate a
// decision made against the prior display name.
export async function publish(id, name) {
  if (!objectId(id) || typeof name !== "string" || !name)
    throw new AppError(400, "Review a file first");
  const result = await FileModel.updateOne(
    { _id: id, name, isVerified: { $ne: true } },
    { $set: { isVerified: true } },
  );
  if (!result.modifiedCount) throw changed();
  void queueImages([id]);
}

export async function handleContribution(req, res) {
  const { submission, action, files } = req.body ?? {};
  if (
    !objectId(submission) ||
    !["approve", "reject"].includes(action) ||
    !Array.isArray(files) ||
    !files.length ||
    files.length > 40 ||
    files.some(
      (file) =>
        !objectId(file?.id) || typeof file.name !== "string" || !file.name,
    ) ||
    new Set(files.map((f) => f.id)).size !== files.length
  )
    throw new AppError(400, "Review up to 40 distinct files.");
  const reason =
    action === "reject" ? rejectionReason(req.body.reason) : undefined;
  const ids = files.map((f) => f.id);
  const [batch, records] = await Promise.all([
    Contribution.exists({ _id: submission, files: { $all: ids } }),
    FileModel.find({ _id: { $in: ids }, isVerified: { $ne: true } })
      .select("fileId name isVerified")
      .lean(),
  ]);
  const byId = new Map(records.map((file) => [String(file._id), file]));
  if (!batch || files.some((f) => byId.get(f.id)?.name !== f.name))
    throw changed();
  const skipped = [];
  await forEachBatch(files, async ({ id, name }) => {
    try {
      if (action === "approve") await publish(id, name);
      else await removeFile(byId.get(id), reason);
    } catch {
      skipped.push(id);
    }
  });
  const count = files.length - skipped.length;
  if (!count) throw changed();
  const cleanupPending = action === "reject" ? count : 0;
  res
    .status(skipped.length ? 207 : cleanupPending ? 202 : 200)
    .json({ count, skipped, cleanupPending });
}
