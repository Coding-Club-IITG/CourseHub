import { uploadUpdate } from "../notifications/updates.js";
import {
  atomic,
  operation,
  person,
  record,
  Operation,
  words,
} from "../operations/record.js";
import { visibleFilename } from "../../../ui/visible-filename.mjs";
import { targetCourses } from "../course/membership.js";
import User from "../user/user.model.js";
import { queueImages } from "../../services/thumbnail-repair.js";
import { rejectionReason } from "./feedback.js";
import Contribution from "./contribution.model.js";
import { FileModel } from "../course/course.model.js";
import { removeFile } from "../file/removal.js";
import AppError from "../../utils/app-error.js";

const objectId = (id) => typeof id === "string" && /^[a-f0-9]{24}$/.test(id);
const changed = () =>
  new AppError(409, "Files changed. Refresh and review again.");

export async function contributor(ids, session = null) {
  const owners = await Contribution.distinct("uploadedBy", {
    files: { $in: ids },
  }).session(session);
  if (owners.length !== 1 || !objectId(owners[0])) return;
  const user = await User.findById(owners[0])
    .session(session)
    .select("name rollNumber")
    .lean();
  if (user) return person(user);
}

// A rename invalidates a review of the old filename
export async function publish(id, name, op) {
  if (!objectId(id) || typeof name !== "string" || !name)
    throw new AppError(400, "Review a file first");
  await atomic(async (session) => {
    const file = await FileModel.findOneAndUpdate(
      { _id: id, name, isVerified: { $ne: true } },
      { $set: { isVerified: true } },
      { session },
    )
      .select("name contributor")
      .lean();
    if (!file) throw changed();
    await uploadUpdate(id, "approved", session);
    const visible = visibleFilename(file);
    await record(session, op.single ? { ...op, target: visible } : op, {
      file: { id, name: visible, result: "Approved" },
      counts: { approved: 1 },
    });
  });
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
  const paths = new Set();
  const [batch, records, membership, affected] = await Promise.all([
    Contribution.findOne({ _id: submission, files: { $all: ids } })
      .select("courseCode")
      .lean(),
    FileModel.find({ _id: { $in: ids }, isVerified: { $ne: true } })
      .select("fileId name isVerified contributor")
      .lean(),
    targetCourses(ids, { files: true, paths }),
    contributor(ids),
  ]);
  const byId = new Map(records.map((file) => [String(file._id), file]));
  if (!batch || files.some((f) => byId.get(f.id)?.name !== f.name))
    throw changed();
  const courses = [
    ...new Set([...membership.values()].flatMap((codes) => [...codes])),
  ];
  const op = operation(
    person(req.admin),
    action === "approve" ? "Files approved" : "Files rejected",
    batch.courseCode,
    {
      batch: files.length > 1,
      targetId: submission,
      courses,
      affected,
      paths,
    },
  );
  const skipped = [];
  // Decisions in one upload write the same account, notification and operation
  for (const { id, name } of files) {
    try {
      if (action === "approve") await publish(id, name, op);
      else await removeFile(byId.get(id), reason, op);
    } catch {
      skipped.push(id);
    }
  }
  const count = files.length - skipped.length;
  if (!count) throw changed();
  if (op.batch) {
    const values = skipped.map((id) => ({
      id,
      name: visibleFilename(byId.get(id)),
      result: "Skipped",
    }));
    await Operation.updateOne(
      { _id: op._id, expires: { $gt: new Date() } },
      {
        $set: {
          "counts.skipped": skipped.length,
          ...(!skipped.length && { completed: new Date() }),
        },
        ...(values.length && {
          $push: { files: { $each: values } },
          $addToSet: {
            material: { $each: values.flatMap((f) => words(f.name)) },
          },
        }),
      },
      { writeConcern: { w: "majority" } },
    );
  }
  const cleanupPending = action === "reject" ? count : 0;
  res
    .status(skipped.length ? 207 : cleanupPending ? 202 : 200)
    .json({ count, skipped, cleanupPending });
}
